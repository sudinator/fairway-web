"use client";
// Setup → Teams for a scramble (211.1; 212.11 owner layout). ONE column with every player — name, course handicap, and
// a team selector on the right (No team · Team 1 … · New team; full teams can't be picked) — and a summary of the teams
// below: players, and the team handicap by the game's method (USGA: the working; agreed: a box). Empty teams disappear
// when their last player moves. "Make balanced teams of 2 / 3 / 4" is a shortcut. Captains only: each player is their
// own team. (In Manage Game a Ryder Cup scramble builds its matches in Groups — 212.5, components/game/scramble-tee-groups.) Saving also sets tee groups.
import { askConfirm } from "@/components/confirm";
import { noSplit } from "@/lib/no-split";
import { playerTeams, TeamHead, TeamTag } from "@/components/game/team-tag";
import React, { useState } from "react";
import { sortByName } from "@/lib/names";
import { C } from "@/lib/golf";
import { btn, inputStyle } from "@/components/ui";
import { chBasis, pkey, scrambleMethodOf } from "@/lib/game-shape";
import { scrambleTeamHandicap, customAllowanceFor } from "@/lib/scramble";
import { balanceScrambleTeams, scrambleSetupProblem, scrambleTeeGroups, teamNameOf, versusNamed, storedName, cupScrambleMatches, cupSideNames, currentMatchTees, SCRAMBLE_GROUP_MAX, type ScrambleGroup } from "@/lib/scramble-teams";
import { defaultScrambleSize } from "@/lib/one-step-create";
import { SCRAMBLE_METHOD_LABEL, scrambleMethodText } from "@/lib/scramble-method";
import type { Game, Player } from "@/lib/game-types";
import { lowdownCountOf, lowdownSetupProblem, lowdownSubtitle, sittersFor, lowdownModeOf } from "@/lib/lowdown";
import { GroupTime, MissingGroupTimes } from "@/components/game/group-times";
import { TeamTeeGroup, SplitNote, WhoGoesOut, ridersOf } from "@/components/game/scramble-tee-groups";
import { cupTeamSize } from "@/lib/structure-ops";

type Slot = { groupId: string; side: "a" | "b"; name: string; nick: boolean; members: string[]; hcp: number | null; matchName: string | null };

/** Every team slot in order (team v team: both sides of every match). 212.143: a team is named after its players
 *  ("Sud/Rathore") unless the organizer gave it a nickname; a Ryder Cup game's sides keep the Cup's names. */
function slotsOf(groups: ScrambleGroup[], mode: "field" | "match", sideNames: [string, string] | null, nameOf?: (k: string) => string | undefined): Slot[] {
  const out: Slot[] = [];
  let n = 0;
  for (const g of groups) for (const side of mode === "match" ? (["a", "b"] as const) : (["a"] as const)) {
    n++;
    const h = g[side === "a" ? "a_hcp" : "b_hcp"];
    const tn = teamNameOf(g, side, n, sideNames, nameOf, groups.flatMap((x) => [...x.a, ...x.b]));
    out.push({ groupId: g.id, side, name: tn.full, nick: tn.nick && !sideNames, members: (g[side] || []) as string[], hcp: typeof h === "number" ? h : null, matchName: mode === "match" && side === "a" && (sideNames || groups.length > 1) ? g.name : null });
  }
  return out;
}

