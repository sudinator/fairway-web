/**
 * 212.41 — ONE-STEP GAME CREATION, PHASE 3 (scramble first): the rules of the new Create flow. A format moved to
 * one-step gets Format BEFORE Players, a Teams step inside Create, and nothing is saved until "Create game"
 * (create_game_complete, 0219). Formats not yet moved keep today's flow unchanged.
 */
import type { GameTypeOpt } from "./game-create";
import { scrambleTeamSizes } from "./scramble-teams";
import { teamSizesFitGroups, groupShapesOk, allowsOneShortGroup, fieldFitsTeamGroups, teamGroupFieldSizes } from "./grouping";
import type { CreateGameSection } from "@/components/game/setup/create-game-workspace";

/** Formats whose Create flow is one step. Moved family by family, each after the owner approves it on staging. */
export const ONE_STEP_FORMATS: ReadonlySet<GameTypeOpt> = new Set<GameTypeOpt>(["scramble", "fourball", "trifecta", "alt_shot", "match", "skins", "stableford", "stroke", "colosseum", "lowdown"]);   // 212.141: + the Lowdown (teams step, like a scramble); 212.43: + the four-ball family; 212.58: + match play and skins; 212.59: + Stableford and stroke play; 212.136: + Colosseum (groups only, like Stableford)
/** 212.58: match play (individual or team) and skins (individual or team 1:1) — matchups built inside Create.
 *  212.59: Stableford and stroke play take the same step with groups only. */
export const isMatchOneStep = (t: GameTypeOpt) => t === "match" || t === "skins" || t === "stableford" || t === "stroke" || t === "colosseum";
/** The step's label: "Teams" when there are teams to pick, "Matchups" for individual match play, "Groups" when that's all there is. */
export const teamsStepLabel = (t: GameTypeOpt, teamMode: boolean): string =>
  !isMatchOneStep(t) || teamMode ? "Teams" : t === "match" ? "Matchups" : "Groups";
/** The team formats whose groups ARE the matches (two a side) — four-ball, trifecta, alternate shot. */
export const isTeamGroupOneStep = (t: GameTypeOpt) => t === "fourball" || t === "trifecta" || t === "alt_shot";   // + best-ball team skins, decided by the Create screen (212.65)
export const isOneStep = (t: GameTypeOpt) => ONE_STEP_FORMATS.has(t);

/** The Create steps, in order: Game → Format → Players → Review; one-step formats add Teams before Review. */
export function createSectionsFor(t: GameTypeOpt): CreateGameSection[] {
  // Format comes before Players for EVERY format (owner, Oct 24: decision 1) — so the steps never reorder mid-way.
  return isOneStep(t) ? ["game", "format", "players", "teams", "review"] : ["game", "format", "players", "review"];
}
// Owner, Oct 25: the first step is really the course ("Course"), and the format step is the game itself ("Game").
export const SECTION_LABEL: Record<CreateGameSection, string> = { game: "Course", format: "Game", players: "Players", teams: "Teams", review: "Review" };

const word = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** "1 player makes", "8 players make" */
const players = (n: number) => `${word(n, "player")} ${n === 1 ? "makes" : "make"}`;
/** "a", "a or b", "a, b or c" */
const orList = (xs: string[]) => (xs.length < 3 ? xs.join(" or ") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
/** "4 teams of 2", "3 teams — 2 of 2 and 1 of 3" */
function describeSizes(sizes: number[]): string {
  const counts = new Map<number, number>(); sizes.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1));
  const parts = [...counts.entries()].sort((a, b) => a[0] - b[0]);
  return parts.length === 1 ? `${word(sizes.length, "team")} of ${parts[0][0]}` : `${word(sizes.length, "team")} (${parts.map(([sz, c]) => `${c} of ${sz}`).join(" and ")})`;
}
/** The live hint on the Players step: what this many players can make in the chosen format. Scramble team sizes are
 * chosen on the Teams step ("Every player"), or each player is a captain ("Captains only"). */
