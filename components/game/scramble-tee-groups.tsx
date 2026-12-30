"use client";
// 212.210 (owner, Dec 30: "creating tee groups is separate from creating teams - sometimes it lines up perfectly and sometimes
// it doesnt"; mockups 24-25) — a team v team scramble: the matches (who plays whom), and apart from them the tee group each
// team goes out in. The rules are lib/scramble-teams matchTeeGroups / teeChoices; every screen that shows a team's group uses
// the parts here (Manage Game → Groups for a Ryder Cup; the Teams step for Create and a club game).
import React, { useState } from "react";
import { C } from "@/lib/golf";
import { sortByName } from "@/lib/names";
import { btn, inputStyle, Eyebrow } from "@/components/ui";
import { teamColour } from "@/lib/game-colors";
import { pkey, scrambleMethodOf } from "@/lib/game-shape";
import { cupTeamSize } from "@/lib/structure-ops";
import { currentMatchTees, pinMatchTees, teeChoices, moveTeamToGroup, matchTitle, type ScrambleGroup } from "@/lib/scramble-teams";
import { GroupTime, MissingGroupTimes, groupTime, useGroupTimes } from "@/components/game/group-times";
import type { Game, Player } from "@/lib/game-types";

type NameOf = (match: ScrambleGroup, side: "a" | "b") => string;

/** One team's tee group. A full group that can trade places says who with. */
export function TeamTeeGroup({ matches, tees, teamKey, label, disabled, nameOf, riders, onSave }: {
  matches: ScrambleGroup[]; tees: Map<string, number>; teamKey: string; label: string; disabled?: boolean; nameOf: NameOf; /** the groups of whoever plays along */ riders?: number[]; onSave: (next: ScrambleGroup[]) => void;
}) {
  const times = useGroupTimes(), at = tees.get(teamKey);
  if (at == null) return null;
  const say = (n: number) => { const t = groupTime(times, n); return `Group ${n}${t ? ` · ${t}` : ""}`; };
  const swapName = (k: string) => { const i = matches.findIndex((m) => k.startsWith(`${m.id}:`)), n = nameOf(matches[i], k.slice(-1) as "a" | "b"); return matches.length > 1 ? `${n} (${matchTitle(matches[i], i)})` : n; };
  return (
    <label data-team-tee-group={label} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 9, color: C.cream, fontSize: 13, fontWeight: 700 }}>
      <span style={{ flex: 1, minWidth: 0 }}>Tee group</span>
      {disabled ? <span style={{ color: C.sage }}>{say(at)}</span> : (
        <select aria-label={`Tee group for ${label}`} value={at} onChange={(e) => onSave(moveTeamToGroup(matches, tees, teamKey, Number(e.target.value), riders))}
          style={{ ...inputStyle, width: 176, flexShrink: 0, padding: "8px 12px", fontSize: 12 }}>
          {teeChoices(matches, tees, teamKey, riders).map((c) => <option key={c.group} value={c.group}>{c.fresh ? "Its own group (last)" : `${say(c.group)}${c.swap.length ? ` · swap with ${c.swap.map(swapName).join(" and ")}` : ""}`}</option>)}
        </select>
      )}
    </label>
  );
}

/** The groups of whoever plays along, for a group's room. */
export const ridersOf = (players: Player[]): number[] => players.filter((p) => p.plays_along && !p.no_show && p.tee_group != null).map((p) => p.tee_group!);

/** One team's agreed handicap (the scramble's "agreed" method): a whole number, blank = scratch. */
export function AgreedHandicap({ label, value, disabled, onSet }: { label: string; value: number | null; disabled?: boolean; onSet: (v: number | null) => void }) {
  const set = (raw: string) => {
    const v = raw.trim() === "" ? null : Math.round(Number(raw));
    if (v !== value && (v == null || (Number.isFinite(v) && v >= -10 && v <= 60))) onSet(v);
  };
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 9, color: C.cream, fontSize: 13, fontWeight: 700 }}>
      <span style={{ flex: 1, minWidth: 0 }}>Agreed handicap</span>
      <input aria-label={`Agreed handicap for ${label}`} inputMode="numeric" defaultValue={value ?? ""} key={String(value)} placeholder="scratch" disabled={disabled} onBlur={(e) => set(e.currentTarget.value)} style={{ ...inputStyle, width: 176, flexShrink: 0, padding: "8px 12px", fontSize: 12 }} />
    </label>
  );
}

