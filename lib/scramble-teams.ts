// Scramble teams (211.1) — how a scramble's teams are stored and balanced. Pure.
//
// Teams live in games.foursomes (the group structure alternate shot uses):
//   * "field" (one leaderboard): each group is ONE team — { id, name: "Team 1", a: [players], b: [] };
//   * "match" (team v team):     each group is ONE match — { id, name: "Match 1", a: [team], b: [team] }.
// Who plays whom (here) and who goes out together (game_players.tee_group) are separate (212.210): a team never splits, but the
// two teams of a match may be in different tee groups, each keeping its own score.

// 211.8: a_hcp / b_hcp — a team handicap the organizer entered (null / absent = calculated from its players).
// 212.142: a_name / b_name — a team v team game's two team names (a one-leaderboard team's name is `name`).
export type ScrambleGroup = { id: string; name: string; a: string[]; b: string[]; a_hcp?: number | null; b_hcp?: number | null; tee?: number | null; a_name?: string | null; b_name?: string | null; /** 212.210: team v team — the tee group picked for each team */ a_tee?: number | null; b_tee?: number | null };

/** 212.142's default names ("Team Hogan"): read as defaults, never as an organizer's nickname (212.143 — the owner
 *  swapped them for the players' own names). */
const LEGACY_LEGENDS = new Set(["Hogan", "Nicklaus", "Palmer", "Snead", "Jones", "Hagen", "Sarazen", "Nelson", "Vardon", "Watson",
  "Trevino", "Ballesteros", "Faldo", "Woods", "Mickelson", "Els", "Norman", "Casper", "Floyd", "Miller",
  "Irwin", "Stewart", "Langer", "Woosnam", "Olazabal", "McIlroy", "Spieth", "Scheffler", "Rahm", "Couples",
  "Singh", "Price", "Thomson", "Locke", "Morris", "Zaharias", "Wright", "Rawls", "Berg", "Whitworth",
  "Suggs", "Lopez", "Sorenstam", "Webb", "Pak", "Ochoa", "Inkster", "Davies", "Ko", "Korda"]);

/** A NICKNAME the organizer gave a team, or null when the stored name is a default — "Team 3", "Match 1", or one of
 *  212.142's legend names. Without a nickname a team is named after its players (playersTeamName). */
export const storedName = (x: string | null | undefined) => {
  const t = (x ?? "").trim();
  if (!t || /^(Team|Match) \d+$/.test(t)) return null;
  const legend = /^Team (\S+)$/.exec(t);
  return legend && LEGACY_LEGENDS.has(legend[1]) ? null : t;
};

// ── 212.143: a team is named after its players ───────────────────────────────────────────────────────────────────
// Owner, Dec 2: "name the teams after the last names of the players — something like Sud/Srinivasan/Sarin/Rathore …
// Sud+3 is better than S/S/S/R if it is too long". One rule for every team format.
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
/** "Amit Sud" → "Sud"; "DeShawn Brooks Jr." → "Brooks"; a one-word name (a guest) → itself. */
export function lastNameOf(display: string | null | undefined): string {
  const parts = (display ?? "").trim().split(/\s+/).filter(Boolean);
  while (parts.length > 1 && SUFFIX.test(parts[parts.length - 1])) parts.pop();
  return parts[parts.length - 1] ?? "?";
}
/**
 * A team's name from its players, in line-up order: `full` "Sud/Srinivasan/Sarin/Rathore", `short` "Sud +3" (the first
 * player and a count — where space is tight). Two players sharing a last name in `scope` (the team, or the match it is
 * in) get a first initial: "Patel R/Patel N".
 */
export function playersTeamName(names: (string | null | undefined)[], scope: (string | null | undefined)[] = names): { full: string; short: string } {
  const lasts = names.map(lastNameOf);
  const clash = (ln: string) => scope.filter((n) => lastNameOf(n).toLowerCase() === ln.toLowerCase()).length > 1;
  const label = names.map((n, i) => {
    if (!clash(lasts[i])) return lasts[i];
    const first = (n ?? "").trim().split(/\s+/)[0] ?? "";
    return first && first !== lasts[i] ? `${lasts[i]} ${first[0].toUpperCase()}` : lasts[i];
  });
  if (!label.length) return { full: "Team", short: "Team" };
  return { full: label.join("/"), short: label.length > 1 ? `${label[0]} +${label.length - 1}` : label[0] };
}

