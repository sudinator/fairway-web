"use client";

import { hit, quiet, readOr } from "@/lib/db-read";
import { TeeKindsEditor } from "@/components/tee-kinds-editor";
import { askConfirm } from "@/components/confirm";
import { ClubPendingSignups } from "@/components/club-pending-signups";
import { ClubLatestReport } from "@/components/club-latest-report";
import React, { useCallback, useEffect, useState } from "react";
import { loadClubDirectory } from "@/lib/club-directory";
import { failureMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase";
import { C, TGC_GROUP_ID, APP_TESTING_GROUP_ID, MIRROR_KEY, effectiveGroupId } from "@/lib/golf";
import { btn, inputStyle, Eyebrow, Avatar } from "@/components/ui";
import type { AppGroup } from "@/lib/groups";
import { logActivity } from "@/lib/activity";

const supabase = createClient();

type Member = {
  id: string;
  group_id: string;
  user_id: string | null;
  email: string;
  role: "admin" | "member";
  status: "active" | "invited" | "removed";
  profiles?: { display_name?: string | null; handicap_index?: number | null; phone?: string | null; ghin_number?: string | null; avatar_url?: string | null } | null;
};

export function GroupSelector({ groups, activeGroupId, onChange }: { groups: AppGroup[]; activeGroupId: string | null; onChange: (id: string) => void }) {
  if (!groups.length) return null;
  const active = groups.find((g) => g.id === activeGroupId) || groups[0];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, background: C.greenLight, borderRadius: 10, padding: "7px 10px" }}>
      <span style={{ color: C.sage, fontSize: 11, letterSpacing: 1.5, fontWeight: 800 }}>CLUB</span>
      {groups.length === 1 ? (
        <span style={{ color: C.cream, fontSize: 13, fontWeight: 800 }}>{active.name}{active.role === "admin" ? " ★" : ""}</span>
      ) : (
        <select value={activeGroupId || groups[0].id} onChange={(e) => onChange(e.target.value)}
          style={{ ...inputStyle, width: "auto", maxWidth: 180, padding: "4px 10px", fontSize: 13, fontWeight: 700 }}>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}{g.role === "admin" ? " ★" : ""}</option>)}
        </select>
      )}
    </div>
  );
}

function FeatureMirrorControl({ groups, activeGroupId }: { groups: AppGroup[]; activeGroupId: string | null }) {
  if (activeGroupId !== APP_TESTING_GROUP_ID) return null;
  const current = (typeof window !== "undefined" && (() => { try { return window.localStorage.getItem(MIRROR_KEY); } catch { return null; } })()) || "";
  const effective = effectiveGroupId(APP_TESTING_GROUP_ID);
  const targetName = effective === APP_TESTING_GROUP_ID ? "off (App Testing itself)" : effective === TGC_GROUP_ID ? "TGC" : (groups.find((g) => g.id === effective)?.name || "another club");
  const setMirror = (v: string) => { try { window.localStorage.setItem(MIRROR_KEY, v); } catch {} window.location.reload(); };
  const value = current || TGC_GROUP_ID; // default (unset) mirrors TGC
  return (
    <div style={{ background: "#2a2320", border: "1px solid #6b5e2e", borderRadius: 12, padding: "12px 14px", marginBottom: 16 }}>
      <Eyebrow>TESTING · FEATURE MIRROR</Eyebrow>
      <div style={{ color: "#e6cf8a", fontSize: 12.5, lineHeight: 1.5, marginBottom: 10 }}>App Testing is currently behaving like <b style={{ color: C.cream }}>{targetName}</b>. This makes tee times, live betting, and posting-to-Money work here so you can test without touching the real club&rsquo;s data.</div>
      <select value={value} onChange={(e) => setMirror(e.target.value)} style={{ ...inputStyle, width: "100%" }}>
        <option value={TGC_GROUP_ID}>Mirror: TGC (full workflow)</option>
        {groups.filter((g) => g.id !== APP_TESTING_GROUP_ID && g.id !== TGC_GROUP_ID).map((g) => (
          <option key={g.id} value={g.id}>Mirror: {g.name}</option>
        ))}
        <option value="__self__">Off — App Testing behaves as itself</option>
      </select>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 8 }}>Per-device setting; changing it reloads the app. No data is copied or changed.</div>
    </div>
  );
}

