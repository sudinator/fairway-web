// Server helpers for the round-summary email (209.3): the game context for one member's round, and the signed
// one-click "turn off" link. Server only (uses node:crypto and the service key).
import { applyAllowance } from "@/lib/golf";   // 212.150
import crypto from "node:crypto";
import { buildRecap } from "@/lib/game-recap";
import { recapEmailHtml, type EmailContest } from "@/lib/recap-email";
import { beatLine, type Best, bestLabelBesideGame } from "@/lib/personal-bests";
import { chBasis, pkey } from "@/lib/game-shape";
import type { Game, Player } from "@/lib/game-types";
import type { EmailGameContext } from "@/lib/round-email";
import type { CupLine } from "@/lib/cup-standing";
import { isFullCard, isValidRound, scoredHoles } from "@/lib/round-rules";

/** The member's game context: the group's result, their line, their net position, their standout. */
export function gameContextFor(game: Game, players: Player[], userId: string, cup?: CupLine | null, contests: EmailContest[] = [], newBests: Best[] = [], pointsPerMatch?: number): { context: EmailGameContext; groupHtml: string } | null {
  const me = players.find((p) => (p as any).user_id === userId);
  if (!me) return null;
  const recap = buildRecap(game, players, [], { pointsPerMatch });   // 212.76: a Cup session's points per match
  const nh = Array.isArray(game.holes_meta) ? game.holes_meta.length : 18;
  // Net position among finishers, on the full course handicap (the recap's standing rule).
  // 212.150 (owner, Dec 13): the position is at the game's playing handicap (the recap's TOP 3 NET basis); the full-handicap
  // position is kept only for the email's fingerprint, which must not change (no "Updated:" resends)
  const allowPct = game.allowance_pct ?? 100;
  const placeAt = (pct: number | null) => {
    const nets = players.filter((p) => !p.no_show && isFullCard(p.scores, nh)).map((p) => {
      const exact = Number(chBasis(p as any, game.course_par, nh >= 18 ? undefined : nh) ?? 0);
      return { key: pkey(p), net: (p.scores as number[]).slice(0, nh).reduce((a, b) => a + Number(b), 0) - (pct == null ? Math.round(exact) : applyAllowance(exact, pct)) };
    });
    const mine = nets.find((x) => x.key === pkey(me));
    return mine ? { rank: 1 + nets.filter((x) => x.net < mine.net).length, of: nets.length } : null;
  };
  const positionFull = placeAt(null);
  const position = allowPct !== 100 ? placeAt(allowPct) : positionFull;
  const st = recap.highlights.standouts;
  const myStandout = st?.rows.find((r) => r.name === me.display_name) ?? null;
  const fieldNote = st && st.basis === "field" && st.fieldGap != null
    ? `on a course that played ${Math.abs(Math.round(st.fieldGap - 3))} shot${Math.abs(Math.round(st.fieldGap - 3)) === 1 ? "" : "s"} ${st.fieldGap - 3 >= 0.5 ? "hard" : st.fieldGap - 3 <= -0.5 ? "easy" : "about normal"}` : null;
  return {
    context: { name: game.name || "Game", headline: recap.headline, matchLine: recap.personal[pkey(me)] ?? null, position,
      standoutBetter: myStandout ? myStandout.better : null, standoutBasis: st?.basis ?? null,
      shortenedHoles: isValidRound(me.scores, nh) && !isFullCard(me.scores, nh) ? scoredHoles(me.scores, nh) : null,
      fieldNote: st?.basis === "field" ? fieldNote : null,
      allowancePct: allowPct, positionFull,
      // review (212.150): the member's course handicap from the GAME row (the recap's and the position's own figure) — the
      // posted round of a 9-hole game is already a nine-hole snapshot, so re-deriving it from the round halved it twice
      strokeHoles: (game.holes_meta ?? []).map((h) => ({ hole_number: h.n, stroke_index: h.si ?? null })),
      courseHandicapExact: Number(chBasis(me as any, game.course_par, nh >= 18 ? undefined : nh) ?? 0) },   // 212.150: the game's own allowance — the email adds the member's net for the game
    groupHtml: pbEmailHtml(newBests, allowPct) + recapEmailHtml(recap, cup, contests),   // 212.71: the side contests join the email; personal bests: the recipient's own new ones first
  };
}

const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || "";
/** Signed one-click "turn off" token: only the server can make one, and it only works for that member. */
export type EmailKind = "round" | "club";
const purpose = (kind: EmailKind) => (kind === "club" ? "club-reports" : "round-emails");
/** A token only works for its own member AND its own kind of email (210.1: club reports have their own switch). */
export const unsubscribeToken = (userId: string, kind: EmailKind = "round") => crypto.createHmac("sha256", key()).update(`${purpose(kind)}:${userId}`).digest("hex").slice(0, 32);
export const validUnsubscribe = (userId: string, token: string, kind: EmailKind = "round") => {
  const a = Buffer.from(unsubscribeToken(userId, kind)), b = Buffer.from(String(token || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};


/** "⭐ New personal best" (212.175: the trophy means games) — the recipient's own, at the top of the email; nothing when none. */
export function pbEmailHtml(bests: Best[], allowancePct?: number | null): string {
  if (!bests.length) return "";
  const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<div style="border:1px solid #C9A227;background:#FBF6E6;border-radius:10px;padding:10px 12px;margin:0 0 12px"><div style="font-size:11px;letter-spacing:1px;font-weight:700;color:#8a6d1f">⭐ NEW PERSONAL ${bests.length === 1 ? "BEST" : "BESTS"}</div>`
    + bests.map((b) => `<div style="font-size:13px;color:#33433b;margin-top:4px"><b>${esc(bestLabelBesideGame(b, allowancePct))}</b> · ${esc(b.display)} — ${esc(beatLine(b))}</div>`).join("") + `</div>`;
}