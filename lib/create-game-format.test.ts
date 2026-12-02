import {
  formatReviewLabel,
  reachableFormatKeys,
  selectGuidedFamily,
  selectGuidedMatchKind,
  selectGuidedStrokeFormat,
  selectGuidedTeamFormat,
  setGuidedTeamMode,
  setGuidedTeamVersus,
  replayFormatKey,
  skinsStyleFromState,
  type CreateFormatState,
  type GuidedFormatState,
} from "./create-game-format";

let n = 0;
function eq(actual: unknown, expected: unknown, label: string) {
  n++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const guided: GuidedFormatState = {
  gameType: "stableford", teamMode: false, skinsTeamStyle: "head_to_head",
  teamScoreMode: "best_ball", strokeBasis: "net",
  skinsMode: "carryover", fmtFamily: "stroke", matchKind: "ind",
};

// Characterization of the restored 177.56 inline handlers. These assertions lock
// the exact old observable transitions before the React buttons delegate to helpers.
eq(selectGuidedFamily(guided, "stroke"), { fmtFamily: "stroke" }, "stroke family from stableford");
eq(selectGuidedFamily({ ...guided, gameType: "match", fmtFamily: "match" }, "stroke"), { fmtFamily: "stroke", gameType: "stableford" }, "match to stroke family");
eq(selectGuidedFamily({ ...guided, gameType: "fourball", fmtFamily: "match", matchKind: "team" }, "stroke"), { fmtFamily: "stroke", gameType: "stableford" }, "fourball to stroke family");
eq(selectGuidedFamily({ ...guided, gameType: "skins", teamMode: true, skinsTeamStyle: "head_to_head" }, "stroke"), { fmtFamily: "stroke", teamMode: false, skinsTeamStyle: "head_to_head" }, "team 1:1 skins to stroke family");
eq(selectGuidedFamily({ ...guided, gameType: "stableford", matchKind: "ind" }, "match"), { fmtFamily: "match", gameType: "match" }, "stroke to individual match family");
eq(selectGuidedFamily({ ...guided, gameType: "stroke", matchKind: "team" }, "match"), { fmtFamily: "match", gameType: "fourball" }, "stroke to team match family");
eq(selectGuidedFamily({ ...guided, gameType: "skins", teamMode: true, skinsTeamStyle: "best_ball", fmtFamily: "match", matchKind: "team" }, "match"), { fmtFamily: "match" }, "best-ball skins stays match family");

eq(selectGuidedStrokeFormat("stableford"), { gameType: "stableford" }, "select stableford");
eq(selectGuidedStrokeFormat("stroke"), { gameType: "stroke" }, "select stroke");
eq(selectGuidedStrokeFormat("skins"), { gameType: "skins", teamMode: false, skinsTeamStyle: "head_to_head" }, "select stroke skins");

eq(selectGuidedMatchKind({ ...guided, gameType: "fourball", fmtFamily: "match", matchKind: "team" }, "ind"), { matchKind: "ind", gameType: "match", teamMode: false }, "team branch to individual (212.142: Singles, teams off)");
eq(selectGuidedMatchKind({ ...guided, gameType: "match", fmtFamily: "match", matchKind: "ind" }, "team"), { matchKind: "team", gameType: "fourball" }, "individual to team branch");
eq(selectGuidedMatchKind({ ...guided, gameType: "trifecta", fmtFamily: "match", matchKind: "team" }, "team"), { matchKind: "team" }, "team branch keeps trifecta");

eq(selectGuidedTeamFormat("fourball"), { gameType: "fourball", teamMode: true }, "select fourball");
eq(selectGuidedTeamFormat("trifecta"), { gameType: "trifecta" }, "select trifecta");
eq(selectGuidedTeamFormat("skins"), { gameType: "skins", teamMode: true, skinsTeamStyle: "best_ball" }, "select best-ball skins");
eq(selectGuidedTeamFormat("team_singles"), { gameType: "match", teamMode: true }, "212.142: Team Singles · Ryder Cup style");
eq(selectGuidedTeamFormat("scramble"), { gameType: "scramble", teamMode: true, teamVersus: false }, "212.142: a scramble starts on one leaderboard");
eq(setGuidedTeamVersus(true), { teamVersus: true }, "212.142: team v team");
eq(selectGuidedFamily({ ...guided, gameType: "scramble", fmtFamily: "match", matchKind: "team" }, "stroke"), { fmtFamily: "stroke", gameType: "stableford" }, "212.142: Stroke play from a scramble goes to Stableford");
eq(setGuidedTeamMode(true), { teamMode: true }, "enable team mode");
eq(setGuidedTeamMode(false), { teamMode: false }, "disable team mode");

// Round trips important to the working Production-style hierarchy.
const apply = (s: GuidedFormatState, p: Partial<GuidedFormatState>): GuidedFormatState => ({ ...s, ...p });
let rt = apply(guided, selectGuidedFamily(guided, "match"));
rt = apply(rt, selectGuidedMatchKind(rt, "team"));
rt = apply(rt, selectGuidedTeamFormat("trifecta"));
rt = apply(rt, selectGuidedFamily(rt, "stroke"));
eq({ gameType: rt.gameType, fmtFamily: rt.fmtFamily }, { gameType: "stableford", fmtFamily: "stroke" }, "match team trifecta round-trip to stroke");
rt = apply(rt, selectGuidedFamily(rt, "match"));
eq({ gameType: rt.gameType, matchKind: rt.matchKind, fmtFamily: rt.fmtFamily }, { gameType: "fourball", matchKind: "team", fmtFamily: "match" }, "round-trip restores team branch selection method");

const base: CreateFormatState = { gameType: "stableford", teamMode: false, skinsTeamStyle: "head_to_head", teamScoreMode: "best_ball", strokeBasis: "net", skinsMode: "carryover" };
eq(skinsStyleFromState({ teamMode: false, skinsTeamStyle: "best_ball" }), "individual", "individual ignores stale style");
eq(skinsStyleFromState({ teamMode: true, skinsTeamStyle: "head_to_head" }), "team_11", "team 1:1 style");
eq(skinsStyleFromState({ teamMode: true, skinsTeamStyle: "best_ball" }), "team_2v2", "team 2v2 style");
eq(formatReviewLabel(base), "Stableford", "stableford review");
eq(formatReviewLabel({ ...base, gameType: "stroke", strokeBasis: "gross" }), "Stroke Play · Gross", "stroke review");
eq(formatReviewLabel({ ...base, gameType: "match", teamMode: true }), "Team Singles · Ryder Cup style", "match review (212.142: Team Singles)");
eq(formatReviewLabel({ ...base, gameType: "fourball", teamMode: false, teamScoreMode: "aggregate" }), "Four-ball · Team vs Team · Shootout", "fourball review");
eq(formatReviewLabel({ ...base, gameType: "trifecta" }), "Trifecta · Best ball · 2 singles + team, 1 pt each", "trifecta review");
eq(formatReviewLabel({ ...base, gameType: "skins", teamMode: true, skinsTeamStyle: "best_ball", teamScoreMode: "aggregate", skinsMode: "split" }), "Skins · 2 v 2 Best-ball · Aggregate · Halved", "skins review");

const keys = reachableFormatKeys();
// 183.0: Trifecta has one rule, so the two per-hole shapes (trifecta:best_ball:per_hole, trifecta:aggregate:per_hole) are gone: 19 → 17.
// 211.1: scramble adds two shapes — one leaderboard and team v team: 17 → 19.
// 212.38: Alternate Shot has its own Create button but was missing from the list: 19 → 20.
// 212.136: the Colosseum (Match play → Individual), alone or side v side: 20 → 22.
// 212.141: the Lowdown — one leaderboard (Stroke play) and team v team (Match play → Team): 22 → 24.
eq(keys.length, 24, "current reachable format shape count");
eq(keys.includes("lowdown:stroke") && keys.includes("lowdown:match"), true, "both Lowdown shapes are reachable");
eq(formatReviewLabel({ ...base, gameType: "lowdown", lowdownTeamSize: 3, lowdownCount: 2, lowdownRotation: true, fmtFamily: "match" } as never), "Lowdown · Best 2 of 3 · Leaderboard · own ball, net · uneven teams rotate", "lowdown review (leaderboard)");
eq(formatReviewLabel({ ...base, gameType: "lowdown", lowdownTeamSize: 2, lowdownCount: 2, lowdownRotation: false, fmtFamily: "match", teamVersus: true } as never), "Lowdown · All 2 count · Team v team · own ball, net", "lowdown review (team v team, rotation off)");
eq(JSON.stringify(selectGuidedFamily({ ...base, gameType: "lowdown", fmtFamily: "stroke", matchKind: "ind" } as never, "match")), JSON.stringify({ fmtFamily: "match", matchKind: "team" }), "switching family keeps a Lowdown (under Match play → Team)");
eq(keys.includes("colosseum:team"), true, "the team Colosseum is reachable");
eq(formatReviewLabel({ ...base, gameType: "colosseum", teamMode: true }), "Colosseum · Side v side · everyone plays the other side · net vs net", "team colosseum review");
eq(keys.includes("colosseum"), true, "the Colosseum is reachable");
eq(formatReviewLabel({ ...base, gameType: "colosseum" }), "Colosseum · Everyone plays everyone · net vs net", "colosseum review");
eq(JSON.stringify(selectGuidedMatchKind({ ...base, gameType: "colosseum", fmtFamily: "match", matchKind: "ind" } as never, "ind")), JSON.stringify({ matchKind: "ind" }), "Individual keeps a chosen Colosseum");
eq(JSON.stringify(selectGuidedFamily({ ...base, gameType: "colosseum", fmtFamily: "match", matchKind: "ind" } as never, "stroke")), JSON.stringify({ fmtFamily: "stroke", gameType: "stableford" }), "Stroke play from a Colosseum goes to Stableford");
eq(keys.includes("alt_shot"), true, "alternate shot is reachable");
eq(keys.includes("scramble:field") && keys.includes("scramble:match"), true, "both scramble shapes are reachable");
eq(formatReviewLabel({ ...base, gameType: "scramble", scrambleTeamSize: 4, scrambleHandicap: "usga", scrambleMinDrives: null, fmtFamily: "stroke" } as never), "Scramble · Leaderboard · USGA handicaps", "scramble review (leaderboard)");
eq(formatReviewLabel({ ...base, gameType: "scramble", scrambleTeamSize: 2, scrambleHandicap: "gross", scrambleMinDrives: 3, fmtFamily: "match", teamVersus: true } as never), "Scramble · Team v team · Gross · each drive ×3", "scramble review (team v team, gross, drives)");
eq(formatReviewLabel({ ...base, gameType: "scramble", scrambleTeamSize: 1, scrambleHandicap: "usga", scrambleMinDrives: null, fmtFamily: "stroke" } as never), "Scramble · Captains only · Leaderboard · Agreed handicaps", "scramble review (captains only — always agreed handicaps)");
eq(JSON.stringify(selectGuidedFamily({ ...base, gameType: "scramble", fmtFamily: "stroke", matchKind: "ind" } as never, "match")), JSON.stringify({ fmtFamily: "match", matchKind: "team" }), "switching family keeps a scramble (under Match play → Team)");
// 212.142: the replayed clicks — Scramble / Lowdown are Match play → Team; "match" adds the Team v team tap
eq([replayFormatKey("scramble:field").fmtFamily, replayFormatKey("scramble:field").teamVersus, replayFormatKey("scramble:match").teamVersus, replayFormatKey("lowdown:stroke").gameType], ["match", false, true, "lowdown"], "scramble / lowdown replay under Match play → Team");
eq([replayFormatKey("match:team").gameType, replayFormatKey("match:team").teamMode, replayFormatKey("match:team").matchKind, replayFormatKey("match:individual").teamMode], ["match", true, "team", false], "Team Singles replays through the Team list");
eq(new Set(keys).size, keys.length, "historical keys unique");
for (const required of ["stableford", "stroke:net", "stroke:gross", "match:individual", "match:team", "fourball:team:aggregate", "trifecta:aggregate", "skins:individual:split", "skins:team_11:carryover", "skins:team_2v2:aggregate:split"]) eq(keys.includes(required), true, `reachable ${required}`);

console.log(`create-game-format: ${n}/${n} assertions passed`);
