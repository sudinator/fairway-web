// 212.144 — the React-free half of lib/no-split (the email and server code import this; the app imports lib/no-split)
/** the rule, verbatim in app/globals.css (the guard checks) — inputs keep normal wrapping while typing. Set on BODY and
 *  inherited, never on "*": the text-wrap shorthand also sets text-wrap-mode, and on every element it would undo a
 *  parent's white-space:nowrap for its children (212.144 shipped "*{text-wrap:balance}", which did exactly that). */
export const TEXT_WRAP_CSS = "body{text-wrap:pretty}input,textarea,[contenteditable]{text-wrap:wrap}";

// a score or result token: "1–1" / "17–1" / "4½–3½" / "2½–½" / "1½ – ½" (212.146), "9&7" / "9 & 7", "3 up" / "2 UP" / "1 dn", "+12" / "−4" / "-4" (not "par-3"), "A/S", "T3", "3½" / "½"
export const SCORE_TOKEN = /(?:\d+½?|½)\s*–\s*(?:\d+½?|½)|\d+\s*&\s*\d+|\d+½?\s+(?:up|UP|Up|dn|DN|down)\b|(?<![\p{L}\d])[+−-]\d+(?:\.\d+)?|\bA\/S\b|\bT\d+\b|\d*½/gu;

/** where the last line's phrase starts: the second-to-last word (words split on spaces and "/"), pulled back to the start
 *  of a score that straddles it — or -1 when the text has fewer than three words or the phrase is too long to hold
 *  together on a narrow phone (TAIL_MAX characters) */
const TAIL_MAX = 20;
export function tailStart(s: string, score: RegExp = SCORE_TOKEN): number {
  const starts: number[] = [];
  const re = /[^\s/]+/g; let w: RegExpExecArray | null;
  while ((w = re.exec(s))) starts.push(w.index);
  if (starts.length < 3) return -1;
  let at = starts[starts.length - 2];
  score.lastIndex = 0; let m: RegExpExecArray | null;
  while ((m = score.exec(s))) if (m.index < at && m.index + m[0].length > at) at = m.index;
  return s.length - at > TAIL_MAX ? -1 : at;
}

/** the same for an email's HTML: ESCAPED TEXT in (never markup — attributes would be touched), HTML out. Email clients
 *  ignore text-wrap but honour white-space. */
const SCORE_TOKEN_HTML = new RegExp(String.raw`\d+\s*&amp;\s*\d+|` + SCORE_TOKEN.source, "gu");
export function noSplitHtml(escapedText: string): string {
  const keep = (x: string) => x.replace(SCORE_TOKEN_HTML, (t) => `<span style="white-space:nowrap">${t}</span>`);
  // 212.145: and the last two words ride together (scores already held whole inside them)
  const at = tailStart(escapedText, SCORE_TOKEN_HTML);
  if (at < 0) return keep(escapedText).replace(/(<span style="white-space:nowrap">[^<]*<\/span>)|(?<=\p{L})\/(?=\p{L})/gu, (m, held) => held ? held : "/<wbr>");
  // 212.147: the head may break after a "/" between letters (a player-named team) — never inside a held score ("A/S"),
  // never in "12/3" or "9/9"
  const head = keep(escapedText.slice(0, at)).replace(/(<span style="white-space:nowrap">[^<]*<\/span>)|(?<=\p{L})\/(?=\p{L})/gu, (m, held) => held ? held : "/<wbr>");
  return head + (/\p{L}\/$/u.test(escapedText.slice(0, at)) ? "<wbr>" : "") + `<span style="white-space:nowrap">${keep(escapedText.slice(at))}</span>`;
}