export function ScrambleTeamsBuilder({ game, players, readOnly, onSave, teamSize: pickedSize, onSetPlaysAlong, startOwn, askFirst }: {
  game: Game; players: Player[]; readOnly: boolean; onSave: (groups: ScrambleGroup[]) => Promise<void> | void;
  /** 212.186: a player who plays along — on the course on their own card, on no team; the toggle after each name */
  onSetPlaysAlong?: (p: Player, next: boolean) => Promise<void>;
  /** 212.142: the team size picked on Format (Create's draft); Manage Game reads the game's own (or the teams') */
  teamSize?: 1 | 2 | 3 | 4 | null;
  /** 212.211: the teams came from the Cup's captains, so open on "Pick my own", not on "Balanced by handicap" */
  startOwn?: boolean;
  /** 212.211: teams already saved, or set by the captains: Rebalance asks before it replaces them */
  askFirst?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  // 212.142 (owner: "Balanced by handicap" or "pick my own" — no re-sizing here): balanced shows the teams and a
  // Rebalance at the same size; "Pick my own" adds each player's team selector
  const [pickOwn, setPickOwn] = useState(!!startOwn);
  const [renaming, setRenaming] = useState<string | null>(null);
  // 212.141: the Lowdown builds its teams here too — own ball, so no team handicap: "Best 2 of 3", and each player's
  // sit-out holes when uneven teams rotate (the line-up order IS the rotation order)
  const lowdown = game.game_type === "lowdown";
  const captains = !lowdown && game.scramble_team_size === 1;
  const maxPer = captains ? 1 : 4;
  // 212.141: a Ryder Cup Lowdown's groups are its matches (side A's team v side B's), as a Cup scramble's
  const mode = game.scramble_mode === "match" || (lowdown && Array.isArray(game.teams) && game.teams.length === 2) ? "match" : "field";
  const method = scrambleMethodOf(game);
  const nh = Array.isArray(game.holes_meta) ? game.holes_meta.length : 18;
  const live = players.filter((p) => !p.no_show && !p.plays_along);
  // 212.33 (owner, staging game 386503): no-shows keep their team place, so they are SHOWN — listed below the players
  // and marked inside their team. They used to be hidden while still counted: a team "had a player" but showed none.
  const out = players.filter((p) => p.no_show || p.plays_along);   // 212.186: + plays along
  const byKey = new Map(players.map((p) => [pkey(p), p]));
  const ch = (p: Player) => Number(chBasis(p, game.course_par, nh >= 18 ? undefined : nh) ?? 0);
  const groups = (Array.isArray(game.foursomes) ? game.foursomes : []) as unknown as ScrambleGroup[];
  const cup = Array.isArray(game.teams) && game.teams.length === 2 ? cupSideNames(game) : null;
  // 212.184 / 212.195: the Cup side after the name. A club game's own teams are what this screen picks — each row's selector says it
  const sideOf = cup ? playerTeams(game, players) : () => null;
  const bySideThenName = (ps: Player[]) => { const at = (p: Player) => (sideOf(p)?.key ?? "~") === game.teams?.[0]?.key ? 0 : sideOf(p) ? 1 : 2; return [...sortByName(ps)].sort((x, y) => at(x) - at(y)); };
  const nameOfKey = (k: string) => byKey.get(k)?.display_name;
  const slots = slotsOf(groups, mode, mode === "match" ? cup : null, nameOfKey);
  const slotOf = (key: string) => slots.findIndex((t) => t.members.includes(key));
  const noShows = out.map((p) => ({ key: pkey(p), name: p.display_name, along: !p.no_show && !!p.plays_along }));
  const problem = lowdown
    ? lowdownSetupProblem(groups, live.map(pkey), { count: lowdownCountOf(game), noShows, exact: mode === "match" ? (game.lowdown_team_size ?? null) : null })
    : scrambleSetupProblem(groups, live.map(pkey), mode, { size: captains ? 1 : null, method, noShows });
  const sizes = slots.filter((t) => t.members.length).map((t) => t.members.length);
  const mixed = !captains && new Set(sizes).size > 1;
  const count = lowdownCountOf(game);
  // the rotation runs over the players in the field (a no-show who never scored isn't in it) — the engine's rule
  const scored = (k: string) => (byKey.get(k)?.scores || []).some((x) => x != null && x > 0);
  const fieldOf = (members: string[]) => members.filter((k) => !byKey.get(k)?.plays_along && (!byKey.get(k)?.no_show || scored(k)));
  const fieldSizes = slots.map((t) => fieldOf(t.members).length).filter((n) => n > 0);
  const pool = fieldSizes.length ? Math.min(...fieldSizes) : null;
  const rotate = lowdown && new Set(fieldSizes).size > 1 && game.lowdown_rotation !== false;
  const holeNos = (Array.isArray(game.holes_meta) ? game.holes_meta : []).map((h) => h.n);
  /** "sits out 1, 4, 7, 10, 13, 16" — this player's holes off under the rotation */
  const sitLine = (members: string[], k: string) => {
    if (!rotate || pool == null) return null;
    const idx = holeNos.map((_, i) => i).filter((i) => sittersFor(fieldOf(members), pool, i).includes(k));
    return idx.length ? `sits out ${idx.map((i) => holeNos[i]).join(", ")}` : null;
  };

  const save = async (next: ScrambleGroup[]) => { setBusy(true); try { await onSave(next); } finally { setBusy(false); } };
  // empty teams disappear (a match only when both sides are empty)
  const tidy = (gs: ScrambleGroup[]) => gs.filter((g) => g.a.length || g.b.length);
  // 212.143: a new team is named after whoever joins it (no stored name)
  const newGroup = (n: number): ScrambleGroup => (mode === "match" ? { id: `match-${Date.now()}-${n}`, name: `Match ${n}`, a: [], b: [] } : { id: `team-${Date.now()}-${n}`, name: `Team ${n}`, a: [], b: [] });
  /** place a player: "" = no team, "new" = a new team, else a slot index */
  const place = (key: string, choice: string) => {
    let next = groups.map((g) => ({ ...g, a: g.a.filter((k) => k !== key), b: g.b.filter((k) => k !== key) }));
    if (choice === "new") {
      const open = mode === "match" ? next.find((g) => g.a.length && !g.b.length) : null;   // fill a match's empty side first
      if (open) open.b = [key];
      else { const g = newGroup(next.length + 1); g.a = [key]; next = [...next, g]; }
    } else if (choice !== "") {
      const t = slots[Number(choice)];
      const dest = next.find((g) => g.id === t?.groupId);
      if (dest && t) dest[t.side] = [...dest[t.side], key];
    }
    void save(tidy(next));
  };
  // 212.142: the size is the game's — picked once on Format. Manage Game: a Lowdown's stored size; a scramble's teams
  // as they are (their largest), or the suggested size for the field when there are none yet.
  const currentMax = Math.max(0, ...slots.map((t) => t.members.length));
  const size: 1 | 2 | 3 | 4 = captains ? 1 : (pickedSize && pickedSize !== 1 ? pickedSize
    : lowdown ? ((Number(game.lowdown_team_size) || 3) as 2 | 3 | 4)
    : mode === "match" && cup ? ((Number(game.scramble_team_size) || 2) as 2 | 3 | 4)
    : currentMax >= 2 ? (Math.min(4, currentMax) as 2 | 3 | 4) : defaultScrambleSize(live.length));
  const keep = (next: ScrambleGroup[]) => {
    // the organizer's nicknames survive a rebalance, team by team in order; every other team is named after its players
    const nicks = slotsOf(groups, mode, null).filter((t) => t.nick).map((t) => t.name);
    if (!nicks.length || (mode === "match" && cup)) return next;
    if (mode === "field") return next.map((g, i) => (nicks[i] ? { ...g, name: nicks[i] } : g));
    let k = 0;
    return next.map((g) => versusNamed(g, g.a.length ? nicks[k++] ?? null : null, g.b.length ? nicks[k++] ?? null : null));
  };
  const balance = async () => {
    if (askFirst && groups.length && !(await askConfirm({ title: "Replace the teams?", message: "The teams set now are replaced with new ones, balanced by handicap.", confirmLabel: "Replace", cancelLabel: "Keep them", danger: true }))) return;
    const tp = live.map((p) => ({ key: pkey(p), ch: ch(p) }));
    // a Ryder Cup game: teams within each side, side v side, at the session's size
    const next = cup && mode === "match"
      ? cupScrambleMatches(live.filter((p) => p.team === game.teams![0].key).map((p) => ({ key: pkey(p), ch: ch(p) })), live.filter((p) => p.team === game.teams![1].key).map((p) => ({ key: pkey(p), ch: ch(p) })), size as 2 | 3 | 4)
      // a club game's team v team is exactly two teams — split the field in two (212.142 cold review: at the suggested
      // size 7 players made three teams and an unbalanceable match)
      : balanceScrambleTeams(tp, mode === "match" ? (Math.min(4, Math.max(2, Math.ceil(live.length / 2))) as 2 | 3 | 4) : size, mode);
    if (next) void save(keep(next));
  };
  const [renameNote, setRenameNote] = useState<string | null>(null);
  const rename = (t: Slot, raw: string) => {
    // 212.143: a nickname ("The Hackers"); clearing it goes back to the players' names
    const name = raw.trim().replace(/\s+/g, " ").slice(0, 30);
    setRenaming(null); setRenameNote(null);
    if (name === t.name) return;
    if (name) {
      if (slots.some((x) => x !== t && x.name.toLowerCase() === name.toLowerCase())) { setRenameNote(`Another team is already called ${name}.`); return; }
      if (/^(Team|Match) \d+$/i.test(name) || / v /i.test(name)) { setRenameNote("Pick a name — not a number, and without \" v \"."); return; }
      // 212.143 (cold review): 212.142's default names ("Team Woods") read as defaults, so they can't be a nickname
      if (!storedName(name)) { setRenameNote(`"${name}" was one of the old default names — pick another.`); return; }
    }
    const nickOf = (g: ScrambleGroup, side: "a" | "b") => slots.find((x) => x.groupId === g.id && x.side === side && x.nick)?.name ?? null;
    void save(groups.map((g) => (g.id !== t.groupId ? g : mode === "match"
      ? versusNamed(g, t.side === "a" ? (name || null) : nickOf(g, "a"), t.side === "b" ? (name || null) : nickOf(g, "b"))
      : { ...g, name: name || `Team ${groups.indexOf(g) + 1}` })));
  };
  // 212.34 (owner): GROUPS ON THE COURSE — small teams (2 players, or captains) can share a tee group, so one scorer
  // keeps one card for every team in it. Shown from the players' SAVED tee groups (what scoring uses); a change pins
  // every team's group (foursomes[].tee) so later team edits keep the plan; lib/scramble-teams applies the rules.
  const teams = mode === "field" ? groups.filter((g) => g.a.length + g.b.length > 0) : [];
  const showGroups = !lowdown && teams.length >= 2 && teams.some((g) => g.a.length + g.b.length <= 2);   // 212.188: a Lowdown's groups are free — their own editor
  const plan = scrambleTeeGroups(groups, mode, captains);
  const groupOf = (g: ScrambleGroup) => {
    const saved = [...g.a, ...g.b].map((k) => byKey.get(k)?.tee_group).filter((x): x is number => typeof x === "number");
    return saved.length ? Math.min(...saved) : plan.get(g.id) ?? 1;
  };
  // 212.210: team v team — the tee group of each team, apart from its match
  const tees = !lowdown && mode === "match" ? currentMatchTees(groups, (k) => byKey.get(k)?.tee_group, cupTeamSize(game)) : null;
  const sideName = (m: ScrambleGroup, s: "a" | "b") => slots.find((t) => t.groupId === m.id && t.side === s)?.name ?? "Team";
  const teamSize = (g: ScrambleGroup) => g.a.length + g.b.length;
  const nameOfGroup = (g: ScrambleGroup) => slots.find((t) => t.groupId === g.id)?.name ?? g.name;
  const current = new Map(teams.map((g) => [g.id, groupOf(g)]));
  const groupNos = Array.from(new Set(current.values())).sort((x, y) => x - y);
  const loadOf = (n: number) => teams.filter((g) => current.get(g.id) === n).reduce((t, g) => t + teamSize(g), 0);
  const moveTeam = (groupId: string, choice: string) => {
    const target = choice === "new" ? Math.max(0, ...groupNos) + 1 : Number(choice);
    void save(groups.map((g) => ({ ...g, tee: g.id === groupId ? target : current.get(g.id) ?? g.tee ?? null })));
  };
  const setHcp = (groupId: string, side: "a" | "b", raw: string) => {
    const v = raw.trim() === "" ? null : Math.round(Number(raw));
    if (v != null && (!Number.isFinite(v) || v < -10 || v > 60)) return;
    void save(groups.map((gr) => (gr.id === groupId ? { ...gr, [side === "a" ? "a_hcp" : "b_hcp"]: v } : gr)));
  };

  return (
    <div data-scramble-teams>
      {lowdown ? (
        <>
          <div data-lowdown-teams-head style={{ color: C.cream, fontSize: 12.5, fontWeight: 700 }}>
            Teams of 2 to 4 · {lowdownSubtitle(count, pool)} · {lowdownModeOf(game as never) === "match" ? "team v team" : "one leaderboard"}
          </div>
          <details data-lowdown-method style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>
            <summary style={{ cursor: "pointer" }}>Everyone plays their own ball; each hole a team counts its best {count} net score{count === 1 ? "" : "s"}. <span style={{ color: C.gold }}>Uneven teams?</span></summary>
            <div style={{ marginTop: 4 }}>{game.lowdown_rotation === false
              ? "The sit-out rotation is off: a bigger team counts its best scores from all its players."
              : "A team bigger than the smallest sits one player out on each hole, in turn — the order players are listed below — so every team counts from the same number of scores. Each player's holes off are shown with the team."}</div>
          </details>
        </>
      ) : (<>
      <div style={{ color: C.cream, fontSize: 12.5, fontWeight: 700 }}>
        {captains ? "Captains only" : "Teams of 2 to 4"} · {mode === "match" ? "team v team" : "one leaderboard"} · {SCRAMBLE_METHOD_LABEL[method]}
      </div>
      {/* 212.16: one line; the full explanation on a tap (it pushed every control down five lines) */}
      <details data-scramble-method style={{ color: C.sage, fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>
        <summary style={{ cursor: "pointer" }}>{captains ? "Each captain enters their team's score — teammates play outside the app." : method === "agreed" ? "Enter each team's agreed handicap below." : "Team handicaps are worked out from the players' course handicaps."} <span style={{ color: C.gold }}>How?</span></summary>
        <div style={{ marginTop: 4 }}>{scrambleMethodText(method, captains ? 1 : 4)}</div>
      </details>
      </>)}

      {!readOnly ? (captains ? (
        <button disabled={busy || !live.length} onClick={() => balance()} style={{ ...btn(!groups.length), width: "100%", marginTop: 10, fontSize: 13 }}>{groups.length ? "Remake: a team for each captain" : "A team for each captain"}</button>
      ) : (
        <>
          {/* 212.142: the size was picked on Format — here only how the teams are made */}
          <div style={{ color: C.sage, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>TEAMS OF {size}</div>
          <div data-teams-method style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button data-teams-method-opt="balanced" disabled={busy} onClick={() => { setPickOwn(false); if (!groups.length) balance(); }} style={{ ...btn(!pickOwn), flex: 1, fontSize: 13 }}>{noSplit("Balanced by handicap")}</button>
            <button data-teams-method-opt="own" disabled={busy} onClick={() => setPickOwn(true)} style={{ ...btn(pickOwn), flex: 1, fontSize: 13 }}>Pick my own</button>
          </div>
          {!pickOwn ? (
            <button data-teams-rebalance disabled={busy || live.length < 2} onClick={() => balance()} style={{ ...btn(false), width: "100%", marginTop: 8, fontSize: 13 }}>{groups.length ? `Rebalance (teams of ${size})` : `Make balanced teams of ${size}`}</button>
          ) : <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>Choose each player&apos;s team below.</div>}
        </>
      )) : null}
      {renameNote ? <div data-team-rename-note style={{ color: C.gold, fontSize: 12, marginTop: 8 }}>{renameNote}</div> : null}
      {problem ? <div data-scramble-problem style={{ color: C.gold, fontSize: 12.5, marginTop: 10 }}>{problem}</div> : null}

      {/* PLAYERS — one column, a team selector on the right (212.142: with "Pick my own", or when someone isn't on a team) */}
      {/* 212.193: also whenever someone plays along or is a no-show — the balanced view said nothing about them */}
      {pickOwn || captains || live.some((p) => slotOf(pkey(p)) < 0) || out.length ? (<>
      <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 14 }}>PLAYERS</div>
      <div data-scramble-players style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", marginTop: 6 }}>
        {/* 212.48: alphabetical by first name. 212.216: a Cup game lists each side under its name */}
        {bySideThenName(live).map((p, i, all) => {
          const k = pkey(p), at = slotOf(k), side = sideOf(p), head = cup && (i === 0 || sideOf(all[i - 1])?.key !== side?.key) ? side ?? { name: "Not on a team", colour: C.sage } : null;
          return (
            <React.Fragment key={p.id}>
            {head ? <TeamHead team={head} style={{ marginTop: i ? 14 : 4, marginBottom: 6 }} /> : null}
            <div data-scramble-player={p.display_name} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: i && !head ? 8 : 0, paddingTop: i && !head ? 8 : 0, borderTop: i && !head ? `1px solid ${C.borderGreen}` : "none" }}>
              <span style={{ flex: 1, minWidth: 0, color: C.cream, fontSize: 13.5, fontWeight: 700 }}>
                {p.display_name}<span style={{ display: "block", color: C.sage, fontSize: 11, fontWeight: 500 }}>course hcp {ch(p).toFixed(1)}</span>
              </span>
              {!readOnly && onSetPlaysAlong ? (
                <button data-plays-along={p.display_name} aria-pressed={false} title="Plays along: on the course on their own card, on no team" disabled={busy}
                  onClick={() => { if (at >= 0) place(k, ""); void onSetPlaysAlong(p, true); }}
                  style={{ width: 44, height: 44, borderRadius: 8, padding: 0, fontSize: 11, fontWeight: 800, cursor: "pointer", flexShrink: 0, background: "transparent", color: C.sage, border: `1px solid ${C.borderGreen}` }}>Along</button>
              ) : null}
              {readOnly ? <span style={{ color: C.cream, fontSize: 13 }}>{at >= 0 ? slots[at].name : "No team"}</span> : (
                <select aria-label={`Team for ${p.display_name}`} disabled={busy} value={at >= 0 ? String(at) : ""} onChange={(e) => place(k, e.target.value)}
                  style={{ ...inputStyle, width: 150, flexShrink: 0, padding: "8px 12px", fontSize: 13 }}>
                  <option value="">No team</option>
                  {slots.map((t, si) => (si !== at && t.members.length >= maxPer ? null
                    : <option key={si} value={si}>{t.name}{t.matchName ? ` (${t.matchName})` : ""}{si !== at && t.members.length ? ` · ${t.members.length} player${t.members.length === 1 ? "" : "s"}` : ""}</option>))}
                  {at === -1 || slots[at]?.members.length > 1 ? <option value="new">New team</option> : null}
                </select>
              )}
            </div>
            </React.Fragment>
          );
        })}
        {/* 212.33: no-shows — not playing; one tap takes them off their team (they can't be put on one) */}
        {out.map((p) => {
          const k = pkey(p), at = slotOf(k);
          return (
            <div key={p.id} data-scramble-noshow={p.display_name} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.borderGreen}` }}>
              <span style={{ flex: 1, minWidth: 0, color: C.sage, fontSize: 13.5, fontWeight: 700 }}>
                {p.display_name}<TeamTag team={sideOf(p)} /><span style={{ display: "block", color: C.gold, fontSize: 11, fontWeight: 700 }}>{p.no_show ? "No-show" : "Plays along — own card, counts for nothing here"}{at >= 0 ? ` · still on ${slots[at].name}` : ""}</span>
              </span>
              {!readOnly && !p.no_show && p.plays_along && onSetPlaysAlong ? (
                <button data-plays-along={p.display_name} aria-pressed title="Playing along — tap to count them again" disabled={busy} onClick={() => void onSetPlaysAlong(p, false)}
                  style={{ width: 44, height: 44, borderRadius: 8, padding: 0, fontSize: 11, fontWeight: 800, cursor: "pointer", flexShrink: 0, background: "transparent", color: C.gold, border: `1px solid ${C.gold}`, lineHeight: 1.1 }}>Along ✓</button>
              ) : null}
              {readOnly || at < 0 ? <span style={{ color: C.sage, fontSize: 13 }}>{at >= 0 ? slots[at].name : "No team"}</span> : (
                <select aria-label={`Team for ${p.display_name}`} disabled={busy} value={String(at)} onChange={(e) => place(k, e.target.value)}
                  style={{ ...inputStyle, width: 150, flexShrink: 0, padding: "8px 12px", fontSize: 13 }}>
                  <option value={String(at)}>{slots[at].name}</option>
                  <option value="">No team</option>
                </select>
              )}
            </div>
          );
        })}
      </div>

      </>) : null}

      {/* SUMMARY — the teams, below */}
      {slots.some((t) => t.members.length) ? <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 16 }}>TEAMS</div> : null}
      {mixed ? <div data-scramble-mixed style={{ color: C.sage, fontSize: 11.5, marginTop: 4 }}>Teams of different sizes ({slots.filter((t) => t.members.length).map((t) => `${t.name}: ${t.members.length}`).join(", ")}) — {lowdown ? (rotate ? `the bigger teams sit players out in turn, so every team counts its best ${count} of ${pool}.` : `each team counts its best ${count} from all its players (rotation off).`) : "each uses the percentages for its own size."}</div> : null}
      {slots.map((t) => {
        if (!t.members.length) return null;
        const members = t.members.map((k) => byKey.get(k)).filter((p): p is Player => !!p);
        const th = !lowdown && method === "usga" && members.length >= 2 && members.length <= 4 ? scrambleTeamHandicap(members.map(ch), false, customAllowanceFor(game.scramble_allowance, members.length)) : null;
        const shown = lowdown ? lowdownSubtitle(count, rotate ? pool : members.length) : method === "gross" ? "Gross" : method === "agreed" ? (t.hcp != null ? `Team handicap ${t.hcp}` : "Scratch (no handicap entered)") : th ? `Team handicap ${th.total}` : "2 to 4 players";
        return (
          <React.Fragment key={`${t.groupId}-${t.side}`}>
            {t.matchName ? <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 12 }}>{t.matchName.toUpperCase()}</div> : null}
            <div data-scramble-team={t.name} style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", marginTop: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ color: C.cream, fontWeight: 800, fontSize: 14, flex: 1, minWidth: 0 }}>
                  {/* 212.142: tap a team's name to rename it (a Ryder Cup side's name is the Cup's) */}
                  {renaming === `${t.groupId}:${t.side}` ? (
                    <input autoFocus aria-label={`Rename ${t.name}`} defaultValue={t.nick ? t.name : ""} placeholder={t.nick ? "Clear for the players' names" : t.name} maxLength={30} data-team-rename-input
                      onBlur={(e) => rename(t, e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }}
                      style={{ ...inputStyle, padding: "6px 12px", width: "100%" }} />
                  ) : !readOnly && !(mode === "match" && cup) ? (
                    <button type="button" data-team-rename={t.name} onClick={() => setRenaming(`${t.groupId}:${t.side}`)} style={{ background: "none", border: "none", padding: "8px 0", minHeight: 36, color: C.cream, fontWeight: 800, fontSize: 14, cursor: "pointer", textAlign: "left" }}>{noSplit(t.name, <>{"\u00a0"}<span aria-hidden style={{ color: C.sage, fontSize: 12, fontWeight: 500 }}>✎</span></>, 0)}</button>
                  ) : t.name}
                  {!captains ? <span style={{ color: C.sage, fontWeight: 500, fontSize: 12 }}> · {members.length} player{members.length === 1 ? "" : "s"}{members.length >= maxPer ? " (full)" : ""}</span> : null}</span>
                {!lowdown && method === "agreed" && !readOnly ? null : <span style={{ color: C.gold, fontWeight: 800, fontSize: 13 }}>{shown}</span>}
              </div>
              {members.map((p, i) => {
                const part = th?.parts.find((x) => x.index === i);
                return (
                  <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4, fontSize: 12.5 }}>
                    <span style={{ color: C.cream }}>{noSplit(p.display_name, <>{captains ? " · captain" : ""}{p.no_show ? <span style={{ color: C.gold, fontWeight: 700 }}> · no-show</span> : null}</>)}
                      {lowdown && sitLine(t.members, pkey(p)) ? <span data-lowdown-sits style={{ display: "block", color: C.sage, fontSize: 11 }}>{sitLine(t.members, pkey(p))}</span> : null}</span>
                    <span style={{ color: C.sage }}>{ch(p).toFixed(1)}{part ? ` × ${Math.round(part.pct * 100)}% = ${part.counts.toFixed(1)}` : ""}</span>
                  </div>
                );
              })}
              {th ? <div style={{ color: C.sage, fontSize: 11, marginTop: 6 }}>{th.raw.toFixed(2)}, rounded to {th.total}</div> : null}
              {!lowdown && method === "agreed" && !readOnly ? (
                <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12, color: C.sage }}>
                  Agreed team handicap
                  <input aria-label={`${t.name} team handicap`} inputMode="numeric" defaultValue={t.hcp ?? ""} key={`${t.groupId}-${t.side}-${t.hcp ?? ""}`} placeholder="scratch" disabled={busy}
                    onBlur={(e) => { const raw = e.currentTarget.value; if ((raw.trim() === "" ? null : Math.round(Number(raw))) !== t.hcp) setHcp(t.groupId, t.side, raw); }}
                    style={{ ...inputStyle, width: 110 }} />
                </label>
              ) : null}
              {tees ? <TeamTeeGroup matches={groups} tees={tees} teamKey={`${t.groupId}:${t.side}`} label={groups.length > 1 ? `${t.name}, ${groups.find((g) => g.id === t.groupId)?.name ?? ""}` : t.name} disabled={readOnly || busy} nameOf={sideName} riders={ridersOf(players)} onSave={(next) => void save(next)} /> : null}
            </div>
            {tees && t.side === "b" && tees.get(`${t.groupId}:a`) != null && tees.get(`${t.groupId}:a`) !== tees.get(`${t.groupId}:b`) ? <SplitNote /> : null}
          </React.Fragment>
        );
      })}

      {tees ? <><MissingGroupTimes groups={Math.max(0, ...tees.values())} /><WhoGoesOut matches={groups} tees={tees} players={players} nameOf={sideName} /></> : null}
      {showGroups ? (
        <div data-scramble-groups>
          <div style={{ color: C.gold, fontSize: 11, fontWeight: 800, letterSpacing: 1, marginTop: 16 }}>GROUPS ON THE COURSE</div>
          <div style={{ color: C.sage, fontSize: 11.5, marginTop: 4 }}>Teams in the same group share one scorecard — one person can keep score for all of them. Up to {SCRAMBLE_GROUP_MAX} {captains ? "teams" : "players"} a group.</div>
          <MissingGroupTimes groups={Math.max(0, ...current.values())} />
          {groupNos.map((n) => {
            const inGroup = teams.filter((g) => current.get(g.id) === n);
            return (
              <div key={n} data-scramble-group={`Group ${n}`} style={{ background: C.greenLight, borderRadius: 12, padding: "8px 12px", marginTop: 8 }}>
                <div data-scramble-group-head style={{ color: C.cream, fontWeight: 800, fontSize: 14 }}>Group {n}<GroupTime n={n} />: {inGroup.map((g) => nameOfGroup(g)).join(" + ")}<span style={{ color: C.sage, fontWeight: 500, fontSize: 12 }}> · {loadOf(n)} {captains ? "team" : "player"}{loadOf(n) === 1 ? "" : "s"}</span></div>
                {inGroup.map((g) => {
                  const names = [...g.a, ...g.b].map((k) => byKey.get(k)?.display_name).filter(Boolean).join(", ");
                  const fits = groupNos.filter((m) => m === n || loadOf(m) + teamSize(g) <= SCRAMBLE_GROUP_MAX);
                  return (
                    <div key={g.id} data-scramble-group-team={nameOfGroup(g)} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
                        <span style={{ display: "block", color: C.cream, fontWeight: 700 }}>{nameOfGroup(g)}</span>
                        <span style={{ display: "block", color: C.sage, fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{names}</span>
                      </span>
                      {readOnly ? null : (
                        <select aria-label={`Group for ${nameOfGroup(g)}`} disabled={busy} value={String(n)} onChange={(e) => moveTeam(g.id, e.target.value)}
                          style={{ ...inputStyle, width: 130, flexShrink: 0, padding: "8px 12px", fontSize: 13 }}>
                          {fits.map((m) => <option key={m} value={String(m)}>Group {m}</option>)}
                          {inGroup.length > 1 ? <option value="new">Own group</option> : null}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
