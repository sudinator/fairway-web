/** 212.179 (owner, Dec 26): tee time types are the club's own (Club game default, Major, Friendly to start; up to six,
 *  one default, admin-edited); invite-only tee times pick people from an alphabetical avatar list. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ok, report } from "./screen-harness";
import { DEFAULT_KINDS, defaultKind, keyFor, kindOf, kindsFor, validateKinds, type TeeKind } from "@/lib/tee-kinds";
import { MemberPicker } from "@/components/tee-times";

ok(DEFAULT_KINDS[0].k === "scheduled" && DEFAULT_KINDS[0].label === "Club game" && DEFAULT_KINDS[0].is_default && DEFAULT_KINDS.length === 3, "every club starts with Club game (default), Major, Friendly");
ok(kindsFor(null) === DEFAULT_KINDS && kindsFor([]) === DEFAULT_KINDS && kindsFor("x") === DEFAULT_KINDS, "nothing set → the built-in three");
ok(kindsFor([{ k: "a", label: "A", color: "green", is_default: false }]) === DEFAULT_KINDS, "a stored list with no default falls back");
ok(kindsFor([{ k: "a", label: "A", color: "pink", is_default: true }]) === DEFAULT_KINDS, "a stored list with an unknown colour falls back");
const club: TeeKind[] = [{ k: "trip", label: "Trip round", color: "gold", is_default: true }, { k: "scheduled", label: "Saturday game", color: "green", is_default: false }];
ok(kindsFor(club).length === 2 && defaultKind(club).k === "trip", "a club's own list is kept; the default is the marked one");
ok(kindOf(club, "scheduled").label === "Saturday game" && kindOf(club, "scheduled").bg === "#E6F0EA", "a tee time's key is looked up: renaming renames everywhere; the badge colours follow");
ok(kindOf(club, null).label === "Saturday game", "a tee time with no key is the scheduled key (the database default)");
ok(kindOf([club[0]], "scheduled").label === "Club game", "a 'scheduled' tee time whose club dropped that key still reads Club game, never today's default");
ok(kindOf(club, "major").label === "Major" && kindOf(club, "major").color === "slate", "a key the club no longer lists still shows a plain badge");
ok(kindOf(DEFAULT_KINDS, "scheduled").label === "Club game", "today's 'scheduled' tee times read as Club game");
ok(keyFor("Saturday game", []) === "saturday-game" && keyFor("Saturday game", ["saturday-game"]) === "saturday-game-2" && keyFor("!!!", []) === "type", "keys from labels, unique, never blank");

ok(validateKinds(club, []).length === 0, "a good list has no problems");
ok(validateKinds([], []).some((p) => p.startsWith("Keep at least one")), "at least one type");
ok(validateKinds([...club, ...club, ...club, ...club], []).some((p) => p.startsWith("At most 6")), "at most six");
ok(validateKinds(club.map((k) => ({ ...k, is_default: false })), []).some((p) => p.startsWith("Exactly one")), "exactly one default");
ok(validateKinds([club[0], { ...club[1], k: "trip" }], []).some((p) => p.includes("same key")), "unique keys");
ok(validateKinds([{ ...club[0], label: "" }], []).some((p) => p.includes("1 to 24")), "a label is required");
ok(validateKinds(club, ["friendly"]).some((p) => p.includes('"friendly"') && p.includes("change them before removing")), "a type upcoming tee times use can't be removed");

{ // the picker: alphabetical, avatar + name + tick; an already-invited member is shown locked
  const members = [{ id: "m", display_name: "Mo", avatar_url: null, handicap_index: 8 }, { id: "a", display_name: "amit", avatar_url: null, handicap_index: 10 }, { id: "j", display_name: "Jigar", avatar_url: null, handicap_index: 12 }];
  const html = renderToStaticMarkup(<MemberPicker members={members} picked={new Set(["j"])} locked={new Set(["m"])} onToggle={() => {}} onAll={() => {}} onNone={() => {}} />);
  const order = ["amit", "Jigar", "Mo"].map((n) => html.indexOf(`>${n}<`) >= 0 ? html.indexOf(`>${n}<`) : html.indexOf(n));
  ok(order[0] < order[1] && order[1] < order[2], "names in alphabetical order, case ignored");
  ok(html.includes('data-pick-member="j"') && html.includes('aria-checked="true"') && (html.match(/>✓</g) || []).length === 1, "the picked member has the tick");
  ok(html.includes("· invited") && html.includes('aria-disabled="true"'), "an already-invited member is locked and labelled");
  ok(html.includes("Select all") && html.includes("Clear"), "select all / clear");
}
report("tee kinds and invites");
