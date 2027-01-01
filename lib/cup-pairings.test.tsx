/** 212.178 (owner, Dec 26 — the January trip): the captains' pairings on a Cup session. Owner's rules for uneven sides —
 *  four-ball: one player takes on two (1 v 2, scored); alternate shot: the extra player plays along, unscored, out of the
 *  game; singles: the odd player sits out. The plan seeds the game's groups and singles pairings. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ok, report } from "./screen-harness";
import { suggestedMatches, checkPlan, emptyPlan, matchesFor, planStatus, planToLineup, sideSize, unevenRule, type PairingsPlan } from "@/lib/cup-pairings";
import { PairingsPanel } from "@/components/cup-pairings";
import type { CompetitionPlayer, CompetitionSession } from "@/lib/competition";

const names = { a1: "Amit", a2: "Jigar", a3: "Vik", a4: "Neil", b1: "Mo", b2: "Arun", b3: "Tej" };
const plan = (matches: PairingsPlan["matches"], extra: Partial<PairingsPlan> = {}): PairingsPlan => ({ ...emptyPlan(), matches, ...extra });

ok(sideSize("match") === 1 && sideSize("fourball") === 2 && sideSize("alt_shot") === 2 && sideSize("scramble", 3) === 3 && sideSize("colosseum") === 0, "side sizes by format");
ok(unevenRule("fourball") === "one_v_two" && unevenRule("alt_shot") === "play_along" && unevenRule("match") === "sit_out" && unevenRule("scramble") === "none", "owner's uneven-side rules by format");
ok(matchesFor("fourball", 4, 3) === 2 && matchesFor("fourball", 3, 2) === 1 && matchesFor("alt_shot", 3, 2) === 1 && matchesFor("match", 3, 2) === 2 && matchesFor("match", 0, 2) === 0, "matches a field allows: 4 v 3 four-ball is two (one 2 v 1); 3 v 2 is one 2 v 2 with a player out; pairs round down");

{ // four-ball, 4 v 3: a 2 v 2 and the one allowed 2 v 1 (Create Game takes at most one 2 v 1 group)
  const fA = ["a1", "a2", "a3", "a4"], fB = ["b1", "b2", "b3"];
  const c = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }, { n: 2, a: ["a3", "a4"], b: ["b3"] }]), "fourball", fA, fB, names);
  ok(c.ok && c.oneVTwo.join() === "2", "four-ball 4 v 3: a 2 v 2 and one 2 v 1 — complete, the 2 v 1 flagged");
  const l = planToLineup(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }, { n: 2, a: ["a3", "a4"], b: ["b3"] }]), "fourball", fA, fB);
  ok(l.groups.a1 === 1 && l.groups.b2 === 1 && l.groups.a4 === 2 && l.groups.b3 === 2 && l.exclude.length === 0 && l.pairs.length === 0, "four-ball plan seeds a tee group per match, nobody left out");
  const two = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1"] }, { n: 2, a: ["a3"], b: ["b2"] }]), "fourball", ["a1", "a2", "a3"], ["b1", "b2"], names);
  ok(!two.ok && two.problems.some((p) => p.includes("2 v 2, or one 2 v 1")), "four-ball refuses a 1 v 1 match (3 v 2: one 2 v 2 and a player sits out)");
  const twoShort = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1"] }, { n: 2, a: ["a3", "a4"], b: ["b2"] }]), "fourball", fA, ["b1", "b2"], names);
  ok(!twoShort.ok && twoShort.problems.some((p) => p.startsWith("Only one match can be 2 v 1")), "four-ball refuses two 2 v 1 matches");
  const gone = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }]), "fourball", ["a1", "a3"], ["b1", "b2"], names);
  ok(!gone.ok && gone.problems.some((p) => p.startsWith("Dropped out: Jigar")), "a placed player who went out is named");
  const lg = planToLineup(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }]), "fourball", ["a1", "a3"], ["b1", "b2"]);
  ok(!("a2" in lg.groups) && lg.exclude.join() === "a3", "…and is ignored when seeding; the unplaced player is left out");
  const both = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }], { play_along: ["a1"] }), "alt_shot", ["a1", "a2"], ["b1", "b2"], names);
  ok(!both.ok && both.problems.some((p) => p.startsWith("In a match and playing along: Amit")), "a player can't be in a match and play along");
}
{ // alternate shot, 3 v 2: the extra plays along
  const bad = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }]), "alt_shot", ["a1", "a2", "a3"], ["b1", "b2"], names);
  ok(!bad.ok && bad.problems[0].includes("Vik") && bad.problems[0].includes("playing along"), "alternate shot: an unplaced player must be paired or marked as playing along");
  const good = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }], { play_along: ["a3"] }), "alt_shot", ["a1", "a2", "a3"], ["b1", "b2"], names);
  ok(good.ok, "…and once marked, the plan is complete");
  const l = planToLineup(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }], { play_along: ["a3"] }), "alt_shot", ["a1", "a2", "a3"], ["b1", "b2"]);
  ok(l.exclude.join() === "a3" && Object.keys(l.groups).length === 4, "the play-along player is left out of the game");
  const uneven = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1"] }]), "alt_shot", ["a1", "a2"], ["b1"], names);
  ok(!uneven.ok && uneven.problems[0].includes("needs pairs"), "alternate shot refuses a 2 v 1 match");
}
{ // singles, 3 v 2: the odd player sits out
  const c = checkPlan(plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b2"] }]), "match", ["a1", "a2", "a3"], ["b1", "b2"], names);
  ok(!c.ok && c.problems[0].startsWith("Not placed: Vik") && c.problems[0].includes("playing along"), "singles: the unplaced odd player must be paired or marked as playing along (212.187: every format)");
  ok(checkPlan(plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b2"] }], { play_along: ["a3"] }), "match", ["a1", "a2", "a3"], ["b1", "b2"], names).ok, "singles: marked plays-along, the plan is complete");
  // 212.192: the panel's rows — singles 3 v 2 shows three (the double-up row); one playing along → two; four-ball unchanged
  ok(suggestedMatches("match", 3, 2) === 3 && suggestedMatches("match", 2, 3) === 3, "singles 3 v 2 shows three rows");
  ok(suggestedMatches("match", 2, 2) === 2 && suggestedMatches("match", 3, 0) === 0, "singles even: one row a pair; nobody opposite: none");
  ok(suggestedMatches("fourball", 5, 4) === matchesFor("fourball", 5, 4), "four-ball keeps the 2 v 1 rule");
  // 212.191: or one player of the SMALLER side plays two matches — the bigger side fully matched, nobody out
  const dbl = plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b2"] }, { n: 3, a: ["a3"], b: ["b1"] }]);
  ok(checkPlan(dbl, "match", ["a1", "a2", "a3"], ["b1", "b2"], names).ok, "singles 3 v 2: Blue's b1 in two matches completes the plan");
  const l3 = planToLineup(dbl, "match", ["a1", "a2", "a3"], ["b1", "b2"]);
  ok(l3.pairs.length === 3 && l3.exclude.length === 0 && l3.groups["a1"] === l3.groups["a3"] && l3.groups["b1"] === l3.groups["a1"] && l3.groups["a2"] !== l3.groups["a1"], `the doubled player's two matches share a group (got ${JSON.stringify(l3.groups)})`);
  ok(!checkPlan(plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a1"], b: ["b2"] }]), "match", ["a1", "a2", "a3"], ["b1", "b2"], names).ok, "a bigger-side player can't double up");
  ok(checkPlan(plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b1"] }, { n: 3, a: ["a3"], b: ["b2"] }, { n: 4, a: ["a1"], b: ["b2"] }]), "match", ["a1", "a2", "a3"], ["b1", "b2"], names).problems.some((p) => p.includes("only one player may double up")), "two players doubled → refused");
  ok(!checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }, { n: 2, a: ["a3", "a1"], b: ["b1", "b2"] }]), "fourball", ["a1", "a2", "a3"], ["b1", "b2"], names).ok, "four-ball: nobody plays twice");
  const l = planToLineup(plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b2"] }]), "match", ["a1", "a2", "a3"], ["b1", "b2"]);
  ok(l.pairs.length === 2 && l.pairs[0].a === "a1" && l.pairs[0].b === "b1" && l.exclude.join() === "a3", "singles plan seeds pairings by user id and leaves the odd player out");
  const two = checkPlan(plan([{ n: 1, a: ["a1", "a2"], b: ["b1"] }]), "match", ["a1", "a2"], ["b1"], names);
  ok(!two.ok && two.problems.some((p) => p.includes("at most 1 a side")), "singles refuses two on a side");
}
ok(checkPlan(emptyPlan(), "fourball", ["a1"], ["b1"], names).problems[0] === "No matches yet." && checkPlan(emptyPlan(), "colosseum", ["a1"], ["b1"], names).ok, "an empty plan is incomplete; Colosseum needs no plan");
ok(planStatus(null, "Red", "Blue") === "Pairings not started" && planStatus(plan([{ n: 1, a: ["a1"], b: [] }], { a_confirmed_at: "2026-12-26T00:00:00Z" }), "Red", "Blue") === "Red confirmed · Blue pending", "status line per side");

{ // the panel: a captain edits their own side only; the other side is read-only names
  const roster: CompetitionPlayer[] = [{ competition_id: "c", user_id: "a1", team_key: "A", display_name: "Amit", is_captain: true }, { competition_id: "c", user_id: "a2", team_key: "A", display_name: "Jigar" },
    { competition_id: "c", user_id: "b1", team_key: "B", display_name: "Mo", is_captain: true }, { competition_id: "c", user_id: "b2", team_key: "B", display_name: "Arun" }];
  const session = { id: "s1", competition_id: "c", name: "Day 1 AM", format: "fourball", session_order: 1, play_date: "2027-01-10", points_per_match: 1, planned_match_count: null, game_id: null } as unknown as CompetitionSession;
  const noop = async () => {};
  const html = renderToStaticMarkup(<PairingsPanel session={session} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={roster} inA={["a1", "a2"]} inB={["b1", "b2"]}
    plan={plan([{ n: 1, a: ["a1", "a2"], b: ["b1", "b2"] }], { b_confirmed_at: "2026-12-26T00:00:00Z" })} canEditA canEditB={false} canPlayAlong onSetSide={noop} onConfirm={noop} onPlayAlong={noop} />);
  ok(html.includes("data-cup-pairings") && html.includes("RED PENDING · BLUE CONFIRMED"), "panel shows the per-side status");
  ok((html.match(/<select/g) || []).length === 2 && html.includes("Confirm Red&#x27;s side"), "a Red captain gets selects for Red's two slots and a confirm button");
  ok(html.includes("data-pairing-side=\"B\"") && !html.includes("Confirm Blue") && html.includes("Blue: confirmed") && html.includes(">Mo<"), "Blue's side is read-only names with its confirmation state");
  ok(html.includes("data-plan-ok"), "a complete plan says so");
  const col = renderToStaticMarkup(<PairingsPanel session={{ ...session, format: "colosseum" } as CompetitionSession} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={roster} inA={["a1"]} inB={["b1"]} plan={null} canEditA canEditB canPlayAlong onSetSide={noop} onConfirm={noop} onPlayAlong={noop} />);
  ok(col.includes("nothing to pair"), "Colosseum: no pairings to plan");
  // 212.192: singles 3 v 2 — three rows from the start, Blue's slot in match 3 offers a Blue player "(2nd match)"
  {
    const r3 = [...roster, { competition_id: "c", user_id: "a3", team_key: "A", display_name: "Raj" }] as CompetitionPlayer[];
    const s3 = renderToStaticMarkup(<PairingsPanel session={{ ...session, format: "match" } as CompetitionSession} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={r3} inA={["a1", "a2", "a3"]} inB={["b1", "b2"]}
      plan={plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b2"] }])} canEditA canEditB canPlayAlong onSetSide={noop} onConfirm={noop} onPlayAlong={noop} />);
    ok(s3.includes("MATCH 3") && !s3.includes("MATCH 4"), "singles 3 v 2: three match rows shown (the double-up row)");
    ok((s3.split("MATCH 3")[1].match(/\(2nd match\)/g) || []).length === 2 && !s3.split("MATCH 3")[1].includes("Raj (2nd"), "match 3's Blue slot offers Mo and Arun as a 2nd match; Red's doesn't double");
    const s2 = renderToStaticMarkup(<PairingsPanel session={{ ...session, format: "match" } as CompetitionSession} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={r3} inA={["a1", "a2", "a3"]} inB={["b1", "b2"]}
      plan={plan([{ n: 1, a: ["a1"], b: ["b1"] }, { n: 2, a: ["a2"], b: ["b2"] }], { play_along: ["a3"] })} canEditA canEditB canPlayAlong onSetSide={noop} onConfirm={noop} onPlayAlong={noop} />);
    ok(s2.includes("MATCH 2") && !s2.includes("MATCH 3"), "with Raj playing along: two rows");
  }
  // 212.187: plays along in every format; a session with no tee time asks who is in this round
  const fb = renderToStaticMarkup(<PairingsPanel session={session} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={roster} inA={["a1", "a2"]} inB={["b1", "b2"]}
    plan={plan([], { absent: ["b2"] })} canEditA canEditB canPlayAlong onSetSide={noop} onConfirm={noop} onPlayAlong={noop} onSetAbsent={noop} />);
  ok(fb.includes("PLAYS ALONG") && (fb.match(/data-play-along=/g) || []).length === 4, "four-ball: the plays-along buttons are there for every player in the field");
  ok(fb.includes("data-in-this-round") && fb.includes("IN THIS ROUND") && (fb.match(/data-in-round=/g) || []).length === 4 && /aria-checked="false" aria-label="[^"]*" data-in-round="b2"/.test(fb) && !/aria-checked="false" aria-label="[^"]*" data-in-round="b1"/.test(fb), "no tee time: who is in this round, the absent player unticked");
  const withTt = renderToStaticMarkup(<PairingsPanel session={{ ...session, tee_time_id: "tt1" } as CompetitionSession} teamA="Red" teamB="Blue" aColor="#c33" bColor="#36c" roster={roster} inA={["a1", "a2"]} inB={["b1", "b2"]}
    plan={null} canEditA canEditB canPlayAlong onSetSide={noop} onConfirm={noop} onPlayAlong={noop} onSetAbsent={noop} />);
  ok(!withTt.includes("data-in-this-round"), "with a tee time the sign-ups are the field — no tick list");
}
report("cup pairings");