export function playerCountHint(t: GameTypeOpt, o: { players: number; captains?: boolean; scrambleMode?: "field" | "match"; teamMode?: boolean }): { text: string; ok: boolean } | null {
  const n = o.players;
  if (isMatchOneStep(t)) {   // 212.58
    if (n < 2) return { text: "Add at least 2 players.", ok: false };
    if (o.teamMode) return n % 2 === 0 ? { text: `${players(n)} two teams of ${n / 2}, with ${n / 2} matches.`, ok: true } : { text: `${n} players can't split into two equal teams — add or remove one.`, ok: false };
    if (t === "skins") return { text: `${players(n)} an individual skins game.`, ok: true };
    if (t === "stableford" || t === "stroke") return { text: `${n} ${n === 1 ? "player" : "players"} — everyone keeps their own card; groups are optional (${word(groupsNeeded(n), "group")} of 3 or 4 if you want one scorer per group).`, ok: true };
    // 212.136: a Colosseum is n(n−1)/2 matches off the same cards; three is the smallest field that is more than a single
    if (t === "colosseum") return n < 3
      ? { text: "A Colosseum needs at least 3 players — with 2 it's just a singles match.", ok: false }
      : { text: `${players(n)} ${word((n * (n - 1)) / 2, "match", "matches")} — everyone plays everyone off their own card; groups are optional (${word(groupsNeeded(n), "group")} of 3 or 4 if you want one scorer per group).`, ok: true };
    return n % 2 === 0 ? { text: `${players(n)} ${word(n / 2, "match", "matches")}.`, ok: true } : { text: `${players(n)} ${word((n - 1) / 2, "match", "matches")} — one player has a bye.`, ok: true };
  }
  if (isTeamGroupOneStep(t)) {
    // 212.47 (owner, Oct 26: keep it strict): say up front whether this many players works for the format
    const label = t === "alt_shot" ? "Alternate shot" : t === "trifecta" ? "Trifecta" : "Four-ball";
    const sizes = teamGroupFieldSizes(t);
    const list = `${sizes.slice(0, -1).join(", ")} or ${sizes[sizes.length - 1]}`;
    if (!fieldFitsTeamGroups(t, n)) {
      // the nearest sizes that work, either side
      const up = sizes.find((x) => x > n), down = [...sizes].reverse().find((x) => x < n);
      const fix = [up ? `add ${up - n === 1 ? "1 player" : `${up - n} players`} (for ${up})` : null, down ? `remove ${n - down === 1 ? "1" : n - down} (for ${down})` : null].filter(Boolean).join(" or ");
      return { text: `${label} works with ${list} players${t === "alt_shot" ? " (two pairs a group)" : ""} — you have ${n}: ${fix}.`, ok: false };
    }
    const a = Math.ceil(n / 2), b = Math.floor(n / 2), groups = Math.ceil(a / 2);
    return a === b
      ? { text: `${n} players: two teams of ${a}, ${groups} group${groups === 1 ? "" : "s"} of 2 v 2.`, ok: true }
      : { text: `${n} players: teams of ${a} and ${b} — ${groups} groups, one of them 2 v 1${t === "trifecta" ? " (the lone player plays a single against each opponent)" : " (the lone player's ball against the pair's best ball)"}.`, ok: true };
  }
  // 212.141: the Lowdown — teams of 2 to 4 across the field; mixed sizes are fine (uneven teams rotate their sit-outs)
  if (t === "lowdown") {
    if (n < 4) return { text: `${word(n, "player")} ${n === 1 ? "isn't" : "aren't"} enough — a Lowdown needs at least two teams of 2.`, ok: false };
    const even = ([2, 3, 4] as const).filter((sz) => n % sz === 0 && n / sz >= 2);
    if (even.length) return { text: `${word(n, "player")} can play as ${orList(even.map((sz) => `${word(n / sz, "team")} of ${sz}`))}. You'll pick on the Teams step.`, ok: true };
    const mixed = scrambleTeamSizes(n, 3);
    return { text: `${word(n, "player")} means mixed team sizes — for example ${describeSizes(mixed ?? [])}; on each hole the bigger teams sit one player out in turn, so every team counts from the same number of scores.`, ok: true };
  }
  if (t !== "scramble") return null;
  if (n < 2) return { text: "Add players — a scramble needs at least two.", ok: false };
  if (o.captains) return { text: `${word(n, "captain")} — each one keeps score for a whole team. Their teammates don't need the app.`, ok: true };
  const sizes = [2, 3, 4] as const;
  if (o.scrambleMode === "match") {
    const fits = sizes.filter((sz) => n % (2 * sz) === 0);
    if (!fits.length) return { text: `${word(n, "player")} can't split into equal sides for team v team — add or remove players (sides of 2, 3 or 4, in pairs of teams).`, ok: false };
    return { text: `${word(n, "player")} can play ${orList(fits.map((sz) => `${word(n / (2 * sz), "match", "matches")} of ${sz} v ${sz}`))}. You'll pick on the Teams step.`, ok: true };
  }
  if (n < 4) return { text: `${word(n, "player")} make just one team — add players so two or more teams can play for the leaderboard.`, ok: false };
  const even = sizes.filter((sz) => n % sz === 0 && n / sz >= 2);
  if (even.length) return { text: `${word(n, "player")} can play as ${orList(even.map((sz) => `${word(n / sz, "team")} of ${sz}`))}. You'll pick on the Teams step.`, ok: true };
  const mixed = scrambleTeamSizes(n, 2);
  if (mixed) return { text: `${word(n, "player")} means mixed team sizes — for example ${describeSizes(mixed)}. You'll pick on the Teams step.`, ok: true };
  return { text: `${word(n, "player")} is too few for teams — a scramble team needs at least 2.`, ok: false };
}

