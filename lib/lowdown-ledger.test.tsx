/** 212.188 (owner, Dec 27) — a Lowdown match's ledger (both teams hole by hole, who won the hole, the running state) and
 *  a Lowdown's groups set apart from its teams (who rides together ≠ who scores together). */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { lowdownResults } from "@/lib/lowdown";
import { ledgerRows, leadText, LowdownMatchLedger } from "@/components/game/lowdown-ledger";
import { LowdownView } from "@/components/game/lowdown-view";
import { GroupsBuilder } from "@/components/game/scorecard-views";
import { act } from "react";
import type { Game, Player } from "@/lib/game-types";

const holes = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 }));
const P = (id: string, scores: (number | null)[], team: string | null = null, g: number | null = null) =>
  ({ id, user_id: id, display_name: id.toUpperCase(), course_handicap: 0, course_handicap_source: "manual", scores, team, tee_group: g, no_show: false, putts: [], fairways: [] }) as unknown as Player;
// a 2 v 2 Lowdown match, best 1: Red (a, b) v Blue (c, d), three holes played
const game = { id: "g", game_type: "lowdown", course_par: 72, allowance_pct: 100, pairings: [], holes_meta: holes(3), lowdown_count: 1, lowdown_mode: "match", lowdown_rotation: true,
  teams: [{ key: "A", name: "Red" }, { key: "B", name: "Blue" }], foursomes: [{ id: "m1", name: "Match 1", a: ["a", "b"], b: ["c", "d"] }] } as unknown as Game;
const ps = [P("a", [4, 5, 4], "A", 1), P("b", [3, 6, 5], "A", 1), P("c", [5, 4, 4], "B", 1), P("d", [5, 5, 4], "B", 1)];
const r = lowdownResults(game as never, ps as never);
const m = r.matches[0], a = r.cards.find((c) => c.key === m.a)!, b = r.cards.find((c) => c.key === m.b)!;
const rows = ledgerRows(a, b, m, holes(3));
// hole 1: Red best 3 (b) v Blue best 5 → Red wins, 1 UP; hole 2: Red 5 (a) v Blue 4 (c) → Blue wins, AS; hole 3: 4 v 4 → halved, AS
ok(rows.length === 3 && rows[0].won === 1 && rows[0].lead === 1 && rows[1].won === -1 && rows[1].lead === 0 && rows[2].won === 0 && rows[2].lead === 0, `hole results and the running lead (got ${JSON.stringify(rows.map((x) => [x.won, x.lead]))})`);
ok(rows[0].a.find((x) => x.key === "b")!.counted && !rows[0].a.find((x) => x.key === "a")!.counted && rows[0].b.find((x) => x.key === "c")!.net === 5, "each member's net, the counted one marked");
ok(leadText(0) === "AS" && leadText(2) === "2 UP" && leadText(-1) === "1 UP", "the state text");
// a shotgun start on 2 (212.149): the rows read 2, 3, 1 and "who won" follows play — hole 2 first (Blue wins → 1 UP Blue), 3 halved, then 1 (Red wins → AS)
const sg = ps.map((p) => ({ ...p, start_hole: 2 })) as Player[];
const rs = lowdownResults(game as never, sg as never);
const sm = rs.matches[0], sa = rs.cards.find((c) => c.key === sm.a)!, sb = rs.cards.find((c) => c.key === sm.b)!;
const srows = ledgerRows(sa, sb, sm, holes(3));
ok(srows.map((x) => x.n).join() === "2,3,1" && srows[0].won === -1 && srows[0].lead === -1 && srows[1].won === 0 && srows[1].lead === -1 && srows[2].won === 1 && srows[2].lead === 0, `a shotgun start on 2 reads in play order with the right hole winners (got ${JSON.stringify(srows.map((x) => [x.n, x.won, x.lead]))})`);
const html = renderToStaticMarkup(<LowdownMatchLedger a={a} b={b} match={m} holes={holes(3)} nameOf={(k) => k.toUpperCase()} />);
ok((html.match(/data-ledger-hole=/g) || []).length === 3 && (html.match(/data-ledger-member=/g) || []).length === 4 && html.includes('data-ledger-won="a"') && html.includes('data-ledger-won="b"') && html.includes('data-ledger-won="halved"'), "the ledger: three holes, four members, who won each");
ok((html.match(/data-counted/g) || []).length === 6, `the counted nets are highlighted — one a side per hole (got ${(html.match(/data-counted/g) || []).length})`);

(async () => {
  // the board: tap a match → the ledger, both teams; a team's card is one tap further
  const t = renderScreen(<LowdownView game={game} players={ps} user={{ id: "a" }} />);
  ok(!!t.el.querySelector("[data-lowdown-match]") && !t.el.querySelector("[data-lowdown-ledger]"), "the board lists the match");
  await act(async () => { (t.el.querySelector("[data-lowdown-match-open]") as HTMLElement).click(); });
  ok(!!t.el.querySelector("[data-lowdown-match-ledger]") && !!t.el.querySelector("[data-lowdown-ledger-table]") && (t.el.textContent || "").includes("Red v Blue"), "tapping the match opens its ledger");
  await act(async () => { (t.el.querySelector('[data-lowdown-open-card="' + b.key + '"]') as HTMLElement).click(); });
  ok(!!t.el.querySelector("[data-lowdown-team-card]") && (t.el.textContent || "").includes("Blue"), "the other team's card is one tap further");

  // the groups builder: a Lowdown's units are its players, not its teams — any 2–4 mix
  const moves: [string, number | null][] = [];
  const g = renderScreen(<GroupsBuilder game={game} players={ps} onSetTeeGroup={async (p, grp) => { moves.push([p.display_name, grp]); }} onSetUnitGroup={async () => {}} onRandomize={async () => {}} canRandomize />);
  const units = [...g.el.querySelectorAll("[data-unit-name], [data-groups-unit]")];
  ok((g.el.textContent || "").includes("Who tees off together") && (g.el.textContent || "").includes("needn't follow the teams"), "a Lowdown's groups are free, and the builder says so");
  ok(units.length === 4 || (g.el.textContent || "").split(" v ").length === 1, "four single units — the teams are not the units");
  report("lowdown ledger + free groups (212.188)");
})();
