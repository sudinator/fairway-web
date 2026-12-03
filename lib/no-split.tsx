/**
 * 212.144 — GLOBAL DISPLAY STANDARD: no orphans, no split scores (owner, Dec 2: a result read "<name> 9&" with just the
 * "7" on the next line — "this isn't up to the standard of BNN … don't split a score or text when just a few characters
 * take a second line").
 *   1. A line that wraps keeps its top line full and ends on a phrase (212.145, owner): TEXT_WRAP_CSS (body{text-wrap:
 *      pretty}, inherited — app/globals.css and the design gallery carry the same rule) and, in the markup, noSplit()
 *      keeping the last two words together — never a stray word, digit or score alone on the last line.
 *   2. A score or result never breaks inside itself: noSplit() wraps each one ("9&7", "9 & 7", "3 up", "−4", "+12",
 *      "A/S", "T3", "3½") in a no-wrap span — it goes to the next line whole, with the text around it. The text itself is
 *      unchanged (copy, tests and screen readers read the same characters).
 * ci/check_no_split.mjs lays the gallery out at 320–430px and fails on a split score or a few-character last line.
 */
import * as React from "react";

import { SCORE_TOKEN, tailStart } from "./no-split-core";
export { TEXT_WRAP_CSS, SCORE_TOKEN, noSplitHtml, tailStart } from "./no-split-core";

/** 212.147: the held phrase is an inline-block, not white-space:nowrap — it moves to the next line whole when it fits
 *  there, and wraps inside itself only when it is wider than the whole column (a narrow tile on a 320px phone), so a
 *  held phrase can never run out of its column */
const TAIL_STYLE: React.CSSProperties = { display: "inline-block", maxWidth: "100%", overflowWrap: "normal" };   // normal: a cell's overflow-wrap:anywhere (for a long one-word nickname) must not chop the held phrase mid-word

/** text → nodes with every score token held together on one line */
function scores(s: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let at = 0, m: RegExpExecArray | null, k = 0;
  SCORE_TOKEN.lastIndex = 0;
  while ((m = SCORE_TOKEN.exec(s))) {
    if (m.index > at) out.push(s.slice(at, m.index));
    out.push(<span key={`${key}${k++}`} data-no-split style={{ whiteSpace: "nowrap" }}>{m[0]}</span>);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}

/** 212.145 (owner, Dec 2: "need 4½" and "about 3)." go to the second line together, never "4½" or "3)." alone): text
 *  → nodes where every score is held whole AND the last two words stay together, so a line that wraps ends on a
 *  phrase. The text is unchanged (copy, tests and screen readers read the same characters). */
export function noSplit(text: string | null | undefined, after?: React.ReactNode, pairMax = 12): React.ReactNode {
  const s = text ?? "";
  if (!s && after == null) return s;
  // with something to follow (a badge, " · 17–1") it rides with the last two words when they are short ("par streak
  // NEW"), otherwise the last word only — two long words plus the follower can be wider than a narrow column (212.146:
  // "Probir Dasgupta · 6 holes" ran off a 320px phone)
  let t = tailStart(s);
  if (after != null && (t < 0 || s.length - t > pairMax)) {
    const w = s.match(/[^\s/]+$/); t = w ? s.length - w[0].length : s.length;
    // never cut a score that ends the text ("won 9 & 7"): pull back to its start, as tailStart does
    SCORE_TOKEN.lastIndex = 0; let m: RegExpExecArray | null;
    while ((m = SCORE_TOKEN.exec(s))) if (m.index < t && m.index + m[0].length > t) t = m.index;
  }
  const head = t > 0 ? s.slice(0, t) : t === 0 ? "" : s, tail = t >= 0 ? s.slice(t) : "";
  // 212.147: a player-named team ("Sud/Rao/Das/Parikh") may break after a "/" between letters (not "12/3", "9/9")
  // before its held tail — browsers don't
  // a break opportunity after a "/" between letters — a player-named team ("Sud/Rao/Das/Parikh") may wrap there, in
  // the held tail too (it only wraps inside itself when the whole column is narrower than it, e.g. a table on a 320px
  // phone) — unless its last name is 4 letters or fewer ("Patel/Lee"), which would be left alone on a line
  const slashes = (nodes: React.ReactNode[], key: string): React.ReactNode[] => nodes.flatMap((n, i): React.ReactNode[] => typeof n === "string" && /\p{L}\/\p{L}/u.test(n) ? n.split(/(?<=\p{L})\/(?=\p{L})/u).flatMap((x, j, a): React.ReactNode[] => j < a.length - 1 ? [x + "/", <wbr key={`${key}${i}-${j}`} />] : [x]) : [n]);
  const out = slashes(scores(head, "h"), "wh");
  if (/\p{L}\/$/u.test(head) && tail) out.push(<wbr key="wt" />);   // "Sud/Rao/" | "Das/Parikh"
  if (tail || after != null) out.push(<span key="tail" data-no-split-tail style={TAIL_STYLE}>{/\/[^/]{1,4}$/.test(tail) ? scores(tail, "t") : slashes(scores(tail, "t"), "wt")}{after}</span>);
  if (out.length === 1 && typeof out[0] === "string") return out[0];
  return <>{out}</>;
}