/** The Teams step's starting suggestion: the biggest even team size (4, then 3, then 2), else mixed teams of about 2. */
export function defaultScrambleSize(n: number): 2 | 3 | 4 {
  return ([4, 3, 2] as const).find((sz) => n % sz === 0 && n / sz >= 2) ?? 2;
}

/** A saved draft: created with "Save draft", not yet sent to its players (games.players_notified_at is null). */
export const isDraftGame = (g: { players_notified_at?: string | null }) => g.players_notified_at === null;
/** Owner, Oct 25: a draft is visible only to its organizer and club admins until it is sent to the players. */
export function visibleGames<T extends { players_notified_at?: string | null; created_by?: string | null }>(games: T[], me: string | null, clubAdmin: boolean): T[] {
  return games.filter((g) => !isDraftGame(g) || clubAdmin || (!!me && g.created_by === me));
}

/** 212.43: what a four-ball-family line-up still needs before "Create game" (null = ready). Mirrors Manage Game's
 * readiness: everyone on a team and in a group, every group exactly two a side, and in alternate shot who drives first. */
export function teamGroupLineupProblem(gameType: GameTypeOpt,
  allPlayers: { id: string; display_name: string; team: string | null; tee_group: number | null; plays_along?: boolean | null }[],
  foursomes: { id: string; name?: string; a?: string[] | null; b?: string[] | null; a_first?: string | null; b_first?: string | null }[]): string | null {
  const players = allPlayers.filter((p) => !p.plays_along);   // 212.186: plays along = not in any unit
  if (!players.length) return "Add players first.";
  // 212.189: once groups exist a rider needs one too — in this family the cards ARE the groups, so no group = no card
  const rider = allPlayers.find((p) => p.plays_along && p.tee_group == null);
  if (rider && players.some((p) => p.tee_group != null)) return `${rider.display_name} plays along but isn't in a group yet — pick the group they ride with (or one of their own).`;
  // the root cause first: no grouping can fix an odd alternate-shot field
  if (gameType === "alt_shot" && players.length % 2 === 1) return "Alternate shot needs an even number of players — each side shares one ball between two.";
  const noTeam = players.filter((p) => !p.team);
  if (noTeam.length) return `${noTeam.length === 1 ? `${noTeam[0].display_name} isn't` : `${noTeam.length} players aren't`} on a team yet.`;
  const noGroup = players.filter((p) => p.tee_group == null);
  if (noGroup.length) return `${noGroup.length === 1 ? `${noGroup[0].display_name} isn't` : `${noGroup.length} players aren't`} in a group yet.`;
  // 212.45: two a side — or, in four-ball and trifecta with an odd number, exactly ONE 2 v 1 group (owner, Oct 26)
  const shapes = foursomes.map((f) => [(f.a ?? []).length, (f.b ?? []).length] as [number, number]);
  if (!foursomes.length || !groupShapesOk(gameType, shapes)) {
    const bad = foursomes.find((f) => !(((f.a ?? []).length === 2) && ((f.b ?? []).length === 2)));
    return `Each group needs two players from each team${allowsOneShortGroup(gameType) ? " (with an odd number, one group plays 2 v 1)" : ""}${bad ? ` — ${bad.name ?? "a group"} has ${(bad.a ?? []).length} v ${(bad.b ?? []).length}` : ""}.`;
  }
  if (gameType === "alt_shot" && foursomes.some((f) => !f.a_first || !f.b_first)) return "Choose who drives first for each side in every group.";
  return null;
}


