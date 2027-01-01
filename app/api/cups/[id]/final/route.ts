// POST /api/cups/[id]/final — tell the players a Ryder Cup is final (212.199). The app calls it after the schedule is locked on
// a played-out Cup and after corrected rounds are re-posted; ending the last session's game does it from
// /api/games/[id]/completed. Any signed-in member who can see the Cup may call it: the body is ignored, the result is
// worked out here, and announce_cup_final (0265) tells it once per result.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRouteClient } from "@/lib/supabase-route";
import { announceCupFinal } from "@/lib/cup-announce";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Bad Cup id." }, { status: 400 });
  const supabase = await createRouteClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { data: cup, error: cErr } = await supabase.from("competitions").select("id").eq("id", id).maybeSingle();   // as the caller (RLS)
  if (cErr) return NextResponse.json({ error: "Couldn't read the Ryder Cup. Please try again." }, { status: 502 });
  if (!cup) return NextResponse.json({ error: "Ryder Cup not found." }, { status: 404 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Server isn't configured to send announcements." }, { status: 503 });
  try { return NextResponse.json({ announced: await announceCupFinal(createClient(url, key, { auth: { persistSession: false } }), id) }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't announce the Cup." }, { status: 502 }); }
}
