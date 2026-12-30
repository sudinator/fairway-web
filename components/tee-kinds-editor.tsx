"use client";
// components/tee-kinds-editor.tsx — 212.179: Club settings → TEE TIME TYPES. A club admin renames, recolours, reorders,
// adds (up to six) and removes types, and taps the circle to make one the default. Saved whole through
// set_group_tee_kinds (0260), which refuses to drop a type an upcoming tee time uses.
import { LoadNotice, useLoad } from "@/components/load-notice";
import { mustAll } from "@/lib/db-read";
import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { C } from "@/lib/golf";
import { Eyebrow, btn, inputStyle } from "@/components/ui";
import { askConfirm } from "@/components/confirm";
import { DEFAULT_KINDS, KIND_COLORS, KIND_COLOR_KEYS, MAX_KINDS, keyFor, kindsFor, validateKinds, type TeeKind } from "@/lib/tee-kinds";

export function TeeKindsEditor({ groupId, groupName }: { groupId: string; groupName: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [saved, setSaved] = useState<TeeKind[] | null>(null);
  const [kinds, setKinds] = useState<TeeKind[]>(DEFAULT_KINDS);
  const [inUse, setInUse] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const ls = useLoad(), runLoad = ls.run, [again, setAgain] = useState(0);

  useEffect(() => {
    let live = true;
    // 212.207: a failed read used to show the standard types, and Save then wrote them over the club's own
    void runLoad(groupId, async () => {
      const [data, tt] = await mustAll([supabase.from("groups").select("tee_kinds").eq("id", groupId).maybeSingle(),
        supabase.from("tee_times").select("kind").eq("group_id", groupId).eq("status", "upcoming")]);   // bounded: one club's upcoming tee times
      return () => { if (!live) return;
      const k = kindsFor((data as { tee_kinds?: unknown } | null)?.tee_kinds);
      setSaved(k); setKinds(k);
      setInUse(Array.from(new Set(((tt || []) as { kind: string | null }[]).map((t) => t.kind || "scheduled")))); };
    });
    return () => { live = false; };
  }, [supabase, groupId, again, runLoad]);

  const problems = validateKinds(kinds, inUse);
  const dirty = JSON.stringify(kinds) !== JSON.stringify(saved);
  const set = (i: number, patch: Partial<TeeKind>) => setKinds((ks) => ks.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const move = (i: number, d: -1 | 1) => setKinds((ks) => { const n = [...ks]; const j = i + d; if (j < 0 || j >= n.length) return ks; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const remove = async (i: number) => {
    const k = kinds[i];
    if (inUse.includes(k.k)) { setMsg(`Upcoming tee times use "${k.label}" — change them first.`); return; }
    if (!(await askConfirm(`Remove the type "${k.label}"?`))) return;
    setKinds((ks) => { const n = ks.filter((_, j) => j !== i); if (k.is_default && n.length) n[0] = { ...n[0], is_default: true }; return n; });
  };
  const add = () => {
    const label = newLabel.trim();
    if (!label || kinds.length >= MAX_KINDS) return;
    setKinds((ks) => [...ks, { k: keyFor(label, ks.map((x) => x.k)), label, color: KIND_COLOR_KEYS[ks.length % KIND_COLOR_KEYS.length], is_default: false }]);
    setNewLabel("");
  };
  const save = async () => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("set_group_tee_kinds", { p_group: groupId, p_kinds: kinds });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setSaved(kinds); setMsg("Saved.");
  };

  if (ls.failed) return <LoadNotice state={{ failed: true, at: null }} what="the tee time types" onRetry={() => setAgain((n) => n + 1)} />;
  return (
    <div data-tee-kinds-editor style={{ marginTop: 16 }}>
      <Eyebrow>TEE TIME TYPES</Eyebrow>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 6, lineHeight: 1.5 }}>
        The labels members pick from when posting a tee time in {groupName}. Up to {MAX_KINDS}. Tap the circle to make one the default — it is pre-selected on a new tee time.
      </div>
      <div style={{ background: C.green, borderRadius: 12, overflow: "hidden", marginTop: 8 }}>
        {kinds.map((k, i) => {
          const col = KIND_COLORS[k.color];
          return (
            <div key={k.k} data-tee-kind={k.k} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderBottom: i < kinds.length - 1 ? `1px solid ${C.line}` : "none", flexWrap: "wrap" }}>
              <button type="button" aria-label={k.is_default ? `${k.label} is the default` : `Make ${k.label} the default`} data-kind-default={k.is_default ? "true" : "false"} onClick={() => setKinds((ks) => ks.map((x, j) => ({ ...x, is_default: j === i })))}
                style={{ width: 44, height: 44, borderRadius: 999, border: `2px solid ${k.is_default ? C.gold : C.sage}`, background: "transparent", color: C.gold, fontSize: 15, fontWeight: 800, flex: "none", cursor: "pointer" }}>{k.is_default ? "●" : ""}</button>
              <input aria-label="Type label" value={k.label} maxLength={24} onChange={(e) => set(i, { label: e.target.value })} style={{ ...inputStyle, flex: "1 1 120px", minWidth: 0, fontSize: 13 }} />
              <select aria-label="Colour" value={k.color} onChange={(e) => set(i, { color: e.target.value as TeeKind["color"] })} style={{ ...inputStyle, width: 96, fontSize: 13, background: col.bg, color: col.fg, fontWeight: 800 }}>
                {KIND_COLOR_KEYS.map((c) => <option key={c} value={c}>{KIND_COLORS[c].name}</option>)}
              </select>
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} style={{ ...btn(false), minWidth: 44, minHeight: 44, padding: "6px 12px", fontSize: 13, opacity: i === 0 ? .4 : 1 }}>↑</button>
              <button type="button" aria-label="Move down" disabled={i === kinds.length - 1} onClick={() => move(i, 1)} style={{ ...btn(false), minWidth: 44, minHeight: 44, padding: "6px 12px", fontSize: 13, opacity: i === kinds.length - 1 ? .4 : 1 }}>↓</button>
              <button type="button" aria-label={`Remove ${k.label}`} disabled={kinds.length <= 1} onClick={() => void remove(i)} title={inUse.includes(k.k) ? "Upcoming tee times use this type" : undefined}
                style={{ ...btn(false), minWidth: 44, minHeight: 44, padding: "6px 12px", fontSize: 13, opacity: inUse.includes(k.k) || kinds.length <= 1 ? .4 : 1 }}>✕</button>
              {inUse.includes(k.k) && <span style={{ color: C.sage, fontSize: 11, width: "100%" }}>in use by upcoming tee times</span>}
            </div>
          );
        })}
      </div>
      {kinds.length < MAX_KINDS && (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input aria-label="New type" placeholder="New type (e.g. Trip round)" value={newLabel} maxLength={24} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} style={{ ...inputStyle, flex: 1, fontSize: 13 }} />
          <button type="button" data-add-kind onClick={add} disabled={!newLabel.trim()} style={{ ...btn(false), fontSize: 13, minHeight: 44, opacity: newLabel.trim() ? 1 : .5 }}>＋ Add</button>
        </div>
      )}
      {problems.length ? <div data-kind-problems style={{ color: C.sage, fontSize: 12, marginTop: 8, lineHeight: 1.5 }}>{problems.map((p) => <div key={p}>· {p}</div>)}</div> : null}
      <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" data-save-kinds disabled={busy || !dirty || problems.length > 0} onClick={() => void save()} style={{ ...btn(true), fontSize: 13, minHeight: 44, opacity: busy || !dirty || problems.length ? .5 : 1 }}>Save types</button>
        {dirty && <button type="button" disabled={busy} onClick={() => { if (saved) setKinds(saved); setMsg(null); }} style={{ ...btn(false), fontSize: 13, minHeight: 44 }}>Undo</button>}
        {msg && <span style={{ color: C.cream, fontSize: 12 }}>{msg}</span>}
      </div>
      <div style={{ color: C.sage, fontSize: 11, marginTop: 6, lineHeight: 1.5 }}>Renaming a type renames it on every tee time that uses it. Every club starts with Club game (default), Major and Friendly.</div>
    </div>
  );
}
