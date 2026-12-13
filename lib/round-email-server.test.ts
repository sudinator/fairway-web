function ok(c: unknown, m: string) { if (!c) throw new Error(m); }
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-signing-key";
import { unsubscribeToken, validUnsubscribe, gameContextFor } from "./round-email-server";
// 209.3: the one-click "turn off" link can only turn off that member's own emails.
const a = "19300000-0000-0000-0000-000000000001", b = "19300000-0000-0000-0000-000000000002";
ok(validUnsubscribe(a, unsubscribeToken(a)), "a member's own link works");
ok(!validUnsubscribe(a, unsubscribeToken(b)), "another member's token doesn't work for this member");
ok(!validUnsubscribe(a, "0".repeat(32)), "a guessed token is refused");
ok(!validUnsubscribe(a, unsubscribeToken(a).slice(0, 31) + "x"), "an altered token is refused");
ok(!validUnsubscribe(a, ""), "no token is refused");
// 210.1: each kind of email has its own turn-off — a round-summary link can't turn off club reports, and vice versa.
ok(validUnsubscribe(a, unsubscribeToken(a, "club"), "club"), "a club-report link works for club reports");
ok(!validUnsubscribe(a, unsubscribeToken(a, "round"), "club"), "a round-summary link can't turn off club reports");
ok(!validUnsubscribe(a, unsubscribeToken(a, "club"), "round"), "a club-report link can't turn off round summaries");
// 212.150 (owner, Dec 13): the email's position is at the game's playing handicap; the FULL-handicap position is kept for the
// fingerprint only, so a game whose ranks differ by basis is never re-sent as "Updated:".
{
  const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
  const game = { id: "g", name: "G", holes_meta: holes, course_par: 72, game_type: "stroke", allowance_pct: 85, status: "ended" } as any;
  const card = (gross: number) => { const c = Array(18).fill(4); for (let k = 0; k < gross - 72; k++) c[k % 18]++; return c; };
  const ann = { id: "pa", user_id: a, display_name: "Ann", scores: card(92), course_handicap: 20, no_show: false };   // full net 72; at 85% (17) 75
  const bob = { id: "pb", user_id: b, display_name: "Bob", scores: card(73), course_handicap: 0, no_show: false };    // 73 on both bases
  const ctx = gameContextFor(game, [ann, bob] as any, a)!.context;
  ok(ctx.positionFull?.rank === 1 && ctx.positionFull?.of === 2, "the fingerprint's position: Ann 1st at the full course handicap (72 v 73)");
  ok(ctx.position?.rank === 2, "the shown position: Ann 2nd at the game's 85% (75 v 73)");
  ok(ctx.courseHandicapExact === 20, "the game's own course handicap is passed to the email");
  ok(ctx.allowancePct === 85, "the game's allowance is passed");
  const ctx100 = gameContextFor({ ...game, allowance_pct: 100 }, [ann, bob] as any, a)!.context;
  ok(ctx100.position?.rank === 1 && ctx100.positionFull?.rank === 1, "a 100% game: one position");
}
console.log("round-email-server tests passed");