export type TeamPlayer = { key: string; ch: number | null };

/** Team sizes as even as possible within 2–4 (e.g. 10 players in teams of 4 → 4, 3, 3). null = can't (fewer than 2).
 *  Size 1 (211.8): every player is their own team — their teammates play outside the app. */
export function scrambleTeamSizes(players: number, size: 1 | 2 | 3 | 4): number[] | null {
  if (size === 1) return players >= 1 ? Array(players).fill(1) : null;
  if (players < 2) return null;
  let teams = Math.ceil(players / size);
  while (teams > 1 && Math.floor(players / teams) < 2) teams--;
  const base = Math.floor(players / teams), extra = players % teams;
  const sizes = Array.from({ length: teams }, (_, i) => base + (i < extra ? 1 : 0));
  return sizes.every((n) => n >= 2 && n <= 4) ? sizes : null;
}

/**
 * Balanced teams: players spread by course handicap, snake-style (lowest to team 1, next to team 2 … then back),
 * so every team gets a fair mix. For team v team, teams are paired into matches in order (1 v 2, 3 v 4, …).
 */
export function balanceScrambleTeams(players: TeamPlayer[], size: 1 | 2 | 3 | 4, mode: "field" | "match"): ScrambleGroup[] | null {
  const sizes = scrambleTeamSizes(players.length, size);
  if (!sizes) return null;
  const sorted = [...players].sort((x, y) => (x.ch ?? 99) - (y.ch ?? 99) || x.key.localeCompare(y.key));
  const teams: string[][] = sizes.map(() => []);
  let t = 0, dir = 1;
  for (const p of sorted) {
    let guard = 0;
    while (teams[t].length >= sizes[t] && guard++ < sizes.length * 2) { t += dir; if (t < 0 || t >= teams.length) { dir = -dir; t += dir; } }
    teams[t].push(p.key);
    t += dir;
    if (t < 0 || t >= teams.length) { dir = -dir; t += dir; }
  }
  // 212.143: no name is stored — a team is named after its players until the organizer gives it a nickname
  if (mode === "field") {
    const out: ScrambleGroup[] = teams.map((a, i) => ({ id: `team-${i + 1}`, name: `Team ${i + 1}`, a, b: [] }));
    // 212.142 (item 9): pairs share foursomes — balanced, the strongest pair (lowest combined course handicap) with
    // the weakest, the next with the next; an odd pair plays as a twosome. Teams of 3–4 play alone (no tee set: the
    // tee-group rules give them a group each). Saved as each pair's tee group, which the organizer can still move.
    const chOf = new Map(players.map((p) => [p.key, p.ch ?? 99]));
    const pairs = out.filter((g) => g.a.length === 2).map((g) => ({ g, sum: g.a.reduce((t, k) => t + (chOf.get(k) ?? 99), 0) }))
      .sort((x, y) => x.sum - y.sum || x.g.id.localeCompare(y.g.id));
    if (size === 2 || pairs.length >= 2) {
      let lo = 0, hi = pairs.length - 1, tee = 1;
      while (lo <= hi) { pairs[lo].g.tee = tee; if (hi !== lo) pairs[hi].g.tee = tee; tee++; lo++; hi--; }
    }
    return out;
  }
  const out: ScrambleGroup[] = [];
  for (let i = 0; i < teams.length; i += 2) out.push({ id: `match-${i / 2 + 1}`, name: `Match ${i / 2 + 1}`, a: teams[i], b: teams[i + 1] ?? [] });
  return out;
}

export type TeamOf = { groupId: string; side: "a" | "b"; name: string; short: string; nick: boolean; members: string[]; hcp: number | null };
/** Every team as { group, side, members } — the leaderboard and the scorecard read teams this way. 212.143: `nameOf`
 *  (player key → display name) names each team after its players — `name` the full form, `short` "Sud +3"; without it
 *  (no players to hand) a team without a nickname reads "Team N". `nick`: the organizer gave the team its name. */