/**
 * 212.58 — Review's rule for match play and skins. Team variants: everyone on a team, both teams the same size, and a
 * complete set of 1 v 1 matchups across the teams. Individual match play: everyone paired (with an odd number, one player
 * has a bye). Individual skins: nothing to pair. Groups are optional, as in Manage Game.
 */
export function matchLineupProblem(t: GameTypeOpt, o: Parameters<typeof matchupsProblem>[1]): string | null {
  // 212.63 (owner, Oct 27: "There shouldn't be a difference once the game has been created"): groups are OPTIONAL here, as in
  // v1.0 — Stableford, stroke play, skins and match play went straight to the scorecard with everyone keeping their own card;
  // groups were for organizers who wanted one person keeping a foursome's card (Manage Game → Groups). If groups ARE used,
  // they must be complete and sized 2–4 (groupsProblem), and a matchup can't be split (matchupsProblem).
  const ps = o.players.filter((p) => !p.no_show && !p.plays_along);
  return matchupsProblem(t, o) ?? (ps.some((p) => p.tee_group != null) ? groupsProblem(ps) : null);
}
/** The matchups part alone (Review's Matchups line): teams, pairings, and no matchup split across groups. */
export function matchupsProblem(t: GameTypeOpt, o: { teamMode: boolean; players: { id: string; team?: string | null; no_show?: boolean | null; plays_along?: boolean | null; tee_group?: number | null }[]; pairings: { a: string; b: string }[]; teams: { key: string; name: string }[] | null; keyOf: (p: { id: string }) => string }): string | null {
  const ps = o.players.filter((p) => !p.no_show && !p.plays_along);   // 212.186: plays along = not in the contest
  const pairs = o.pairings.filter((x) => x.a && x.b && x.a !== x.b);
  if (ps.length < 2) return "Add at least 2 players.";
  // 212.60 (owner, Oct 27): groups are optional, but a matchup's two players must be in the SAME group (or both ungrouped)
  const groupOf = new Map(ps.map((p) => [o.keyOf(p), p.tee_group ?? null]));
  const split = pairs.find((x) => groupOf.has(x.a) && groupOf.has(x.b) && (groupOf.get(x.a) ?? null) !== (groupOf.get(x.b) ?? null));
  if (split) {
    const name = (k: string) => (ps.find((p) => o.keyOf(p) === k) as { display_name?: string } | undefined)?.display_name ?? "a player";
    return `${name(split.a)} and ${name(split.b)} play each other, so they belong in the same group.`;
  }
  if (o.teamMode) {
    const teams = o.teams ?? [];
    if (teams.length !== 2) return "Name the two teams.";
    const un = ps.filter((p) => !p.team).length;
    if (un) return `Put ${un === 1 ? "1 player" : `${un} players`} on a team.`;
    const [na, nb] = teams.map((x) => ps.filter((p) => p.team === x.key).length);
    // 212.136: a team Colosseum has no matchups to set — everyone on one side plays everyone on the other, any sizes
    if (t === "colosseum") return na && nb ? null : "Both sides need players.";
    const keyTeam = new Map(ps.map((p) => [o.keyOf(p), p.team]));
    if (pairs.some((x) => keyTeam.get(x.a) === keyTeam.get(x.b))) return "Each matchup pairs one player from each team.";
    // 212.191 (owner, Dec 27): uneven sides in singles — one player of the smaller side may play two matches (the
    // captains' choice), so the bigger side is fully matched; otherwise the odd player plays along (not in ps here)
    const times = new Map<string, number>(); pairs.flatMap((x) => [x.a, x.b]).forEach((k) => times.set(k, (times.get(k) ?? 0) + 1));
    const doubled = [...times.entries()].filter(([, n]) => n > 1);
    if (doubled.length > 1 || doubled.some(([, n]) => n > 2)) return "Only one player may play two matches.";
    const big = Math.max(na, nb), smallKey = na < nb ? teams[0].key : na > nb ? teams[1].key : null;
    if (doubled.length && (!smallKey || keyTeam.get(doubled[0][0]) !== smallKey)) return "Only a player on the smaller side may play two matches.";
    if (na !== nb && !doubled.length) return `The teams are ${teams[0].name} ${na} v ${teams[1].name} ${nb} — give one ${na < nb ? teams[0].name : teams[1].name} player a second match, or mark the odd player as playing along.`;
    if (pairs.length < big) return `Set all ${big} matchups — ${pairs.length} so far.`;
    return null;
  }
  if (t === "match") {
    const paired = new Set(pairs.flatMap((x) => [x.a, x.b]));
    const left = ps.filter((p) => !paired.has(o.keyOf(p))).length;
    if (left > (ps.length % 2 === 1 ? 1 : 0)) return `Pair everyone up — ${left} ${left === 1 ? "player" : "players"} still without a match.`;
  }
  return null;
}

