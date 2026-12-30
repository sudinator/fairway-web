// POST /api/games/[id]/completed — announce a finished game (207.2).
//
// Called by the app right after ending a game. Builds the recap with the SAME results functions as
// the Results screen (lib/game-recap) — the notification can never disagree with what players see —
// and announces it: "final" the first time; after a reopen and re-end, "results updated" only if the
// outcome changed; otherwise nothing (announce_game_recap, 0198 — the claim and the notifications in one transaction). No money amounts. Links to the game.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRouteClient } from "@/lib/supabase-route";
import { buildRecap } from "@/lib/game-recap";
import { pkey } from "@/lib/game-shape";
import { announceCupFinal } from "@/lib/cup-announce";
import type { Game, Player } from "@/lib/game-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Bad game id." }, { status: 400 });
  const supabase = await createRouteClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  // Read as the caller (RLS), and require the organizer or an admin of the game's club.
  const { data: game, error: gErr } = await supabase.from("games").select("*").eq("id", id).maybeSingle();
  if (gErr) return NextResponse.json({ error: "Couldn't read the game. Please try again." }, { status: 502 });
  if (!game) return NextResponse.json({ error: "Game not found." }, { status: 404 });
  let allowed = game.created_by === user.id;
  if (!allowed && game.group_id) {
    const { data: m, error: mErr } = await supabase.from("group_members").select("role").eq("group_id", game.group_id).eq("user_id", user.id).eq("status", "active").maybeSingle();
    if (mErr) return NextResponse.json({ error: "Couldn't check your role in this club. Please try again." }, { status: 502 });
    allowed = m?.role === "admin";
  }
  if (!allowed) return NextResponse.json({ error: "Only the organizer can announce this game." }, { status: 403 });
  if (game.status !== "ended") return NextResponse.json({ announced: "not_ended" });

  const [{ data: players, error: pErr }, { data: alt, error: aErr }] = await Promise.all([
    // bounded: one game's players
    supabase.from("game_players").select("*").eq("game_id", id),
    // bounded: one game's alternate-shot scores (sides × 18 holes)
    supabase.from("game_alt_shot_scores").select("*").eq("game_id", id),
  ]);
  if (pErr || aErr) return NextResponse.json({ error: "Couldn't read the game's scores." }, { status: 502 });
  const recap = buildRecap(game as Game, (players || []) as Player[], (alt || []) as never);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Server isn't configured to send announcements." }, { status: 503 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  // 210.7 (review point 6): the announcement and the members' notifications are recorded TOGETHER, in one
  // database transaction — if the notifications fail, the announcement is undone too, so a retry works.
  // The wording depends on the outcome, so both versions are prepared first.
  const name = game.name || game.course || "Your game";
  const rowsFor = (kind: "final" | "updated") => ((players || []) as Player[]).filter((p) => p.user_id && !p.no_show).map((p) => {
    const mine = recap.personal[pkey(p)];
    const lead = kind === "final" ? `"${name}" is final${recap.endedEarly ? " (ended early)" : ""}: ${recap.headline}.` : `"${name}" results updated: ${recap.headline}.`;
    return {
      user_id: p.user_id, group_id: game.group_id ?? null, type: "game_finished",
      message: `${lead}${mine ? ` ${mine.charAt(0).toUpperCase()}${mine.slice(1)}.` : ""} Tap to view results.`,
      link: game.code ? `/?game=${game.code}` : "/?tab=games",
      detail: recap.notes.length ? recap.notes.join(" · ") : null,
    };
  });
  const rows = rowsFor("final");
  const { data: claim, error: cErr } = await admin.rpc("announce_game_recap", { p_game: id, p_signature: recap.signature, p_final: rows, p_updated: rowsFor("updated") });
  if (cErr) return NextResponse.json({ error: "Couldn't announce the game — please try again." }, { status: 502 });
  // 212.199: the last session's game ends the Ryder Cup (0265 marks it) — its players are told once. The game's own announcement
  // stands either way; 212.207: the answer says so when the Cup's didn't go out (it used to be a line in the server's log).
  let cup: { id: string; failed: boolean } | null = null;
  try {
    const { data: link, error: lErr } = await admin.from("competition_sessions").select("competition_id").eq("game_id", id).maybeSingle();
    if (lErr) throw new Error(lErr.message);
    if (link?.competition_id) { cup = { id: link.competition_id as string, failed: true }; await announceCupFinal(admin, cup.id); cup = { ...cup, failed: false }; }
  } catch (e) { console.error("cup final announcement failed", e); }
  if (claim !== "final" && claim !== "updated") return NextResponse.json({ announced: claim, cup });
  return NextResponse.json({ announced: claim, recipients: rows.length, cup });
}