export function scrambleTeamsOf(groups: ScrambleGroup[] | null | undefined, sideNames?: [string, string] | null, nameOf?: (key: string) => string | null | undefined): TeamOf[] {
  const out: TeamOf[] = [];
  let n = 0;
  // 212.143 (cold review): a shared last name anywhere on the board gets initials, so two teams never read the same
  const everyone = (groups || []).flatMap((g) => [...(g.a || []), ...(g.b || [])]);
  for (const g of groups || []) for (const side of ["a", "b"] as const) {
    const members = (g[side] || []) as string[];
    if (!members.length) continue;
    n++;
    const h = g[side === "a" ? "a_hcp" : "b_hcp"];
    // 212.5: a Ryder Cup scramble's sides are the Cup's teams ("Reds", "Blues") — each group is one match
    const t = teamNameOf(g, side, n, sideNames, nameOf, everyone);
    out.push({ groupId: g.id, side, name: t.full, short: t.short, nick: t.nick, members, hcp: typeof h === "number" && Number.isFinite(h) ? h : null });
  }
  return out;
}

/** 212.142: a team v team match's two NICKNAMES — kept as a_name / b_name and in the match's own name ("The Hackers v
 *  The Duffers"), which every feed already carries (the live page reads them from it — no migration). */
export function versusNamed(g: ScrambleGroup, aName: string | null, bName: string | null): ScrambleGroup {
  // 212.143: only NICKNAMES are stored (a team without one is named after its players); "The Hackers v " keeps side b's blank
  return { ...g, a_name: aName, b_name: bName, name: aName || bName ? `${aName ?? ""} v ${bName ?? ""}` : (/^Match \d+$/.test(g.name) ? g.name : "Match 1") };
}
const fromVersusName = (name: string | null | undefined, side: "a" | "b") => {
  const parts = (name ?? "").split(" v ");
  return parts.length === 2 ? storedName(parts[side === "a" ? 0 : 1]) : null;
};

/** 212.143: one team's name — the Cup's side; else the organizer's nickname; else its players ("Sud/Rathore"), with
 *  "Patel R" where two in the match share a last name; else (no names to hand) "Team N". */
export function teamNameOf(g: Pick<ScrambleGroup, "name" | "a" | "b" | "a_name" | "b_name">, side: "a" | "b", n: number, sideNames?: [string, string] | null, nameOf?: (key: string) => string | null | undefined, scopeKeys?: string[]): { full: string; short: string; nick: boolean } {
  if (sideNames) { const s = sideNames[side === "a" ? 0 : 1]; return { full: s, short: s, nick: true }; }
  const own = side === "a" && !(g.b || []).length ? storedName(g.name) : (storedName(side === "a" ? g.a_name : g.b_name) ?? fromVersusName(g.name, side));
  if (own) return { full: own, short: own, nick: true };
  const members = (g[side] || []) as string[];
  if (nameOf && members.length) {
    const scope = (scopeKeys ?? [...(g.a || []), ...(g.b || [])]).map((k) => nameOf(k));
    const t = playersTeamName(members.map((k) => nameOf(k)), scope);
    return { ...t, nick: false };
  }
  return { full: `Team ${n}`, short: `Team ${n}`, nick: false };
}
export function scrambleTeamName(g: Pick<ScrambleGroup, "name" | "a" | "b" | "a_name" | "b_name">, side: "a" | "b", n: number, sideNames?: [string, string] | null, nameOf?: (key: string) => string | null | undefined): string {
  return teamNameOf(g, side, n, sideNames, nameOf).full;
}

/** Setup is complete: every player on exactly one team of 2–4 (or 1 in a "teammates outside the app" game, where
 *  every team needs its handicap entered unless the game is gross); team v team needs two teams in every match. */