export function GroupsPanel({ user, groups, activeGroupId, onGroupsChanged, onActiveGroupChange, onGroupDeleted, settingsOnly = false }: {
  user: any;
  groups: AppGroup[];
  activeGroupId: string | null;
  onGroupsChanged: () => Promise<void> | void;
  onActiveGroupChange: (id: string) => void;
  onGroupDeleted?: () => Promise<void> | void;
  settingsOnly?: boolean;
}) {
  const active = groups.find((g) => g.id === activeGroupId) || groups[0] || null;
  const isAdmin = active?.role === "admin";
  const [members, setMembers] = useState<Member[] | null>(null);
  const [newGroup, setNewGroup] = useState("");
  const [newNote, setNewNote] = useState("");
  // 210.8: the member's own club requests and where they stand (a requester can always see their own club).
  const [myRequests, setMyRequests] = useState<{ id: string; name: string; status: string }[]>([]);
  const loadMyRequests = useCallback(async () => {
    // bounded: one member's own club requests (a handful)
    const data = await readOr(supabase.from("groups").select("id, name, status").eq("created_by", user.id).in("status", ["pending", "declined"]).order("created_at", { ascending: false }), "Couldn't load your club requests", null);
    if (data) setMyRequests(data as { id: string; name: string; status: string }[]);
  }, [supabase, user.id]);
  useEffect(() => { void loadMyRequests(); }, [loadMyRequests]);
  const [renameText, setRenameText] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [linkKind, setLinkKind] = useState<"24h" | "7d" | "once">("24h");
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [membersError, setMembersError] = useState<string | null>(null);
  const memberRequest = React.useRef(0);
  const loadMembers = useCallback(async () => {
    const version = ++memberRequest.current;
    if (!active) { setMembers([]); return; }
    setMembersError(null);
    try {
      const rows = await loadClubDirectory(supabase, active.id);
      if (version === memberRequest.current) setMembers(rows.map((row) => ({ ...row, group_id: active.id })) as Member[]);
    } catch (e: any) { if (version === memberRequest.current) setMembersError(failureMessage("Couldn't load the club members", e)); }
  }, [active?.id]);
  useEffect(() => { setMembers(null); void loadMembers(); return () => { memberRequest.current++; }; }, [loadMembers]);
  useEffect(() => {
    if (active) {
      setRenameText(active.name);
      setRenaming(false);
      setInviteLink(null);
      setCopyMsg(null);
    }
  }, [active?.id, active?.name]);

  const createGroup = async () => {
    const name = newGroup.trim();
    if (!name) return;
    setBusy(true); setMsg(null);
    try {
      // Members can't create groups directly — they submit a request the app admin approves.
      const { data: group, error } = await supabase.from("groups")
        .insert({ name, created_by: user.id, status: "pending", request_note: newNote.trim() || null })
        .select("id, name").single();
      if (error || !group) throw error || new Error("Could not submit request");
      // Pre-add the requester as the group's admin (kept hidden until the group is approved).
      const { error: mErr } = await supabase.from("group_members").insert({
        group_id: group.id, user_id: user.id, email: (user.email || "").toLowerCase(), role: "admin", status: "active",
      });
      if (mErr) throw mErr;
      // Notify every app admin that a request is waiting.
      const TELL = "telling the app's admin; the request itself is saved and listed in Admin";
      // bounded: system admins (a handful)
      const admins = (await quiet(supabase.from("profiles").select("id").eq("is_admin", true), TELL))?.data;
      const meProf = (await quiet(supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(), TELL))?.data;
      const requester = (meProf?.display_name || "").trim() || (user.email || "").split("@")[0] || "A member";
      for (const a of admins || []) {
          await quiet(supabase.rpc("create_notification", {
            p_recipient: a.id,
            p_message: `Club request: "${name}" from ${requester} (${user.email}). Approve or decline it in Admin.`,
            p_detail: newNote.trim() ? `Their note: ${newNote.trim()}` : null,
            p_link: "/?tab=admin",
          }), TELL);
      }
      await logActivity(supabase, { actor_id: user.id, actor_name: user.email || "A member", action: "group_requested", summary: `Requested a new club "${name}"` });
      setNewGroup(""); setNewNote("");
      setMsg(`Request submitted for "${name}". An admin will review it — you'll be notified when it's approved.`);
      void loadMyRequests();
    } catch (e: any) {
      setMsg(failureMessage("Couldn't submit request", e));
    } finally { setBusy(false); }
  };

  const renameGroup = async () => {
    if (!active || !isAdmin) return;
    const name = renameText.trim();
    if (!name) { setMsg("Club name cannot be blank."); return; }
    setBusy(true); setMsg(null);
    try {
      const { error } = await hit(supabase.from("groups").update({ name }, { count: "exact" }).eq("id", active.id));
      if (error) throw error;
      setRenaming(false);
      await onGroupsChanged();
      setMsg("Club renamed.");
    } catch (e: any) {
      setMsg(failureMessage("Couldn't rename club", e));
    } finally { setBusy(false); }
  };

  const deleteGroup = async () => {
    if (!active || !isAdmin || !members || membersError) return;
    const activeOthers = (members || []).filter((m) => m.status === "active" && m.user_id !== user.id);
    if (activeOthers.length > 0) {
      setMsg(`Can't delete: ${activeOthers.length} other active member${activeOthers.length === 1 ? "" : "s"} still in this club. Remove them first.`);
      return;
    }
    if (!(await askConfirm(`Delete the club "${active.name}"? This permanently removes the club and its membership. Rounds you logged are kept on your account. This cannot be undone.`))) return;
    setBusy(true); setMsg(null);
    try {
      const { error } = await supabase.rpc("delete_group_safely", { p_group: active.id });
      if (error) throw error;
      await logActivity(supabase, { actor_id: user.id, actor_name: user.email || "Group admin", action: "group_deleted", summary: `Deleted group "${active.name}"` });
      setMsg("Club deleted.");
      if (onGroupDeleted) await onGroupDeleted();
      else await onGroupsChanged();
    } catch (e: any) {
      const m = String(e?.message || "error");
      setMsg(m.includes("other active") ? "Can't delete this club while another active member is still in it." : "Couldn't delete club: " + m);
    } finally { setBusy(false); }
  };

  const generateInvite = async () => {
    if (!active || !isAdmin) return;
    setBusy(true); setMsg(null); setInviteLink(null); setCopyMsg(null);
    try {
      let code = "";
      if (linkKind === "once") {
        // 212.19: a one-time link is a 30-day, single-use code from the migration-built function. The old
        // create_group_invite was made by hand on production before migrations and never captured in one — the
        // production security check found it; 0216 retires it.
        const { data, error } = await supabase.rpc("create_group_invite_multi", {
          invite_group: active.id,
          invite_role: "member",
          hours: 720,
          uses: 1,
        });
        if (error) throw error;
        code = String(data || "");
      } else {
        const { data, error } = await supabase.rpc("create_group_invite_multi", {
          invite_group: active.id,
          invite_role: "member",
          hours: linkKind === "7d" ? 168 : 24,
          uses: null,
        });
        if (error) throw error;
        code = String(data || "");
      }
      if (!/^\d{6}$/.test(code)) throw new Error("Invite code was not generated correctly.");
      const origin = typeof window !== "undefined" ? window.location.origin : "https://birdienumnum.vercel.app";
      const link = `${origin}/join/${code}`;
      setInviteLink(link);
      setMsg(linkKind === "once"
        ? "One-time invite link generated. Send it to a single player."
        : `Invite link generated — anyone can use it for the next ${linkKind === "7d" ? "7 days" : "24 hours"}.`);
    } catch (e: any) {
      setMsg(failureMessage("Couldn't generate invite link", e));
    } finally { setBusy(false); }
  };

  const copyInviteLink = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard?.writeText(inviteLink);
      setCopyMsg("Copied ✓");
      setTimeout(() => setCopyMsg(null), 1800);
    } catch {
      setCopyMsg("Copy failed — select the link and copy it manually.");
    }
  };

  const updateMember = async (m: Member, patch: Partial<Member>) => {
    if (!active || !isAdmin) return;
    // Guard: never let a group lose its last admin. Block demoting the only admin
    // to member, or removing the only admin from the group.
    const admins = (members || []).filter((x) => x.role === "admin" && x.status === "active");
    const demotingThisAdmin = patch.role === "member" && m.role === "admin";
    const removingThisAdmin = patch.status === "removed" && m.role === "admin";
    if ((demotingThisAdmin || removingThisAdmin) && admins.length <= 1) {
      setMsg("This is the club's only admin. Make someone else an admin first, so the club always has at least one.");
      return;
    }
    setBusy(true); setMsg(null);
    try {
      const { error } = await hit(supabase.from("group_members").update(patch, { count: "exact" }).eq("id", m.id));
      if (error) throw error;
      const who = m.profiles?.display_name || m.email;
      if (patch.status === "removed") {
        await logActivity(supabase, { actor_id: user.id, actor_name: user.email || "Group admin", action: "member_removed", group_id: active.id, target_user_id: m.user_id, summary: `Removed ${who} from ${active.name}` });
      } else if (patch.role) {
        await logActivity(supabase, { actor_id: user.id, actor_name: user.email || "Group admin", action: "role_changed", group_id: active.id, target_user_id: m.user_id, summary: `Made ${who} a ${patch.role} in ${active.name}` });
      }
      await loadMembers();
      await onGroupsChanged();
    } catch (e: any) { setMsg(failureMessage("Couldn't update member", e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      {!settingsOnly && isAdmin && active ? <ClubPendingSignups groupId={active.id} groupName={active.name} /> : null}
      {!settingsOnly && active ? <ClubLatestReport groupId={active.id} /> : null}
      <FeatureMirrorControl groups={groups} activeGroupId={activeGroupId} />
      <Eyebrow>CLUBS</Eyebrow>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 8 }}>
        Clubs keep games, players, and shared courses limited to the people in that club. Your personal dashboard still includes your own rounds across every club.
      </div>

      {myRequests.length ? (
        <div data-my-club-requests style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 14 }}>
          <Eyebrow>YOUR CLUB REQUESTS</Eyebrow>
          {myRequests.map((r) => (
            <div key={r.id} style={{ color: C.cream, fontSize: 14, marginTop: 8 }}>
              <b>{r.name}</b> — <span style={{ color: r.status === "pending" ? C.gold : C.sage }}>{r.status === "pending" ? "waiting for approval. You'll be notified when it's approved — then you can invite your group." : "not approved."}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 14 }}>
        <Eyebrow>REQUEST A NEW CLUB</Eyebrow>
        <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>
          New clubs are approved by an app admin. Fill in the name and a short note on what it's for — you'll be notified when it's approved.
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <input style={{ ...inputStyle, maxWidth: 360 }} placeholder="Club name (e.g. Saturday Nassau)" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
          <input style={{ ...inputStyle, maxWidth: 360 }} placeholder="What's it for? (optional)" value={newNote} onChange={(e) => setNewNote(e.target.value)} />
          <button style={{ ...btn(true), maxWidth: 200, opacity: newGroup.trim() && !busy ? 1 : 0.5 }} disabled={!newGroup.trim() || busy} onClick={createGroup}>Submit request</button>
        </div>
      </div>

      {active && (
        <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Eyebrow>ACTIVE CLUB</Eyebrow>
            <select value={active.id} onChange={(e) => onActiveGroupChange(e.target.value)}
              style={{ ...inputStyle, maxWidth: 260, padding: "7px 10px", fontSize: 14 }}>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}{g.role === "admin" ? " ★ admin" : ""}</option>)}
            </select>
          </div>
          <div style={{ marginTop: 10 }}>
            {isAdmin && renaming ? (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input style={{ ...inputStyle, maxWidth: 320 }} value={renameText} onChange={(e) => setRenameText(e.target.value)} />
                <button style={{ ...btn(true), opacity: renameText.trim() && !busy ? 1 : 0.5 }} disabled={!renameText.trim() || busy} onClick={renameGroup}>Save name</button>
                <button style={btn(false)} disabled={busy} onClick={() => { setRenaming(false); setRenameText(active.name); }}>Cancel</button>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 800 }}>{active.name}</div>
                {isAdmin && <button style={{ ...btn(false), fontSize: 12, padding: "7px 10px" }} onClick={() => setRenaming(true)}>Rename</button>}
                {isAdmin && members !== null && !membersError && members.filter((m) => m.status === "active" && m.user_id !== user.id).length === 0 && (
                  <button style={{ ...btn(false), fontSize: 12, padding: "7px 10px", background: C.danger }} disabled={busy} onClick={deleteGroup}>Delete club</button>
                )}
              </div>
            )}
          </div>
          <div style={{ color: C.sage, fontSize: 12, marginTop: 3 }}>Your role: {active.role}</div>

          {isAdmin && <TeeKindsEditor groupId={active.id} groupName={active.name} />}

          {isAdmin && (
            <div style={{ marginTop: 16 }}>
              <Eyebrow>INVITE MEMBERS</Eyebrow>
              <div style={{ color: C.sage, fontSize: 12, marginTop: 6 }}>
                Generate a link to share. Anyone who opens it is added to this club after Google sign-in. Pick how long it stays valid.
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                {([["24h", "Lasts 24 hours"], ["7d", "7 days"], ["once", "One-time (single player)"]] as const).map(([k, lbl]) => (
                  <button key={k} onClick={() => { setLinkKind(k); setInviteLink(null); }}
                    style={{ ...btn(linkKind === k), fontSize: 12, padding: "7px 12px" }}>{lbl}</button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                <button style={{ ...btn(true), opacity: !busy ? 1 : 0.5 }} disabled={busy} onClick={generateInvite}>Generate invite link</button>
                {inviteLink && <button style={btn(false)} onClick={copyInviteLink}>Copy link</button>}
                {copyMsg && <span style={{ color: C.gold, fontSize: 12 }}>{copyMsg}</span>}
              </div>
              {inviteLink && (
                <div style={{ background: C.greenLight, borderRadius: 10, padding: 12, marginTop: 10 }}>
                  <div style={{ color: C.sage, fontSize: 11, letterSpacing: 1, fontWeight: 800 }}>SHARE THIS LINK</div>
                  <div style={{ color: C.cream, fontSize: 13, marginTop: 6, wordBreak: "break-all", fontWeight: 800 }}>{inviteLink}</div>
                  <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Expires in 30 days and can only be used once.</div>
                </div>
              )}
            </div>
          )}

          {membersError && <div role="alert" style={{ color: C.cream, fontSize: 12, marginTop: 10 }}>{membersError} <button type="button" style={{ ...btn(false), fontSize: 12 }} onClick={() => void loadMembers()}>Retry</button></div>}
          {msg && <div style={{ color: C.gold, fontSize: 12, marginTop: 10 }}>{msg}</div>}

          {!settingsOnly && <div style={{ marginTop: 16 }}>
            <Eyebrow>MEMBERS</Eyebrow>
            {members === null && <div style={{ color: C.sage, marginTop: 10 }}>Loading members…</div>}
            {members?.map((m) => {
              const name = m.profiles?.display_name || m.email;
              const self = m.user_id === user.id;
              // The row and the panel behind it were both C.greenLight — 1.00:1, the same colour —
              // so members read as one undifferentiated list with no card and no divider.
              // greenMid plus a visible outline separates them.
              return (
                <div key={m.id} style={{ background: C.greenMid, border: `1px solid ${C.borderGreen}`,
                  borderRadius: 12, padding: "12px 14px", marginTop: 10, display: "flex",
                  alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <Avatar src={m.profiles?.avatar_url} name={name} size={28} />
                  <div style={{ flex: 1, minWidth: 140 }}>
                    <div style={{ color: C.cream, fontSize: 13, fontWeight: self ? 800 : 700 }}>{name}{self ? " (you)" : ""}</div>
                    <div style={{ color: C.sage, fontSize: 11 }}>{m.status}{m.role === "admin" ? " · admin" : ""}</div>
                  </div>
                  {isAdmin && !self && m.status !== "removed" && (
                    <div style={{ display: "flex", gap: 8, flexShrink: 0, marginLeft: "auto" }}>
                      <button style={{ ...btn(false), fontSize: 12, padding: "7px 10px" }} disabled={busy} onClick={() => updateMember(m, { role: m.role === "admin" ? "member" : "admin" })}>{m.role === "admin" ? "Make member" : "Make admin"}</button>
                      <button style={{ ...btn(false), fontSize: 12, padding: "7px 10px", color: C.overRedDark }} disabled={busy} onClick={async () => { if ((await askConfirm(`Remove ${m.profiles?.display_name || m.email} from ${active.name}?`))) updateMember(m, { status: "removed" }); }}>Remove</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>}
        </div>
      )}
    </div>
  );
}
