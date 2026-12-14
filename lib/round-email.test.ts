function ok(c: unknown, m: string) { if (!c) throw new Error(m); }
function eq(a: unknown, b: unknown, m: string) { if (a !== b) throw new Error(`${m}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
import { buildRoundEmail } from "./round-email";
import type { Hole } from "./golf";
// 209.2: the round-summary email.
const pars = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 5, 3, 4, 4, 5, 3, 4, 4];
const strokes = [5, 6, 3, 4, 5, 7, 4, 5, 7, 4, 4, 3, 5, 5, 6, 4, 5, 5];
const holes = (withPutts: number): Hole[] => pars.map((par, i) => ({ hole_number: i + 1, par, stroke_index: i + 1, strokes: strokes[i],
  putts: i < withPutts ? 2 : null, fairway: par >= 4 ? (i % 2 ? "hit" : "left") : null, penalties: i === 5 ? 1 : 0, sand: i === 8 })) as Hole[];
const base = { round: { id: "r", course: "Oak & Hollow", tee_name: "White", played_at: "2026-10-18", course_handicap: 14 }, firstName: "Amit",
  appUrl: "https://x", recapUrl: "https://x/r", unsubscribeUrl: "https://x/u" };
const game = { name: "Saturday Four-Ball", headline: "Red beat Blue 4½–3½", position: { rank: 2, of: 16 }, standoutBetter: 2.4, fieldNote: "on a course that played 2 shots hard" };

const e = buildRoundEmail({ ...base, holes: holes(18), game });
eq(e.subject, "Your round at Oak & Hollow — 87 (net 73), 2nd of 16", "subject carries the result and position");
ok(e.html.includes("Oak &amp; Hollow") && !e.html.includes("Oak & Hollow at"), "course name is escaped in the HTML");
ok(e.html.includes("GREENS ·") && e.html.includes("PUTTS ·") && e.html.includes("PUTTS PER GREEN HIT") && e.html.includes("SCRAMBLES") && e.html.includes("SAND SAVES"), "full stats when putts are recorded");
ok(e.html.includes("FAIRWAYS ·"), "fairways when recorded");
ok(e.html.includes("AVG ON PAR 3s · PAR 4s · PAR 5s"), "scoring by hole type");
ok(e.html.includes("<b>Standout round</b> — 2.4 better than the field"), "the standout line");
ok(e.html.includes("border:1.5px solid #B83A2E;border-radius:50%"), "a birdie gets the app's red circle");
ok(e.html.includes("border:1.5px solid #2E5AB8;border-radius:6px"), "a bogey gets the app's blue square");
ok(e.html.includes("Turn off round summaries") && e.html.includes("https://x/u"), "one-click turn-off link");

const few = buildRoundEmail({ ...base, holes: holes(10) });
ok(!few.html.includes("GREENS ·") && !few.html.includes("PUTTS PER GREEN HIT") && !few.html.includes("SCRAMBLES"), "no putting stats from putts on only 10 holes");
ok(few.html.includes("AVG ON PAR"), "scoring by hole type still shown — it needs only scores");
eq(few.subject, "Your round at Oak & Hollow — 87 (net 73)", "a solo round has no position");

const upd = buildRoundEmail({ ...base, holes: holes(18), game, isUpdate: true });
ok(upd.subject.startsWith("Updated: ") && upd.html.includes("UPDATED ·"), "an update says so");
const corrected = holes(18); corrected[1] = { ...corrected[1], strokes: 5 };
ok(buildRoundEmail({ ...base, holes: corrected, game }).fingerprint !== e.fingerprint, "a score correction changes the fingerprint");
eq(buildRoundEmail({ ...base, holes: holes(18), game }).fingerprint, e.fingerprint, "the same round gives the same fingerprint");
// Owner (Oct 2026): a game round shows the GROUP's recap first, then the member's own round.
const withGroup = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, groupHtml: "<div>HOW THE FIELD PLAYED · group block</div>", sub: "6 of 10 singles went to the last hole" } });
ok(withGroup.html.includes("RED BEAT BLUE") || withGroup.html.includes("Red beat Blue 4½–3½"), "the banner carries the group's result");
ok(withGroup.html.indexOf("group block") > 0 && withGroup.html.indexOf("group block") < withGroup.html.indexOf("YOUR ROUND"), "the group comes first, then YOUR ROUND");
ok(withGroup.html.indexOf("YOUR ROUND") < withGroup.html.indexOf("ROUND STATS") && withGroup.html.indexOf("ROUND STATS") < withGroup.html.indexOf("YOUR SCORECARD"), "then the member's stats and scorecard");
// 209.3: a game round shows the group's recap first, then the member's round.
const grouped = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, matchLine: "you won 2&1" }, groupHtml: "<div>GROUP-RECAP-HERE</div>" });
ok(grouped.html.indexOf("GROUP-RECAP-HERE") > 0 && grouped.html.indexOf("GROUP-RECAP-HERE") < grouped.html.indexOf("Your round"), "group recap before 'Your round'");
ok(grouped.html.indexOf("Your round") < grouped.html.indexOf("YOUR SCORECARD"), "the member's round after the group");
ok(grouped.html.includes("you won 2&amp;1"), "the personal match line sits under 'Your round'");
// 210.2 (review point 7): a small group's standout is measured against the player's OWN handicap — never "the field".
{
  const small = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, standoutBasis: "own", fieldNote: null } });
  ok(small.html.includes("better than your handicap") && !small.html.includes("better than the field"), "small group: 'better than your handicap', never 'the field'");
  ok(small.html.includes("BETTER THAN YOUR HANDICAP"), "the number's label says so too");
  const big = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, standoutBasis: "field" } });
  ok(big.html.includes("better than the field"), "8+ players: 'better than the field'");
}
// 212.150 (owner, Dec 13): a game round at an allowance is at its playing handicap throughout, plus the full-handicap net;
// the fingerprint keeps the full-handicap net and position, so no email already sent is re-sent.
const g85 = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, groupHtml: "<div>g</div>", allowancePct: 85, position: { rank: 1, of: 16 }, positionFull: { rank: 2, of: 16 } } });
eq(g85.subject, "Your round at Oak & Hollow — 87 (net 75), 1st of 16", "net and position at the playing handicap (14 × 85% = 11.9 → 12)");
ok(g85.html.includes("Net at the game's 85% allowance (playing handicap 12). At your full course handicap (14), your net was 73."), "the basis line, with the full-handicap net");
ok(g85.text.includes("At your full course handicap (14), your net was 73."), "plain text carries it too");
const netRowTotal = (html: string) => [...html.matchAll(/>Net<\/td>(.*?)<\/tr>/g)].reduce((t, m) => { const c = [...m[1].matchAll(/>([^<]*)<\/td>/g)]; return t + Number(c[c.length - 1][1]); }, 0);
eq(netRowTotal(g85.html), 75, "the scorecard's net row (Out + In) at the playing handicap");
eq(netRowTotal(e.html), 73, "and at the full course handicap for a 100% game");
eq(g85.fingerprint, e.fingerprint, "the fingerprint is unchanged — full-handicap net and position — so nothing is re-sent");
const g100 = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, allowancePct: 100 } });
ok(g100.html.includes("Net at your full course handicap (14).") && !g100.html.includes("allowance (playing handicap"), "a 100% game is at the full course handicap");
eq(g100.subject, e.subject, "a 100% game reads as before");
ok(few.html.includes("Net at your full course handicap (14).") && !few.html.includes("allowance (playing handicap"), "a solo round says its basis");
// review (212.150): the email shows the GAME's course handicap (a 9-hole game's posted round is a nine-hole snapshot, and
// re-deriving from it halved the handicap twice); the fingerprint stays on the posted round, as before.
const fromGame = buildRoundEmail({ ...base, holes: holes(18), game: { ...game, allowancePct: 100, courseHandicapExact: 16 } });
ok(fromGame.html.includes("Net at your full course handicap (16).") && fromGame.subject.includes("(net 71)"), "the game's own course handicap is the one shown");
eq(fromGame.fingerprint, e.fingerprint, "and the fingerprint is still the posted round's — nothing re-sent");
console.log("round-email tests passed");
