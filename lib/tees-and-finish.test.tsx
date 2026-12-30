/** 212.206 (owner, Dec 29): tee lists grouped and ranked, the course editor's tees, the End game popup's rows, the screen kept on. */
import { renderScreen, ok, report } from "./screen-harness";
import * as React from "react"; import { act } from "react";
import { teeGroups, teeYards, isWomensTee, teeBaseName, teeNameFor, dropPosition } from "@/lib/tee-order";
import { groupFinishGaps, holeRanges } from "@/lib/finish-gaps";
import { TeeButtons, TeeOptions } from "@/components/tee-picker";
import { CourseForm } from "@/components/manage/courses";
import { ConfirmHost } from "@/components/confirm";
import { useKeepAwake } from "@/lib/keep-awake";
import type { Course } from "@/lib/courses";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const y = (n: number) => Array(18).fill(n), order = (ts: any[]) => teeGroups(ts).map((g) => `${g.key}:${g.rows.map((r) => `${r.tee.name}@${r.i}`).join(",")}`).join(" | ");
// saved in a jumbled order; positions must survive
const tees = [{ name: "Red (W)", rating: 70.8, slope: 126, yardages: y(290) }, { name: "White", rating: 70.1, slope: 129, yardages: y(338) }, { name: "Black", rating: 74.6, slope: 142, yardages: y(389) }, { name: "White (W)", rating: 75.4, slope: 138, yardages: y(338) }, { name: "Blue", rating: 72.3, slope: 137, yardages: y(363) }];
ok(order(tees) === "men:Black@2,Blue@4,White@1 | women:White (W)@3,Red (W)@0", `by rating, in two groups, each with its own position (${order(tees)})`);
ok(order([{ name: "A", rating: 0, slope: 120 }, { name: "B", rating: 71, slope: 118 }, { name: "C", rating: 69, slope: 130 }]) === "men:C@2,A@0,B@1", "one tee without a rating: the whole group goes by slope");
ok(order([{ name: "A", rating: 0, slope: 0, yardages: y(300) }, { name: "B", rating: 71, slope: 118, yardages: y(350) }, { name: "C", rating: 75, slope: 140, yardages: y(320) }]) === "men:B@1,C@2,A@0", "one without a slope either: by yardage");
ok(order([{ name: "A", rating: 71, slope: 120 }, { name: "B", rating: 71, slope: 125 }, { name: "C", rating: 71, slope: 125, yardages: y(300) }]) === "men:C@2,B@1,A@0", "a tie goes to slope, then yardage");
ok(teeGroups([]).length === 0 && teeGroups(null).length === 0, "no tees: nothing");
ok(isWomensTee("Red (W)") && isWomensTee("Red (w) ") && !isWomensTee("White") && !isWomensTee("(W) Red") && teeBaseName("Red (W)") === "Red" && teeNameFor("Red", true) === "Red (W)" && teeNameFor("Red", false) === "Red", "women's tees by the (W) after the name");
const ty = teeYards([...Array(9).fill(400), ...Array(8).fill(300), null], 18); ok(ty.out === 3600 && ty.in === 2400 && ty.total === 6000 && ty.blanks === 1, "OUT, IN, TOTAL, and one hole blank");
ok(JSON.stringify(dropPosition({ 0: "a", 1: "b", 2: "c" }, 1)) === '{"0":"a","1":"c"}', "a deleted tee's typed rating goes with it");
ok(holeRanges([10, 11, 12, 13]) === "10–13" && holeRanges([4, 7, 12, 13, 14]) === "4, 7 and 12–14" && holeRanges([3, 4]) === "3 and 4" && holeRanges([5]) === "5", "holes as runs");
const gap = (name: string, o: object = {}) => ({ name, noScores: false, missScores: [], missPutts: [], missFw: [], ...o });
const gg = groupFinishGaps([gap("Neil", { noScores: true }), gap("Amit", { missPutts: [14, 15, 16] }), gap("Mo", { noScores: true }), gap("Raj", { missPutts: [14, 15, 16] })]);
ok(gg.length === 2 && gg[0].names.join() === "Amit,Raj" && gg[0].text === "putts on 14–16" && gg[1].names.join() === "Neil,Mo", `players missing the same share a row (${JSON.stringify(gg)})`);