/**
 * 212.61 (owner, Oct 27: "if there are 10 players playing stableford don't they need to be grouped into foursomes?") —
 * groups are REQUIRED once there are more than four players: everyone in a group, groups of 2 to 4. Four or fewer play
 * as one group and need nothing set. (A matchup's two players sharing a group is checked by matchLineupProblem.)
 */
export function groupsProblem(ps: { tee_group?: number | null; plays_along?: boolean | null }[]): string | null {
  // 212.186: a player who plays along rides with any group, or none (their own card) — they count for the 4 cap, not the 2 floor
  const field = ps.filter((p) => !p.plays_along);
  const grouped = field.filter((p) => p.tee_group != null);
  if (!grouped.length) return null;   // 212.63: no groups at all is fine — everyone keeps their own card, as in v1.0
  const left = field.length - grouped.length;
  if (left) return `Put everyone in a group — ${left} ${left === 1 ? "player" : "players"} still without one.`;
  const rider = ps.find((p) => p.plays_along && p.tee_group == null);   // 212.189: a rider rides with a group, or has one of their own
  if (rider) return `A player playing along isn't in a group yet — pick the group they ride with (or one of their own).`;
  const sizes = new Map<number, number>(); grouped.forEach((p) => sizes.set(p.tee_group!, (sizes.get(p.tee_group!) ?? 0) + 1));
  const all = new Map<number, number>(); ps.filter((p) => p.tee_group != null).forEach((p) => all.set(p.tee_group!, (all.get(p.tee_group!) ?? 0) + 1));
  const big = [...all.entries()].find(([, n]) => n > 4); if (big) return `Group ${big[0]} has ${big[1]} players — groups are 2 to 4.`;
  const lone = [...sizes.entries()].find(([, n]) => n < 2); if (lone) return `Group ${lone[0]} has only 1 player — groups are 2 to 4.`;
  return null;
}
/** How many groups a field of n needs, in threes and fours: 5 → 2, 10 → 3, 16 → 4. */
export const groupsNeeded = (n: number) => (n <= 4 ? 1 : Math.ceil(n / 4));
/** 212.61: groups for match play — the matches, two to a group (an odd count leaves one twosome). */
export function groupsFromMatches(pairings: { a: string; b: string }[]): Map<string, number> {
  const by = new Map<string, number>();
  // 212.191: a player in two matches (singles, uneven sides) keeps both in one group — a threesome; the rest two to a group
  const live = pairings.filter((x) => x.a && x.b);
  const shared = live.filter((x) => live.some((y) => y !== x && (y.a === x.a || y.b === x.b || y.a === x.b || y.b === x.a)));
  let g = 0;
  if (shared.length) { g = 1; shared.forEach((x) => { by.set(x.a, g); by.set(x.b, g); }); }
  live.filter((x) => !shared.includes(x)).forEach((x, i) => { const gg = g + Math.floor(i / 2) + 1; by.set(x.a, gg); by.set(x.b, gg); });
  return by;
}


/**
 * 212.68 — a Ryder Cup session's Players hint (owner, Oct 28: sit-outs are unticked on the Players step for every format;
 * a scramble session keeps the session's team size). `sides` is each ticked player's side (A / B / null).
 */