/** Under a match whose teams are in different groups. */
export const SplitNote = () => (
  <div data-split-teams style={{ background: "rgba(201,162,39,.12)", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", color: C.cream, fontSize: 11.5, lineHeight: 1.45, marginTop: 10 }}>
    Each team plays in its own group and keeps its own score. Both teams can see the other&apos;s scores.
  </div>
);

/** The tee groups that come out of it, with everybody in each. */
export function WhoGoesOut({ matches, tees, players, nameOf, colourOf }: { matches: ScrambleGroup[]; tees: Map<string, number>; players: Player[]; nameOf: NameOf; colourOf?: (side: "a" | "b") => string }) {
  const times = useGroupTimes(), byKey = new Map(players.map((p) => [pkey(p), p])), riders = players.filter((p) => p.plays_along && !p.no_show && p.tee_group != null);
  const nums = [...new Set([...tees.values(), ...riders.map((p) => p.tee_group!)])].sort((a, b) => a - b);
  if (!nums.length) return null;
  return (
    <div data-who-goes-out style={{ marginTop: 16 }}>
      <div style={{ color: C.cream, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>WHO GOES OUT TOGETHER</div>
      {nums.map((n) => (
        <div key={n} data-goes-out={n} style={{ padding: "8px 0", borderBottom: `1px solid ${C.borderGreen}` }}>
          <div style={{ display: "flex", gap: 8, color: C.cream, fontSize: 13, fontWeight: 800 }}>Group {n}{times ? <span style={{ marginLeft: "auto", color: C.sage }}>{groupTime(times, n) ?? "no tee time yet"}</span> : null}</div>
          {matches.flatMap((m, i) => (["a", "b"] as const).filter((s) => tees.get(`${m.id}:${s}`) === n).map((s) => (
            <div key={`${m.id}:${s}`} style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 2 }}>
              <b style={{ color: colourOf ? colourOf(s) : C.cream }}>{nameOf(m, s)}</b>{matches.length > 1 ? ` · ${matchTitle(m, i)}` : ""} · {m[s].map((k) => byKey.get(k)?.display_name).filter(Boolean).join(", ")}
            </div>
          )))}
          {riders.filter((p) => p.tee_group === n).map((p) => <div key={p.id} style={{ color: C.sage, fontSize: 12, marginTop: 2 }}>{p.display_name} · plays along</div>)}
        </div>
      ))}
    </div>
  );
}

/** Manage Game → Groups for a Ryder Cup scramble: build each match, then say which group each team goes out in. */
export function ScrambleMatchesBuilder({ game, players, onSave, onSetTeeGroup, onBalance, startOver, canBalance, balanceReason, busy }: {
  game: Game; players: Player[]; onSave?: (groups: ScrambleGroup[]) => Promise<void> | void;
  /** a player who plays along rides with a group (on no team) */
  onSetTeeGroup?: (p: Player, group: number | null) => Promise<void>;
  onBalance?: () => Promise<void>; startOver?: React.ReactNode; canBalance: boolean; balanceReason: string; busy: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const teams = game.teams!, perSide = cupTeamSize(game) || 2, byKey = new Map(players.map((p) => [pkey(p), p]));
  const field = players.filter((p) => !p.no_show && !p.plays_along), along = sortByName(players.filter((p) => p.plays_along && !p.no_show));
  const sideOf = (s: "a" | "b") => teams[s === "a" ? 0 : 1], sidePlayers = (s: "a" | "b") => sortByName(field.filter((p) => p.team === sideOf(s).key));
  const saved = ((Array.isArray(game.foursomes) ? game.foursomes : []) as unknown as ScrambleGroup[]).map((m, i) => ({ ...m, a: m.a ?? [], b: m.b ?? [], name: matchTitle(m, i) }));
  const want = Math.max(1, saved.length, Math.ceil(Math.max(sidePlayers("a").length, sidePlayers("b").length) / perSide));
  const matches: ScrambleGroup[] = [...saved];
  for (let n = 1; matches.length < want; n++) if (!matches.some((m) => m.id === `match-${n}`)) matches.push({ id: `match-${n}`, name: `Match ${matches.length + 1}`, a: [], b: [] });
  const tees = currentMatchTees(matches, (k) => byKey.get(k)?.tee_group, perSide);
  const nameOf: NameOf = (_m, s) => sideOf(s).name;
  const started = players.some((p) => (p.scores || []).some((x) => x != null) || p.group_locked) || !!game.alt_shot_scoring_started_at;
  const agreed = scrambleMethodOf(game) === "agreed";   // the organizer enters each team's handicap
  const off = !onSave || started || saving || busy;
  const full = (m: ScrambleGroup) => m.a.length === perSide && m.b.length === perSide;
  const save = async (next: ScrambleGroup[]) => { if (off) return; setSaving(true); try { await onSave!(next.filter((m) => m.a.length || m.b.length)); } finally { setSaving(false); } };
  /** put `key` in this place; whoever was there takes the place `key` leaves (a swap), or comes off their team */
  const place = (m: ScrambleGroup, s: "a" | "b", slot: number, key: string) => {
    const old = m[s][slot] ?? null;
    if ((old ?? "") === key) return;
    void save(pinMatchTees(matches, tees).map((x) => {
      let ks = [...x[s]];
      if (x.id === m.id) {
        const from = key ? ks.indexOf(key) : -1;
        if (from >= 0) { if (old) { ks[from] = old; ks[slot] = key; } return { ...x, [s]: ks }; }
        if (old) ks[slot] = key; else ks.push(key);
        ks = ks.filter(Boolean);
      } else if (key && ks.includes(key)) ks = old ? ks.map((k) => (k === key ? old : k)) : ks.filter((k) => k !== key);
      return { ...x, [s]: ks };
    }));
  };
  const at = new Map(matches.flatMap((m, i) => [...m.a, ...m.b].map((k) => [k, i] as const)));
  const free = (s: "a" | "b") => sidePlayers(s).filter((p) => !at.has(pkey(p)));
  const others = (p: Player, g: number) => players.filter((x) => x.id !== p.id && !x.no_show && x.tee_group === g).length;
  const groupCount = Math.max(0, ...tees.values(), ...along.map((p) => p.tee_group ?? 0));
  return (
    <div data-scramble-matches style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 12 }}>
      <Eyebrow>MATCHES AND TEE GROUPS</Eyebrow>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 8, lineHeight: 1.45 }}>Pick who plays whom, then which group each team goes out in. Changing a team&apos;s group doesn&apos;t change its match.</div>
      {started ? <div style={{ background: "rgba(201,162,39,.12)", border: `1px solid ${C.gold}`, borderRadius: 10, padding: "8px 12px", color: C.cream, fontSize: 11.5, lineHeight: 1.45, marginTop: 10 }}>The matches and tee groups are locked because scoring has started.</div> : null}
      {onBalance ? <div style={{ marginTop: 12 }}>
        <button onClick={() => canBalance && onBalance()} disabled={!canBalance || busy || saving} style={{ ...btn(true), fontSize: 13, opacity: canBalance && !busy && !saving ? 1 : 0.62 }}>{busy ? "Building…" : "⚖️ Build balanced matchups"}</button>
        {startOver}
        {canBalance ? null : <div style={{ color: C.sage, fontSize: 11, marginTop: 6, lineHeight: 1.45 }}>{balanceReason}</div>}
      </div> : null}
      {free("a").length || free("b").length ? <div data-not-on-a-team style={{ marginTop: 12 }}>
        <div style={{ color: C.cream, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>NOT IN A MATCH YET</div>
        {(["a", "b"] as const).filter((s) => free(s).length).map((s) => <div key={s} style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 4 }}><b style={{ color: teamColour(sideOf(s), s === "a" ? 0 : 1) }}>{sideOf(s).name}:</b> {free(s).map((p) => p.display_name).join(", ")}</div>)}
      </div> : null}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, color: C.sage, fontSize: 11, marginTop: 12 }}><b style={{ color: C.cream }}>{matches.filter(full).length} of {matches.length} {matches.length === 1 ? "match" : "matches"} ready</b><span>{field.length} players · {groupCount} {groupCount === 1 ? "group" : "groups"}</span></div>
      <MissingGroupTimes groups={groupCount} />
      {matches.map((m, i) => {
        const ta = tees.get(`${m.id}:a`), tb = tees.get(`${m.id}:b`), ready = full(m);
        return (
          <div key={m.id} data-scramble-match-card={m.name} style={{ background: C.greenMid, borderRadius: 12, padding: 12, marginTop: 10, border: `1px solid ${ready ? C.gold : C.borderGreen}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><div style={{ color: C.cream, fontSize: 15, fontWeight: 800 }}>{m.name}</div><div style={{ marginLeft: "auto", color: ready ? "#FFE08A" : C.sage, fontSize: 11, fontWeight: 800 }}>{ready ? `✓ READY · ${perSide} v ${perSide}` : `NEEDS ${2 * perSide - Math.min(perSide, m.a.length) - Math.min(perSide, m.b.length)} MORE`}</div></div>
            {(["a", "b"] as const).map((s) => (
              <div key={s} style={{ marginTop: 10, paddingTop: 9, borderTop: "1px solid rgba(178,203,189,.22)" }}>
                <div style={{ display: "flex", color: teamColour(sideOf(s), s === "a" ? 0 : 1), fontSize: 12, fontWeight: 800, marginBottom: 7 }}><span>{sideOf(s).name}</span><span style={{ marginLeft: "auto", color: C.sage, fontSize: 11 }}>{m[s].length}/{perSide} selected</span></div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 7 }}>
                  {Array.from({ length: Math.max(perSide, m[s].length) }, (_, slot) => {
                    const key = m[s][slot] ?? "";
                    return (
                      <select key={slot} aria-label={`Match ${i + 1} ${sideOf(s).name} player ${slot + 1}`} value={key} disabled={off || (!key && slot > m[s].length)} onChange={(e) => place(m, s, slot, e.target.value)} style={{ ...inputStyle, width: "100%", minWidth: 0, padding: "8px 12px", fontSize: 12 }}>
                        <option value="">{key ? "Take out of the match" : "Select player…"}</option>
                        {key && !sidePlayers(s).some((p) => pkey(p) === key) ? <option value={key}>{byKey.get(key)?.display_name ?? "Not in the game"}{byKey.get(key)?.no_show ? " · no-show" : ""}</option> : null}
                        {sidePlayers(s).map((p) => { const w = at.get(pkey(p)); return <option key={p.id} value={pkey(p)}>{p.display_name}{w != null && w !== i ? ` · Match ${w + 1}` : ""}</option>; })}
                      </select>
                    );
                  })}
                </div>
                <TeamTeeGroup matches={matches} tees={tees} teamKey={`${m.id}:${s}`} label={`${sideOf(s).name}, ${m.name}`} disabled={off} nameOf={nameOf} riders={ridersOf(players)} onSave={(next) => void save(next)} />
                {agreed ? <AgreedHandicap label={`${sideOf(s).name}, ${m.name}`} value={(s === "a" ? m.a_hcp : m.b_hcp) ?? null} disabled={off || !m[s].length} onSet={(v) => void save(pinMatchTees(matches, tees).map((x) => (x.id === m.id ? { ...x, [s === "a" ? "a_hcp" : "b_hcp"]: v } : x)))} /> : null}
              </div>
            ))}
            {ta != null && tb != null && ta !== tb ? <SplitNote /> : null}
          </div>
        );
      })}
      {along.length ? <div data-plays-along-riders style={{ marginTop: 16 }}>
        <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1 }}>PLAYS ALONG</div>
        <div style={{ color: C.sage, fontSize: 11, marginTop: 4, lineHeight: 1.4 }}>In no match. Pick the group they ride with (their scores go on that group&apos;s card), or a group of their own.</div>
        {along.map((p) => <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, color: C.cream, fontSize: 13, fontWeight: 700 }}><span style={{ flex: 1, minWidth: 0 }}>{p.display_name}</span>
          <select aria-label={`Group for ${p.display_name}`} value={p.tee_group ?? ""} disabled={!onSetTeeGroup || started || saving} onChange={(e) => void onSetTeeGroup?.(p, e.target.value === "" ? null : Number(e.target.value))} style={{ ...inputStyle, width: 176, flexShrink: 0, padding: "8px 12px", fontSize: 12 }}>
            <option value="">Pick a group…</option>
            {Array.from({ length: groupCount }, (_, k) => k + 1).filter((g) => g === p.tee_group || others(p, g) < 4).map((g) => <option key={g} value={g}>{others(p, g) ? `Rides with group ${g}` : `Own group (group ${g})`}</option>)}
            {p.tee_group != null && !others(p, p.tee_group) ? null : <option value={groupCount + 1}>Own group (group {groupCount + 1})</option>}
          </select></label>)}
      </div> : null}
      <WhoGoesOut matches={matches} tees={tees} players={players} nameOf={nameOf} colourOf={(s) => teamColour(sideOf(s), s === "a" ? 0 : 1)} />
    </div>
  );
}