const type = async (el: Element | null, v: string) => { const i = el as HTMLInputElement; await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); }); };
const tap = async (el: Element | null | undefined) => { if (!el) throw new Error("nothing to tap"); await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await Promise.resolve(); }); };
(async () => {
  let picked = -1; const b = renderScreen(<TeeButtons tees={tees} value={4} onPick={(i) => { picked = i; }} />);
  const txt = b.el.textContent || ""; ok(txt.indexOf("Black") < txt.indexOf("Blue") && txt.indexOf("WOMEN’S") > txt.indexOf("Blue") && !txt.includes("(W)"), "the picker: two groups, hardest first, no (W) under the heading");
  ok(b.el.querySelector('[aria-pressed="true"]')?.textContent?.startsWith("Blue") === true, "the chosen tee is the one at that position"); await tap(b.el.querySelector('[data-tee-group="women"] button')); ok(picked === 3, `picking the women's White gives its own position (${picked})`);
  const sel = renderScreen(<select defaultValue="1"><TeeOptions tees={tees} /></select>), opts = [...sel.el.querySelectorAll("option")] as HTMLOptionElement[];
  ok(sel.el.querySelectorAll("optgroup").length === 2 && opts.map((o) => o.value).join() === "2,4,1,3,0" && opts[3].textContent === "White (W) · 75.4/138", "a dropdown: same order, positions kept, full names"); ok((sel.el.querySelector("select") as HTMLSelectElement).value === "1", "the saved choice still points at White");

  // the course editor itself
  let saved: Course | null = null, put: ((c: Course) => void) | null = null;
  function Host() { const [c, setC] = React.useState<Course>({ id: "c", name: "Cedar Hollow", location: "", par: 72, tees, holes: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })) } as unknown as Course); saved = c; put = setC;
    return <><ConfirmHost /><CourseForm user={{ id: "u" }} activeGroupId="g" course={c} setCourse={setC} existingId={null} setProviderSource={() => {}} saving={false} setSaving={() => {}} err={null} setErr={() => {}} onCancel={() => {}} onSaved={() => {}} /></>; }
  const e = renderScreen(<Host />), q = (s: string) => e.el.querySelector(s) ?? document.querySelector(s);
  const cards = [...e.el.querySelectorAll("[data-tee-card]")].map((d) => d.getAttribute("data-tee-card")).join(); ok(cards === "2,4,1,3,0", `the editor lists them in order (${cards})`);
  ok((q('[data-tee-card="2"]')?.textContent || "").includes("OUT3,501IN3,501TOTAL7,002"), `OUT, IN and TOTAL on each tee (${q('[data-tee-card="2"]')?.textContent})`);
  await tap(q('[data-tee-edit="4"]')); ok(!!q("[data-tee-editor]") && (q("[data-tee-rating]") as HTMLInputElement).value === "72.3", "Edit opens that tee");
  await type(q('[data-yard="0"]'), "463"); ok((q('[data-yards="OUT"]')?.textContent) === "3,367" && q('[data-yards="TOTAL"]')?.textContent === "6,634", `the totals follow the typing (${q('[data-yards="OUT"]')?.textContent})`);
  await type(q("[data-tee-rating]"), "72."); ok((q("[data-tee-rating]") as HTMLInputElement).value === "72.", "a decimal point survives typing"); await type(q("[data-tee-rating]"), "72.9");
  await tap(q('[data-tee-whose="women"]')); ok(saved!.tees[4].name === "Blue (W)" && (q("[data-tee-name]") as HTMLInputElement).value === "Blue", "Women's marks the saved name, not the field"); await tap(q('[data-tee-whose="men"]'));
  await tap(q("[data-tee-done]")); ok(saved!.tees.map((t) => t.name).join() === "Red (W),White,Black,White (W),Blue" && saved!.tees[4].rating === 72.9, "the saved list keeps its order");
  // delete asks; No keeps it; Yes removes that one and nothing else, and the next tee keeps its own rating
  await tap(q('[data-tee-delete="1"]')); const dlg = document.body.textContent || ""; ok(dlg.includes("Delete the men’s White tees?") && dlg.includes("this can’t be undone"), "deleting asks, by name");
  const btnOf = (t: string) => [...document.querySelectorAll("button")].filter((x) => x.textContent === t && !x.hasAttribute("data-tee-delete")).pop();
  await tap(btnOf("Keep it")); ok(saved!.tees.length === 5, "Keep it keeps it");
  await tap(q('[data-tee-delete="1"]')); await tap(btnOf("Delete tee")); ok(saved!.tees.map((t) => t.name).join() === "Red (W),Black,White (W),Blue", `only that tee goes (${saved!.tees.map((t) => t.name).join()})`);
  await tap(q('[data-tee-edit="1"]')); ok((q("[data-tee-rating]") as HTMLInputElement).value === "74.6", "Black shows its own rating after White is deleted"); await tap(q("[data-tee-done]"));
  // a space can be typed in a women's name; and the rating shown is the tee's own even when the typed text is somebody else's
  await tap(q('[data-tee-edit="2"]')); await type(q("[data-tee-name]"), "White "); ok((q("[data-tee-name]") as HTMLInputElement).value === "White " && saved!.tees[2].name === "White  (W)", `a space can be typed (${JSON.stringify(saved!.tees[2].name)})`); await type(q("[data-tee-name]"), "White Gold"); ok(saved!.tees[2].name === "White Gold (W)", "White Gold (W)"); await tap(q("[data-tee-done]"));
  await act(async () => { put!({ ...saved!, tees: saved!.tees.slice(1) }); }); await tap(q('[data-tee-edit="0"]')); ok((q("[data-tee-rating]") as HTMLInputElement).value === "74.6", `after a restored draft each tee shows its own rating (${(q("[data-tee-rating]") as HTMLInputElement).value})`); await tap(q("[data-tee-done]"));
  await tap(q("[data-tee-add]")); ok(!!q("[data-tee-editor]") && saved!.tees.length === 4, "a new tee opens ready to fill in");

  // the screen stays on
  let held = 0, asked = 0; Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => { asked++; held++; return { release: async () => { held--; } }; } } });
  function Awake({ on }: { on: boolean }) { useKeepAwake(on); return null; }
  function Sw() { const [on, set] = React.useState(false); return <><button data-sw onClick={() => set((v) => !v)} /><Awake on={on} /></>; }
  const w = renderScreen(<Sw />), sw = w.el.querySelector("[data-sw]"); ok(asked === 0, "nothing is asked for when nobody is scoring");
  await tap(sw); ok(held === 1, "scoring: the screen is held on"); await act(async () => { document.dispatchEvent(new Event("pointerdown")); }); ok(asked === 1, "a touch doesn't ask twice"); await tap(sw); ok(held === 0, "done: let go");
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => { throw new Error("low power"); } } }); await tap(sw); ok(true, "a refusal is quiet");
  report("tees, finish popup, screen on (212.206)"); process.exit(process.exitCode || 0);
})().catch((err) => { console.error(err); process.exit(1); });