export function scrambleSetupProblem(groups: ScrambleGroup[] | null | undefined, playerKeys: string[], mode: "field" | "match", opts: { size?: number | null; gross?: boolean; method?: "usga" | "gross" | "agreed" | null; exact?: number | null; sideNames?: [string, string]; noShows?: { key: string; name: string; along?: boolean }[] } = {}): string | null {
  const method = opts.method ?? (opts.gross ? "gross" : "usga");
  const solo = opts.size === 1;
  const gs = groups || [];
  if (!gs.length) return "Make the teams — Setup → Teams.";
  const placed = gs.flatMap((g) => [...g.a, ...g.b]);
  if (new Set(placed).size !== placed.length) return "A player is on two teams.";
  // 212.33 (owner, staging game 386503): a no-show keeps their team place (owner: "I would leave on the team") — so
  // say so, by name, until the organizer moves them or returns them to play. The team handicap still counts them.
  for (const ns of opts.noShows ?? []) {
    const t = scrambleTeamsOf(gs, opts.sideNames).find((x) => x.members.includes(ns.key));
    if (t) return ns.along ? `${ns.name} plays along but is on ${t.name} — take them off the team, or count them again.` : `${ns.name} is marked as a no-show but is on ${t.name} — take them off the team, or return them to play.`;
  }
  const missing = playerKeys.filter((k) => !placed.includes(k)).length;
  if (missing) return `${missing} player${missing === 1 ? " isn't" : "s aren't"} on a team yet.`;
  if (mode === "field" && gs.some((g) => !g.a.length && !g.b.length)) return "A team has no players — add players to it or remove it.";
  // 212.142 (cold review): one leaderboard keeps one team per group — a match-shaped line-up left over from team v team
  // would hide its second team
  if (mode === "field" && !solo && gs.some((g) => g.b.length)) return "These teams were made for team v team — balance them again for one leaderboard.";
  // 212.3 (checked before the general size rule, so a Cup reads it by match and side): a Ryder Cup scramble — every team in every match has exactly the session's number of players
  if (opts.exact) for (const g of gs) for (const side of ["a", "b"] as const) {
    if (g[side].length !== opts.exact) return `${g.name}: ${opts.sideNames?.[side === "a" ? 0 : 1] ?? (side === "a" ? "Team A" : "Team B")} have ${g[side].length} of ${opts.exact} players.`;
  }
  for (const t of scrambleTeamsOf(gs)) {
    if (t.members.length < (solo ? 1 : 2) || t.members.length > 4) return `${t.name} has ${t.members.length} player${t.members.length === 1 ? "" : "s"} — a scramble team has 2 to 4.`;
    if (solo && method === "usga" && t.hcp == null) return `Enter ${t.name}'s team handicap — its teammates play outside the app.`;
  }
  if (mode === "match" && gs.some((g) => !g.a.length || !g.b.length)) return "Every match needs two teams.";
  return null;
}

/**
 * 212.3: Ryder Cup scramble matches — each Cup side's players snake-drafted by course handicap into teams of EXACTLY
 * `size` (players beyond a whole team are left unplaced for the organizer to decide), paired into Match 1, 2, …
 * with Team A's team on side a and Team B's on side b.
 */
export function cupScrambleMatches(sideA: TeamPlayer[], sideB: TeamPlayer[], size: 2 | 3 | 4): ScrambleGroup[] {
  const teamsOf = (ps: TeamPlayer[]) => {
    const n = Math.floor(ps.length / size);
    const sorted = [...ps].sort((x, y) => (x.ch ?? 99) - (y.ch ?? 99) || x.key.localeCompare(y.key)).slice(0, n * size);
    const teams: string[][] = Array.from({ length: n }, () => []);
    sorted.forEach((p, i) => { const round = Math.floor(i / n), pos = i % n; teams[round % 2 === 0 ? pos : n - 1 - pos].push(p.key); });
    return teams;
  };
  const a = teamsOf(sideA), b = teamsOf(sideB);
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ id: `match-${i + 1}`, name: `Match ${i + 1}`, a: a[i] || [], b: b[i] || [] }));
}

/** 212.5: the Cup's two team names when a scramble game has them (a Ryder Cup session), else null. */
export function cupSideNames(game: { teams?: unknown }): [string, string] | null {
  const t = Array.isArray(game.teams) ? (game.teams as { key?: string; name?: string }[]) : [];
  return t.length === 2 ? [t[0]?.name || "Team A", t[1]?.name || "Team B"] : null;
}

/** 212.34 (owner, Oct 23) — which TEE GROUP each team plays in, for a one-leaderboard scramble. Saving teams used to
 * make every team its own group, so two teams of 2 playing as a foursome had two group cards and one scorer couldn't
 * keep both. Rules: a team never splits; a group holds at most 4 players (a captain counts as one); teams of 2 pair
 * up by default; captains (owner: "don't need to default to 2 teams per group but have that option") and teams of
 * 3–4 default to one team per group; the organizer's choice (foursomes[].tee) wins wherever it still fits. Team v
 * team keeps one group per match. Returns team id → group number 1..n, numbered in team order. */
