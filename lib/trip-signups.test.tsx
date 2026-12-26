/** 212.177 (owner, Dec 26 — the January trip): a Cup session made from a tee time takes its FIELD from the sign-ups —
 *  whoever is in, by team; maybes and the rest sit out; a non-roster "in" is ignored. */
import { ok, report } from "./screen-harness";
import { sessionField } from "@/components/competitions";
import type { CompetitionPlayer } from "@/lib/competition";

const p = (user_id: string, team_key: "A" | "B", display_name: string): CompetitionPlayer => ({ competition_id: "cup", user_id, team_key, display_name });
const roster = [p("amit", "A", "Amit"), p("jigar", "A", "Jigar"), p("vik", "A", "Vik"), p("neil", "A", "Neil"), p("sam", "A", "Sam R"), p("dev", "A", "Dev"),
  p("mo", "B", "Mo"), p("arun", "B", "Arun"), p("tej", "B", "Tej"), p("pat", "B", "Pat"), p("ken", "B", "Ken"), p("raj", "B", "Raj")];
const rs = (pairs: [string, string][]) => pairs.map(([user_id, choice]) => ({ user_id, choice }));

{
  const f = sessionField(roster, rs([["amit", "in"], ["jigar", "in"], ["vik", "in"], ["neil", "in"], ["sam", "out"], ["mo", "in"], ["arun", "in"], ["tej", "in"], ["pat", "in"], ["ken", "maybe"], ["outsider", "in"]]), null);
  ok(f.inA.map((x) => x.user_id).join() === "amit,jigar,vik,neil" && f.inB.map((x) => x.user_id).join() === "mo,arun,tej,pat", `the field is whoever is in, by team (${f.inA.length} v ${f.inB.length})`);
  ok(f.maybe.length === 1 && f.maybe[0].user_id === "ken", "a maybe is listed as a maybe");
  ok(f.out.map((x) => x.user_id).join() === "sam,dev,raj", "sitting out = roster members neither in nor maybe (an unanswered one counts as out)");
  ok(!JSON.stringify(f).includes("outsider"), "an RSVP from someone off the roster is ignored");
}
{
  const f = sessionField(roster, [], null);
  ok(f.inA.length === 0 && f.inB.length === 0 && f.out.length === 12, "no sign-ups yet: everyone is out, nothing is seeded");
}
{
  const f = sessionField(roster, rs(roster.map((x) => [x.user_id, "in"] as [string, string])), null);
  ok(f.inA.length === 6 && f.inB.length === 6 && f.out.length === 0, "everyone in: the whole roster, as before this release");
}
report("trip sign-ups");
