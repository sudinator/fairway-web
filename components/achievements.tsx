"use client";
import { LoadNotice, useLoad } from "@/components/load-notice";
import { must, readOr } from "@/lib/db-read";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { C, Round, Hole } from "@/lib/golf";
import { BADGES, BADGE_BY_KEY, badgeEvidence, visibleWallBadges, FIRST_SUPERSEDED_BY } from "@/lib/badges";
import { Eyebrow } from "@/components/ui";

const supabase = createClient();

const TIER_COLOR: Record<string, string> = { common: C.sage, rare: "#7FB8FF", elite: C.gold };
const TIER_RANK: Record<string, number> = { elite: 0, rare: 1, common: 2 };
const MILESTONES = [5, 10, 25, 50, 100];
const CAT_LABEL: Record<string, string> = {
  scoring: "Scoring",
  streaks: "Streaks & consistency",
  ballstriking: "Ball-striking & short game",
  milestones: "Milestones",
};
const CAT_ORDER = ["scoring", "streaks", "ballstriking", "milestones"];

type Earned = { badge_key: string; count: number; best_value: number | null; best_round_id: string | null; first_earned_at: string; last_earned_at: string };

function fmtBest(key: string, v: number | null): string | null {
  if (v == null) return null;
  if (key === "best_vs_par") return v === 0 ? "E" : v > 0 ? `+${v}` : `${v}`;
  if (key === "best_differential") return Number(v).toFixed(1);
  return `${v}`;
}
const fmtDate = (d?: string | null) => {
  if (!d) return "";
  const dt = new Date(d + (d.length <= 10 ? "T00:00:00" : ""));
  return isNaN(+dt) ? "" : dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

function HoleChip({ h }: { h: Hole }) {
  const tp = h.strokes != null ? h.strokes - h.par : null;
  // Panel is C.greenLight — C.bogey measured 1.26:1 here, the worst in the app.
  const col = tp == null ? C.sage : tp < 0 ? C.underDark : tp > 0 ? C.overDark : C.cream;
  return (
    <div style={{ textAlign: "center", minWidth: 26 }}>
      <div style={{ fontSize: 11, color: C.faint }}>{h.hole_number}</div>
      <div style={{ fontSize: 13, fontWeight: 800, color: col, lineHeight: 1.1 }}>{h.strokes ?? "–"}</div>
    </div>
  );
}

// Inverse of FIRST_SUPERSEDED_BY: given a counting badge, which "first" it absorbed. Used so
// the count badge can carry the first-earned date once the separate tile is hidden.
const FIRST_SUPERSEDED_BY_INV: Record<string, string> = Object.fromEntries(
  Object.entries(FIRST_SUPERSEDED_BY).map(([first, count]) => [count, first]),
);

export function AchievementsWall({ user, rounds, refreshKey = 0 }: { user: any; rounds?: Round[]; refreshKey?: number }) {
  const [earned, setEarned] = useState<Record<string, Earned> | null>(null);
  const [roundsById, setRoundsById] = useState<Record<string, Round>>({});
  const [open, setOpen] = useState<string | null>(null);

  const ls = useLoad(), runLoad = ls.run, [again, setAgain] = useState(0);
  useEffect(() => {
    let alive = true;
    void runLoad(user.id, async () => {
      // Sync first so the round link is attached before anything renders — this is
      // why opening Profile always shows the earning round, with no stale first click.
      // 211.6: badges are awarded by the SERVER from this member's rounds (lib/member-stats-server).
      if (rounds && rounds.length) { try { await fetch("/api/member-stats", { method: "POST" }); } catch { /* quiet: the stored badges show, and catch up on the next open */ } }
      const NOTHING = () => { /* left the page */ };
      if (!alive) return NOTHING;
      // bounded: one member's badges (a few dozen kinds at most)
      const data = await must(supabase
        .from("member_badges")
        .select("badge_key,count,best_value,best_round_id,first_earned_at,last_earned_at")
        .eq("user_id", user.id));
      const m: Record<string, Earned> = {};
      (data || []).forEach((r: any) => { m[r.badge_key] = r; });
      const rm: Record<string, Round> = {};
      const ids = Array.from(new Set(Object.values(m).map((e) => e.best_round_id).filter(Boolean))) as string[];
      if (ids.length) {
        // bounded: one round per badge
        const rs = await must(supabase
          .from("rounds")
          .select("id,course,played_at,course_par,rating,slope,handicap_index,course_handicap,gross_score,holes(hole_number,par,stroke_index,strokes,putts,fairway,penalties,sand)")
          .in("id", ids));
        (rs || []).forEach((r: any) => { rm[r.id] = { ...r, holes: (r.holes || []) as Hole[] }; });
      }
      return () => { if (alive) { setEarned(m); if (ids.length) setRoundsById(rm); } };
    });
    return () => { alive = false; };
  }, [user.id, refreshKey, rounds, again, runLoad]);

  const total = BADGES.length;
  const got = earned ? Object.keys(earned).length : 0;

  return (
    <div id="achievements-wall" style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 10 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 3 }}>
        <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, fontWeight: 800 }}>Achievements</div>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.gold }}>{earned == null ? "…" : `${got} of ${total}`}</div>
      </div>
      <div style={{ fontSize: 11.5, color: C.sage, marginBottom: 12 }}>Tap a badge to see the round that earned it.</div>
      <LoadNotice state={ls} what="your badges" onRetry={() => setAgain((n) => n + 1)} />

      {(() => {
        const rp = rounds?.length ?? 0;
        const next = MILESTONES.find((t) => rp < t);
        if (!next) return null;
        const pct = Math.min(100, Math.round((100 * rp) / next));
        return (
          <div style={{ background: "#0e3a2c", border: `1px solid ${C.borderGreen}`, borderRadius: 12, padding: "11px 13px", marginBottom: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 7 }}>
              <div style={{ color: C.sage, fontSize: 11.5 }}>Next up · <b style={{ color: C.cream, fontWeight: 800 }}>{next} rounds played</b></div>
              <div style={{ color: C.gold, fontSize: 11, fontWeight: 800 }}>{rp} / {next}</div>
            </div>
            <div style={{ height: 7, borderRadius: 6, background: "rgba(0,0,0,.28)", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${pct}%`, background: `linear-gradient(90deg, ${C.gold}, #E7C860)`, borderRadius: 6 }} />
            </div>
          </div>
        );
      })()}

      {CAT_ORDER.map((cat) => {
        const defs = BADGES.filter((b) => b.category === cat);
        if (!defs.length) return null;
        const openDefInCat = defs.find((d) => d.key === open && earned?.[d.key]);
        return (
          <div key={cat} style={{ marginTop: 14 }}>
            <Eyebrow>{CAT_LABEL[cat]}</Eyebrow>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: 12, alignItems: "start" }}>
              {visibleWallBadges(defs, earned).map((b) => {
                const e = earned?.[b.key];
                const on = !!e;
                const tc = TIER_COLOR[b.tier];
                const best = on ? fmtBest(b.key, e!.best_value) : null;
                const showCount = on && b.kind === "count" && (e!.count || 0) > 1;
                const isOpen = open === b.key && on;
                return (
                  <button key={b.key} onClick={() => on && setOpen(isOpen ? null : b.key)} title={b.desc}
                    style={{ minHeight: 24, textAlign: "center", opacity: on ? 1 : 0.4, background: "transparent",
                      border: "none", padding: 0, cursor: on ? "pointer" : "default",
                      // A <button> vertically centres its content, and grid stretches every cell to the
                      // tallest in its row — so a badge with only a label sat lower than one that also
                      // shows a count and a best value. Explicit top-aligned column pins the circles.
                      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start" }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: "50%", flexShrink: 0,
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22,
                      background: on ? "radial-gradient(circle at 50% 32%, #20624a, #0e3a2c)" : "#20463a",
                      border: `2px solid ${on ? tc : C.borderGreen}`,
                      boxShadow: isOpen ? `0 0 0 3px ${tc}66` : on && b.tier !== "common" ? `0 0 12px -4px ${tc}` : "none",
                      filter: on ? "none" : "grayscale(1)", position: "relative",
                    }}>
                      <span>{on ? b.icon : "🔒"}</span>
                      {showCount && (
                        <span style={{ position: "absolute", right: -4, top: -4, minWidth: 18, height: 18, padding: "0 4px", borderRadius: 8, background: C.gold, color: "#1c1c15", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", border: "1.5px solid #10402f" }}>{"×"}{e!.count}</span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: C.cream, marginTop: 6, lineHeight: 1.25, fontWeight: on ? 700 : 500 }}>{b.label}</div>
                    {best != null && <div style={{ fontSize: 11, color: C.gold, fontWeight: 800, marginTop: 1 }}>{best}</div>}
                  </button>
                );
              })}
            </div>

            {openDefInCat && (() => {
              const e = earned![openDefInCat.key];
              const rnd = e.best_round_id ? roundsById[e.best_round_id] : null;
              const ev = rnd ? badgeEvidence(openDefInCat.key, rnd) : null;
              const evHoles = ev?.holes && rnd ? rnd.holes.filter((h) => ev.holes!.includes(h.hole_number)).sort((a, b) => a.hole_number - b.hole_number) : [];
              const repeat = openDefInCat.kind === "count" && (e.count || 0) > 1;
              return (
                <div style={{ marginTop: 12, background: "#0e3a2c", border: `1px solid ${C.borderGreen}`, borderRadius: 12, padding: "12px 14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                    <div style={{ color: C.cream, fontSize: 13.5, fontWeight: 800 }}>{openDefInCat.icon} {openDefInCat.label}</div>
                    <button onClick={() => setOpen(null)} style={{ background: "transparent", border: "none", color: C.sage, fontSize: 16, cursor: "pointer", lineHeight: 1 }}>{"×"}</button>
                  </div>
                  <div style={{ color: C.sage, fontSize: 11.5, marginTop: 3, lineHeight: 1.5 }}>{openDefInCat.desc}</div>

                  {ev && <div style={{ color: C.cream, fontSize: 12.5, marginTop: 9, fontWeight: 500 }}>{ev.text}</div>}

                  {evHoles.length > 0 && (
                    <div style={{ display: "flex", gap: 8, marginTop: 9, overflowX: "auto", paddingBottom: 2 }}>
                      {evHoles.map((h) => <HoleChip key={h.hole_number} h={h} />)}
                    </div>
                  )}

                  {rnd && (
                    <div style={{ color: C.gold, fontSize: 11, marginTop: 10, fontWeight: 700 }}>
                      {repeat ? "Most recently at " : "At "}{rnd.course}{rnd.played_at ? ` · ${fmtDate(rnd.played_at)}` : ""}
                      {repeat ? ` · earned ${e.count}×` : ""}
                    </div>
                  )}
                  {/* The separate "First birdie" tile is hidden once there are several (see
                      visibleWallBadges). The date must not vanish with it — first_earned_at is
                      stored on every badge row, so the count badge carries the memory. */}
                  {repeat && FIRST_SUPERSEDED_BY_INV[openDefInCat.key] && e.first_earned_at && (
                    <div style={{ color: C.sage, fontSize: 11, marginTop: 4 }}>
                      First on {fmtDate(e.first_earned_at)}.
                    </div>
                  )}
                  {!rnd && <div style={{ color: C.sage, fontSize: 11, marginTop: 10 }}>Earned {fmtDate(e.first_earned_at)}.</div>}
                </div>
              );
            })()}
          </div>
        );
      })}
    </div>
  );
}

// Compact dashboard teaser (Variant B): a peek row of recent badges + an earned
// count, tapping through to the full wall (which leads with "next up" progress).
export function AchievementsTeaser({ userId, onViewAll }: { userId: string; onViewAll: () => void }) {
  const [earned, setEarned] = useState<{ badge_key: string; last_earned_at: string }[] | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      // bounded: one member's badges (a few dozen kinds at most)
      const data = await readOr(supabase.from("member_badges").select("badge_key,last_earned_at").eq("user_id", userId), "Couldn't load your badges", null);
      if (alive && data) setEarned(data as any);
    })();
    return () => { alive = false; };
  }, [userId]);

  if (!earned || earned.length === 0) return null;
  const total = BADGES.length;
  const strip = earned
    .map((e) => ({ e, def: BADGE_BY_KEY[e.badge_key] }))
    .filter((x) => x.def)
    .sort((a, b) => (TIER_RANK[a.def.tier] - TIER_RANK[b.def.tier]) || (b.e.last_earned_at || "").localeCompare(a.e.last_earned_at || ""))
    .slice(0, 6);

  return (
    <button onClick={onViewAll} style={{ display: "block", width: "100%", textAlign: "left", background: C.greenLight, border: `1px solid ${C.borderGreen}`, borderRadius: 14, padding: 14, marginTop: 16, cursor: "pointer" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 16, fontWeight: 800, color: C.cream }}>Achievements</div>
        <div style={{ color: C.gold, fontSize: 12, fontWeight: 800 }}>View all →</div>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <div style={{ display: "flex", gap: 8, flex: 1, overflow: "hidden" }}>
          {strip.map((x, i) => (
            <div key={x.e.badge_key} style={{ flex: "none", width: 42, height: 42, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 21, background: "radial-gradient(circle at 50% 32%, #20624a, #0e3a2c)", border: `2px solid ${TIER_COLOR[x.def.tier]}`, opacity: i === strip.length - 1 && earned.length > strip.length ? 0.5 : 1 }}>{x.def.icon}</div>
          ))}
        </div>
        <div style={{ textAlign: "right", flex: "none" }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 800, color: C.cream, lineHeight: 1 }}>{earned.length}</div>
          <div style={{ color: C.sage, fontSize: 11 }}>of {total}</div>
        </div>
      </div>
    </button>
  );
}
