function eq(a: unknown, b: unknown, m: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
import { scrambleTeamSizes, balanceScrambleTeams, scrambleTeamsOf, scrambleSetupProblem, scrambleTeamName, versusNamed, playersTeamName, lastNameOf, storedName } from "./scramble-teams";
function ok(c: boolean, m: string) { if (!c) throw new Error(m); }
// sizes: as even as possible, always 2–4
eq(scrambleTeamSizes(16, 4), [4, 4, 4, 4], "16 in fours");
eq(scrambleTeamSizes(10, 4), [4, 3, 3], "10 in fours → 4, 3, 3 (not 4, 4, 2)");
eq(scrambleTeamSizes(9, 4), [3, 3, 3], "9 in fours → 3, 3, 3");
eq(scrambleTeamSizes(5, 4), [3, 2], "5 in fours → 3, 2");
eq(scrambleTeamSizes(7, 2), [3, 2, 2], "7 in twos → 3, 2, 2 (no one alone)");
eq(scrambleTeamSizes(1, 2), null, "1 player: no team");
// balanced: snake by course handicap — team 1 gets the best and the worst
const P = Array.from({ length: 16 }, (_, i) => ({ key: `p${String(i + 1).padStart(2, "0")}`, ch: i + 1 }));   // p01 lowest … p16 highest
const field = balanceScrambleTeams(P, 4, "field")!;
eq(field.map((g) => g.a), [["p01", "p08", "p09", "p16"], ["p02", "p07", "p10", "p15"], ["p03", "p06", "p11", "p14"], ["p04", "p05", "p12", "p13"]], "snake draft: each team a fair mix");
eq(field.map((g) => [g.id, g.b.length]), [["team-1", 0], ["team-2", 0], ["team-3", 0], ["team-4", 0]], "one team per group on a leaderboard");
// 212.143 (owner, Dec 2): teams are named after their players — nothing stored but the positional default
eq(field.map((g) => g.name), ["Team 1", "Team 2", "Team 3", "Team 4"], "no name stored (a team is named after its players)");
eq(playersTeamName(["Amit Sud", "Ravi Srinivasan", "Kunal Sarin", "Vik Rathore"]), { full: "Sud/Srinivasan/Sarin/Rathore", short: "Sud +3" }, "full and short forms");
eq(playersTeamName(["Raj Patel", "Nihar Patel"]).full, "Patel R/Patel N", "two Patels on a team: a first initial");
eq(playersTeamName(["Raj Patel", "Amit Sud"], ["Raj Patel", "Amit Sud", "Nihar Patel", "Bo Li"]).full, "Patel R/Sud", "a Patel on each side of a match: initials too");
eq([lastNameOf("DeShawn Brooks Jr."), lastNameOf("Guest"), lastNameOf("Ana María de la Cruz")], ["Brooks", "Guest", "Cruz"], "last names: suffixes dropped, a one-word guest keeps the word");
eq(playersTeamName(["Amit Sud"]), { full: "Sud", short: "Sud" }, "one player: just the name");
eq([storedName("Team 3"), storedName("Match 1"), storedName("Team Hogan"), storedName("The Hackers")], [null, null, null, "The Hackers"], "defaults (and 212.142's legend names) aren't nicknames");
const names: Record<string, string> = { p01: "Amit Sud", p08: "Ravi Srinivasan", p09: "Kunal Sarin", p16: "Vik Rathore" };
eq(scrambleTeamsOf([field[0]], null, (k) => names[k]).map((t) => [t.name, t.short, t.nick]), [["Sud/Srinivasan/Sarin/Rathore", "Sud +3", false]], "scrambleTeamsOf names a team after its players");
eq(scrambleTeamsOf([{ ...field[0], name: "The Hackers" }], null, (k) => names[k]).map((t) => [t.name, t.nick]), [["The Hackers", true]], "a nickname wins");
const m = balanceScrambleTeams(P, 4, "match")!;
eq(m.map((g) => [g.id, g.name, g.a.length, g.b.length]), [["match-1", "Match 1", 4, 4], ["match-2", "Match 2", 4, 4]], "team v team: teams paired into matches");
eq(balanceScrambleTeams(P.slice(0, 10), 4, "field")!.map((g) => g.a.length), [4, 3, 3], "10 players: 4, 3, 3");
eq(scrambleTeamsOf(m).map((t) => [t.name, t.groupId, t.side]), [["Team 1", "match-1", "a"], ["Team 2", "match-1", "b"], ["Team 3", "match-2", "a"], ["Team 4", "match-2", "b"]], "teams read in order (no players to hand: Team N)");
eq(scrambleTeamsOf([{ id: "m", name: "Match 1", a: ["x"], b: ["y"] }]).map((t) => t.name), ["Team 1", "Team 2"], "a game saved before names: Team 1, Team 2");
// setup completeness
const keys = P.map((p) => p.key);
eq(scrambleSetupProblem(field, keys, "field"), null, "balanced teams: complete");
eq(scrambleSetupProblem([], keys, "field"), "Make the teams — Setup → Teams.", "no teams yet");
eq(scrambleSetupProblem(field.slice(0, 3), keys, "field"), "4 players aren't on a team yet.", "players left out");
eq(scrambleSetupProblem([{ id: "x", name: "T", a: ["p01"], b: [] }, ...field.slice(1)], keys.filter((k) => !field[0].a.slice(1).includes(k)), "field"), "T has 1 player — a scramble team has 2 to 4.", "a one-player team (by its own name)");
eq(scrambleSetupProblem([{ ...field[0], b: [] }, ...field.slice(1)], keys, "match"), "Every match needs two teams.", "team v team without an opponent");
eq(scrambleSetupProblem([{ id: "x", name: "T", a: ["p01", "p02"], b: [] }, { id: "y", name: "U", a: ["p02", "p03"], b: [] }], ["p01", "p02", "p03"], "field"), "A player is on two teams.", "a player on two teams");
// 211.8 — one app player per team (teammates outside the app), and entered team handicaps
eq(scrambleTeamSizes(5, 1), [1, 1, 1, 1, 1], "size 1: every player is their own team");
const solo = balanceScrambleTeams(P.slice(0, 4), 1, "field")!;
eq(solo.map((g) => g.a.length), [1, 1, 1, 1], "four one-player teams");
const soloKeys = P.slice(0, 4).map((p) => p.key);
eq(scrambleSetupProblem(solo, soloKeys, "field", { size: 1, method: "agreed" }), null, "captains only uses agreed handicaps: a blank team plays scratch — complete");
eq(scrambleSetupProblem([...solo, { id: "e", name: "E", a: [], b: [] }], soloKeys, "field", { size: 1, method: "agreed" }), "A team has no players — add players to it or remove it.", "an empty team (pick teams myself) must be filled or removed");
eq(scrambleSetupProblem(solo, soloKeys, "field", { size: 4 }), `${solo[0].name} has 1 player — a scramble team has 2 to 4.`, "a one-player team in a normal scramble is still refused");
eq(scrambleTeamsOf([{ id: "t", name: "T", a: ["x", "y"], b: [], a_hcp: 11 }])[0].hcp, 11, "an entered team handicap is read");
console.log("scramble-teams tests passed");
// 212.142 (cold review): team v team names travel in the match's own name (every feed carries it — the live page too)
const vs = versusNamed({ id: "m", name: "Match 1", a: ["x"], b: ["y"] }, "The Hackers", null);
eq([vs.name, scrambleTeamName({ ...vs, a_name: null, b_name: null }, "a", 1), scrambleTeamName({ ...vs, a_name: null, b_name: null }, "b", 2, null, (k) => (k === "y" ? "Bo Li" : "Amit Sud"))], ["The Hackers v ", "The Hackers", "Li"], "a team v team nickname reads back from the match name; the other side keeps its players' name");
eq(scrambleSetupProblem([{ id: "m", name: "Match 1", a: ["p01", "p02"], b: ["p03", "p04"] }], ["p01", "p02", "p03", "p04"], "field"), "These teams were made for team v team — balance them again for one leaderboard.", "one leaderboard refuses a match-shaped line-up (its second team would be hidden)");