export const SCRAMBLE_GROUP_MAX = 4;
export function scrambleTeeGroups(groups: ScrambleGroup[] | null | undefined, mode: "field" | "match", captains: boolean): Map<string, number> {
  const gs = (groups || []).filter((g) => (g.a?.length ?? 0) + (g.b?.length ?? 0) > 0);
  const out = new Map<string, number>();
  if (mode === "match") { gs.forEach((g, i) => out.set(g.id, i + 1)); return out; }
  const size = (g: ScrambleGroup) => (g.a?.length ?? 0) + (g.b?.length ?? 0);
  const load = new Map<string, number>(), label = new Map<string, string>();   // provisional group labels
  // 1. the organizer's choices, where they fit
  for (const g of gs) {
    if (typeof g.tee !== "number" || !Number.isInteger(g.tee) || g.tee < 1) continue;
    const k = `t${g.tee}`;
    if ((load.get(k) ?? 0) + size(g) > SCRAMBLE_GROUP_MAX) continue;
    load.set(k, (load.get(k) ?? 0) + size(g)); label.set(g.id, k);
  }
  // 2. everyone else: teams of 2 pair up (not captains); the rest play one team per group
  let n = 0, open: string | null = null;
  for (const g of gs) {
    if (label.has(g.id)) continue;
    if (!captains && size(g) === 2 && open && (load.get(open) ?? 0) + 2 <= SCRAMBLE_GROUP_MAX) {
      load.set(open, (load.get(open) ?? 0) + 2); label.set(g.id, open); open = null; continue;
    }
    const k = `d${++n}`; load.set(k, size(g)); label.set(g.id, k);
    if (!captains && size(g) === 2) open = k;   // a lone pair waits for the next pair, even past a bigger team
  }
  // 3. number the groups 1..n in the order their first team appears
  const num = new Map<string, number>();
  for (const g of gs) { const k = label.get(g.id)!; if (!num.has(k)) num.set(k, num.size + 1); out.set(g.id, num.get(k)!); }
  return out;
}

/** 212.142 (owner: "the groups still remain, it is typically a max of 4 people playing a hole at a time"): a Ryder Cup
 *  Lowdown's tee groups. A match of 2 v 2 shares one foursome; at 3 v 3 or 4 v 4 each team plays as its own group and
 *  the match is scored across the two cards. Returns "<match id>:a" / "<match id>:b" → group number 1..n, in match order. */
