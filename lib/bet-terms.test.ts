import { inferTerms, readTerms, sameNets, sameTerms, type BetTerms, type MemberNets } from "./bet-terms";
import { computeBetting, DEFAULT_BET_SPLIT, type BetPlayer } from "./golf";
import { betResultToPost } from "./money";
let pass = 0; const fails: string[] = []; const ok = (n: string, c: boolean) => { if (c) pass++; else fails.push(n); };
// four players, 18 holes in; first six to p1, second to p2 and p3 (a tie), third to p4
const P = (id: string, seg: [number, number, number]): BetPlayer => ({ id, name: id, total: seg[0] + seg[1] + seg[2], seg, segPlayed: [true, true, true] });
const field = [P("p1", [15, 11, 12]), P("p2", [12, 13, 12]), P("p3", [10, 13, 11]), P("p4", [9, 10, 14])];
const at = (players: BetPlayer[]) => (t: BetTerms): MemberNets => { const r = betResultToPost(computeBetting(players, t.bet, t.split).perPlayer.map((x) => ({ user_id: x.id, name: x.name, net: x.net }))), m: MemberNets = {}; r.payers.forEach((p) => (m[p.user_id!] = p.paid_cents)); r.shares.forEach((s) => (m[s.user_id!] = -s.share_cents)); return m; };
for (const bet of [5, 20, 75, 100, 150, 333]) {
  const t = inferTerms(at(field)({ bet, split: DEFAULT_BET_SPLIT }), at(field)); ok(`posted at $${bet} before the bet was kept: worked out (${t?.bet})`, t?.bet === bet);
}
const posted = at(field)({ bet: 150, split: DEFAULT_BET_SPLIT }), moved = [P("p1", [9, 11, 12]), field[1], field[2], field[3]];
ok("a score has changed since: it doesn't guess", inferTerms(posted, at(moved)) === null);
ok("another split: it doesn't guess", inferTerms(at(field)({ bet: 150, split: { segPct: 0.1, secondPct: 0.2, firstPct: 0.5 } }), at(field)) === null);
const two = (s1: [number, number, number], s2: [number, number, number]) => at([P("p1", s1), P("p2", s2)]), before = two([15, 11, 14], [9, 13, 12]), after = two([9, 11, 18], [12, 13, 12]);
ok("two players, a score changed: never another amount made up to fit", inferTerms(before({ bet: 75, split: DEFAULT_BET_SPLIT }), after) === null && inferTerms(before({ bet: 150, split: DEFAULT_BET_SPLIT }), before) === null && inferTerms(before({ bet: 75, split: DEFAULT_BET_SPLIT }), before)?.bet === 75);
ok("nobody won anything: nothing to go by", inferTerms({}, () => ({})) === null);
const own = { bet: 150, split: { segPct: 0.1, secondPct: 0.2, firstPct: 0.5 } };
ok("read back as it was kept", !!readTerms(JSON.parse(JSON.stringify(own))) && sameTerms(readTerms(JSON.parse(JSON.stringify(own)))!, own));
ok("the usual split survives the database's JSON", sameTerms(readTerms(JSON.parse(JSON.stringify({ bet: 75, split: DEFAULT_BET_SPLIT })))!, { bet: 75, split: DEFAULT_BET_SPLIT }));
for (const bad of [null, {}, { bet: 0, split: DEFAULT_BET_SPLIT }, { bet: "150", split: DEFAULT_BET_SPLIT }, { bet: 150 }, { bet: 150, split: { segPct: 0.1 } }]) ok(`not a bet: ${JSON.stringify(bad)}`, readTerms(bad) === null);
ok("somebody missing counts as 0", sameNets({ a: 5, b: 0 }, { a: 5 }) && !sameNets({ a: 5 }, { a: 5, b: 1 }));
console.log(`bet terms: ${pass} passed, ${fails.length} failed`); if (fails.length) { console.error(fails.join("\n")); process.exit(1); }