export function cupSessionHint(format: "fourball" | "alt_shot" | "match" | "trifecta" | "scramble" | "colosseum" | "lowdown", scrambleTeamSize: number | undefined, sides: (string | null)[], nameA: string, nameB: string): { text: string; ok: boolean } {
  const a = sides.filter((x) => x === "A").length, b = sides.filter((x) => x === "B").length;
  const who = `${nameA} ${a} · ${nameB} ${b}`;
  if (!a || !b) return { text: `${who} — both sides need players.`, ok: false };
  // 212.195 (owner, Dec 27): uneven sides are allowed, so the hint says how they play — it used to ask for even teams.
  // `sides` leaves out anyone already playing along.
  if (format === "match") return a === b ? { text: `${who} — ${a} singles ${a === 1 ? "match" : "matches"}.`, ok: true }
    : { text: `${who} — uneven sides: one ${a < b ? nameA : nameB} player can play two matches, or mark the odd player as playing along on the Teams step.`, ok: Math.abs(a - b) === 1 };
  // 212.136: a Cup Colosseum — everyone on one side plays everyone on the other; the sides need not be equal
  if (format === "colosseum") return { text: `${who} — ${a * b} ${a * b === 1 ? "match" : "matches"} (everyone on each side plays everyone on the other).${a === b ? "" : " Uneven sides are fine."}`, ok: true };
  if ((format === "fourball" || format === "trifecta") && a !== b && teamSizesFitGroups(format, a, b)) return { text: `${who} — ${Math.ceil(Math.max(a, b) / 2)} ${Math.max(a, b) <= 2 ? "group" : "groups"}, one of them 2 v 1.`, ok: true };
  const teamed = format === "scramble" || format === "lowdown";   // 212.141: a Lowdown session's teams are the session's size, as a scramble's
  const unit = teamed ? (scrambleTeamSize ?? 2) : 2;
  const label = teamed ? `teams of ${unit}` : "pairs";
  if (a === b && a > 0 && a % unit === 0) return { text: `${who} — ${a / unit} ${a / unit === 1 ? "match" : "matches"} of ${label}.`, ok: true };
  const fix = (n: number) => n % unit === 0 ? "" : `untick ${n % unit} (${n - (n % unit)} play)`;
  return { text: `${who} — a ${format === "scramble" ? `scramble of ${label}` : format === "lowdown" ? `Lowdown of ${label}` : "2 v 2 session"} needs the same number a side in ${label}: ${[a % unit ? `${nameA}: ${fix(a)}` : "", b % unit ? `${nameB}: ${fix(b)}` : ""].filter(Boolean).join("; ") || "untick the player sitting out on each side"} — or mark them as playing along on the Teams step.`, ok: false };
}

/** 212.68 — Review's planned-match line: the session planned N matches; the line-up makes M (a trifecta foursome = 3). */
export function plannedMatchesLine(planned: number | undefined, made: number, along?: string[], grow?: "open" | "locked"): { ok: boolean; warn?: boolean; value: string } {
  if (!planned) return { ok: true, value: `${made} ${made === 1 ? "match" : "matches"}` };
  if (made === planned) return { ok: true, value: `${made} of ${planned} planned ✓` };
  // 212.186 (owner, Dec 27): FEWER matches than planned is a notice, not a block — someone plays along or a side is short,
  // and creating the game sets the session to what was made (logged). MORE than planned still blocks: wrong format or roster.
  if (made > 0 && made < planned) return { ok: true, warn: true, value: `${made} ${made === 1 ? "match" : "matches"} — the session planned ${planned}; creating the game sets it to ${made}${along?.length ? ` (${along.join(", ")} ${along.length === 1 ? "plays" : "play"} along)` : ""}` };
  // 212.195: a Colosseum's matches ARE its field (A × B), so a bigger field than planned isn't a mistake (`grow`): the session
  // follows it while the Cup schedule is open; a locked schedule can't gain points (0262), so say how to go on
  if (made > planned && grow === "open") return { ok: true, warn: true, value: `${made} matches — the session planned ${planned}; creating the game sets it to ${made}, so the Cup has more points to play for` };
  if (made > planned && grow === "locked") return { ok: false, value: `${made} matches — the session planned ${planned} and the Cup schedule is locked. Reopen the schedule to add matches, or mark a player as playing along` };
  return { ok: false, value: `${made} ${made === 1 ? "match" : "matches"} — the session planned ${planned}` };
}