export function cupLowdownTeeGroups(matches: ScrambleGroup[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  let n = 0;
  for (const m of matches || []) {
    const a = m.a?.length ?? 0, b = m.b?.length ?? 0;
    if (!a && !b) continue;
    if (a + b <= SCRAMBLE_GROUP_MAX) { n++; if (a) out.set(`${m.id}:a`, n); if (b) out.set(`${m.id}:b`, n); continue; }
    if (a) out.set(`${m.id}:a`, ++n);
    if (b) out.set(`${m.id}:b`, ++n);
  }
  return out;
}

// ── 212.210 (owner, Dec 30: "creating tee groups is separate from creating teams - sometimes it lines up perfectly and
// sometimes it doesnt"): the tee group of each TEAM in a team v team scramble ──────────────────────────────────────────
/** "<match id>:a" / "<match id>:b" → group number 1..n. The organizer's picks (a_tee / b_tee) win where they fit; otherwise a
 *  match that fits in one group (4 players) shares it, and at 3 v 3 or 4 v 4 each team has its own. `size` = the session's team
 *  size, so a match still being filled is already given the groups it will need. */
export function matchTeeGroups(matches: ScrambleGroup[] | null | undefined, size = 0): Map<string, number> {
  const sides = (matches || []).flatMap((m) => (["a", "b"] as const).map((s) => ({ m, s, key: `${m.id}:${s}`, n: m[s]?.length ? Math.max(m[s].length, size) : 0, pin: s === "a" ? m.a_tee : m.b_tee }))).filter((x) => x.n > 0);
  const label = new Map<string, number>(), load = new Map<number, number>();
  const put = (x: (typeof sides)[number], g: number) => { label.set(x.key, g); load.set(g, (load.get(g) ?? 0) + x.n); };
  const room = (g: number, n: number) => (load.get(g) ?? 0) + n <= SCRAMBLE_GROUP_MAX;
  for (const x of sides) if (typeof x.pin === "number" && Number.isInteger(x.pin) && x.pin >= 1 && room(x.pin, x.n)) put(x, x.pin);
  for (const x of sides) {
    if (label.has(x.key)) continue;
    const mate = label.get(`${x.m.id}:${x.s === "a" ? "b" : "a"}`);
    put(x, mate != null && x.pin == null && room(mate, x.n) ? mate : Math.max(0, ...load.keys()) + 1);
  }
  const order = [...load.keys()].sort((p, q) => p - q);   // 1..n, in the order the organizer numbered them
  return new Map([...label].map(([k, g]) => [k, order.indexOf(g) + 1]));
}
/** Every team's current group: the players' saved one, else what matchTeeGroups gives it. */
export function currentMatchTees(matches: ScrambleGroup[], teeOf: (key: string) => number | null | undefined, size = 0): Map<string, number> {
  const plan = matchTeeGroups(matches, size), out = new Map<string, number>();
  for (const m of matches) for (const s of ["a", "b"] as const) {
    if (!m[s]?.length) continue;
    const saved = m[s].map(teeOf).filter((x): x is number => typeof x === "number");
    out.set(`${m.id}:${s}`, saved.length ? Math.min(...saved) : plan.get(`${m.id}:${s}`) ?? 1);
  }
  return out;
}
/** The matches with every team's group written down, so a later change to the players keeps the groups. */
export const pinMatchTees = (matches: ScrambleGroup[], tees: Map<string, number>): ScrambleGroup[] =>
  matches.map((m) => ({ ...m, a_tee: tees.get(`${m.id}:a`) ?? null, b_tee: tees.get(`${m.id}:b`) ?? null }));
/** Where one team can go: a group with room, a full group whose teams fit in the one it leaves (they swap), or a group of its own (the last). */
export function teeChoices(matches: ScrambleGroup[], tees: Map<string, number>, key: string, /** the groups of whoever plays along */ riders: number[] = []): { group: number; swap: string[]; fresh?: boolean }[] {
  const sizeOf = new Map<string, number>(matches.flatMap((m) => (["a", "b"] as const).map((s) => [`${m.id}:${s}`, m[s]?.length ?? 0] as const)));
  const n = sizeOf.get(key) ?? 0, from = tees.get(key), inG = (g: number) => [...tees].filter(([k, v]) => v === g && k !== key).map(([k]) => k);
  const load = (g: number) => inG(g).reduce((t, k) => t + (sizeOf.get(k) ?? 0), 0) + riders.filter((r) => r === g).length;
  const nums = [...new Set(tees.values())].sort((p, q) => p - q), out: { group: number; swap: string[]; fresh?: boolean }[] = [];
  for (const g of nums) {
    if (g === from || load(g) + n <= SCRAMBLE_GROUP_MAX) out.push({ group: g, swap: [] });
    else if (from != null && load(from) + load(g) <= SCRAMBLE_GROUP_MAX) out.push({ group: g, swap: inG(g) });
  }
  if (from != null && inG(from).length) out.push({ group: Math.max(...nums) + 1, swap: [], fresh: true });
  return out;
}
/** Move a team to a group teeChoices offered. Nobody's match changes. */
export function moveTeamToGroup(matches: ScrambleGroup[], tees: Map<string, number>, key: string, group: number, riders: number[] = []): ScrambleGroup[] {
  const c = teeChoices(matches, tees, key, riders).find((x) => x.group === group), from = tees.get(key);
  if (!c || from == null) return matches;
  const next = new Map(tees); next.set(key, group); for (const k of c.swap) next.set(k, from);
  return pinMatchTees(matches, next);
}
/** "Match 2" for a match, whatever it was saved as (before 212.210 Manage Game saved a Cup scramble's as "Group 2"). */
export const matchTitle = (m: Pick<ScrambleGroup, "name">, i: number) => (/^(Match|Group) \d+$/.test(m.name ?? "") || !m.name ? `Match ${i + 1}` : m.name);
