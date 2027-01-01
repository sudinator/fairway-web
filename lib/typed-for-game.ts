/** Is an index the organizer typed a choice for this game? Not when it is what the club has. (212.209; its own file: no imports) */
export const typedForGame = (index: number | null, club: number | null | undefined) => index != null && (club == null || Math.abs(index - club) >= 0.05);
/** What somebody types for a handicap: "12.3", a plus handicap as "+1.2" or "-1.2" (stored below zero); null = blank; NaN = not a number. */
export const parseIndex = (raw: string): number | null => { const t = raw.trim(); if (!t) return null; if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN; const n = parseFloat(t.replace(/^[+-]/, "")); return /^[+-]/.test(t) && n ? -n : n; };
export const typingIndex = /^[+-]?\d*\.?\d*$/;
