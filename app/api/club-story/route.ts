// GET /api/club-story?club=<id>&year=<yyyy> — the club's year story, built now (212.170, owner Dec 25: "put the year end
// summary as a link under clubs so anyone can see it"). Members can't read each other's rounds, so the server builds the
// report for any ACTIVE member of the club with the same code the publishing tick uses, and the club page shows it as
// "so far" until the published edition exists on Dec 31. Nothing is stored and nobody is notified.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRouteClient } from "@/lib/supabase-route";
import { buildClubReport, yearPeriod } from "@/lib/club-report";
import { loadClubGames } from "@/lib/club-report-load";
import { loadClubRounds } from "@/lib/club-rounds-load";
import { buildClubRounds } from "@/lib/club-year-rounds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const club = u.searchParams.get("club") || "";
  const year = Number(u.searchParams.get("year"));
  if (!/^[0-9a-f-]{36}$/i.test(club) || !(year >= 2000 && year <= 3000)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const supabase = await createRouteClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Server isn't configured." }, { status: 503 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  // an active member of the club (or a BNN admin), and never a test club's story
  const [{ data: prof, error: e1 }, { data: gm, error: e2 }, { data: g, error: e3 }] = await Promise.all([
    admin.from("profiles").select("account_status,is_admin").eq("id", user.id).maybeSingle(),
    admin.from("group_members").select("status").eq("group_id", club).eq("user_id", user.id).eq("status", "active").maybeSingle(),
    admin.from("groups").select("name,is_test,status").eq("id", club).maybeSingle(),
  ]);
  if (e1 || e2 || e3) return NextResponse.json({ error: "Couldn't load the club's year. Please try again." }, { status: 502 });   // 212.207: not "Not available"
  // one answer for "no such club", "not your club", "test club" and "club not active": nothing to learn from the status code
  if ((prof?.account_status ?? "active") !== "active" || !g || g.is_test || g.status !== "active" || (!gm && !prof?.is_admin)) return NextResponse.json({ error: "Not available." }, { status: 404 });
  try {
    const period = yearPeriod(year);
    const [games, rounds] = await Promise.all([loadClubGames(admin, club, period), loadClubRounds(admin, club, year)]);
    const report = buildClubReport(g.name || "Your club", period, games, buildClubRounds(year, rounds.rounds, rounds.holes));
    return NextResponse.json({ report, live: true, builtAt: new Date().toISOString() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Couldn't put the club's year together." }, { status: 500 });
  }
}
