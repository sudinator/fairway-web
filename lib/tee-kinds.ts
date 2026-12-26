// lib/tee-kinds.ts — 212.179 (owner, Dec 26): tee time TYPES are the club's own ("Scheduled, Major, Friendly doesn't
// always apply … customizable for each club, done by the admin"). groups.tee_kinds holds [{k, label, color, is_default}];
// null means the built-in three, with "Club game" as the default. A tee time keeps its key (tee_times.kind); the label
// is looked up, so renaming a type renames it everywhere. Mirrors the checks in set_group_tee_kinds (0260).

export type TeeKindColor = "green" | "amber" | "blue" | "gold" | "rose" | "slate";
export type TeeKind = { k: string; label: string; color: TeeKindColor; is_default: boolean };

/** Badge pairs: light background, dark text — readable on the green cards and on cream. */
export const KIND_COLORS: Record<TeeKindColor, { bg: string; fg: string; name: string }> = {
  green: { bg: "#E6F0EA", fg: "#0E3B2E", name: "Green" },
  amber: { bg: "#F6E3C4", fg: "#8A5A12", name: "Amber" },
  blue:  { bg: "#E7EEF7", fg: "#2E5AB8", name: "Blue" },
  gold:  { bg: "#F6D98A", fg: "#5A3A10", name: "Gold" },
  rose:  { bg: "#F7DEDB", fg: "#8F2A20", name: "Rose" },
  slate: { bg: "#E4E8EA", fg: "#3A4A52", name: "Slate" },
};
export const KIND_COLOR_KEYS = Object.keys(KIND_COLORS) as TeeKindColor[];
export const MAX_KINDS = 6;

export const DEFAULT_KINDS: TeeKind[] = [
  { k: "scheduled", label: "Club game", color: "green", is_default: true },
  { k: "major", label: "Major", color: "amber", is_default: false },
  { k: "friendly", label: "Friendly", color: "blue", is_default: false },
];

const isColor = (c: unknown): c is TeeKindColor => typeof c === "string" && c in KIND_COLORS;

/** The club's types from the stored value; anything malformed falls back to the built-in three. */
export function kindsFor(raw: unknown): TeeKind[] {
  if (!Array.isArray(raw) || !raw.length) return DEFAULT_KINDS;
  const out: TeeKind[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") return DEFAULT_KINDS;
    const o = x as Record<string, unknown>;
    if (typeof o.k !== "string" || typeof o.label !== "string" || !isColor(o.color)) return DEFAULT_KINDS;
    out.push({ k: o.k, label: o.label, color: o.color, is_default: !!o.is_default });
  }
  if (out.filter((k) => k.is_default).length !== 1) return DEFAULT_KINDS;
  return out;
}

export const defaultKind = (kinds: TeeKind[]): TeeKind => kinds.find((k) => k.is_default) || kinds[0];

/** The type for a tee time's key: the club's type with that key, or a plain badge for a key the club no longer lists. */
export function kindOf(kinds: TeeKind[], k: string | null | undefined): TeeKind & { bg: string; fg: string } {
  const key = k || "scheduled";
  // a key the club no longer lists keeps a plain badge — 'scheduled' as "Club game", never relabelled as today's default
  const found = kinds.find((x) => x.k === key) || (key === "scheduled" ? DEFAULT_KINDS[0] : null) || { k: key, label: key.charAt(0).toUpperCase() + key.slice(1), color: "slate" as TeeKindColor, is_default: false };
  return { ...found, ...KIND_COLORS[found.color] };
}

/** A key for a new type from its label: "Saturday game" → "saturday-game"; unique among the others. */
export function keyFor(label: string, taken: string[]): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20) || "type";
  let key = base, n = 2;
  while (taken.includes(key)) key = `${base.slice(0, 18)}-${n++}`;
  return key;
}

/** What the server will refuse, in the admin's words. inUse: keys that upcoming tee times of the club use. */
export function validateKinds(kinds: TeeKind[], inUse: string[]): string[] {
  const problems: string[] = [];
  if (kinds.length < 1) problems.push("Keep at least one type.");
  if (kinds.length > MAX_KINDS) problems.push(`At most ${MAX_KINDS} types.`);
  const keys = kinds.map((k) => k.k);
  if (new Set(keys).size !== keys.length) problems.push("Two types have the same key.");
  for (const k of kinds) {
    if (!/^[a-z0-9_-]{1,24}$/.test(k.k)) problems.push(`Bad key "${k.k}".`);
    if (!k.label.trim() || k.label.length > 24) problems.push(`"${k.label || "(blank)"}": a label is 1 to 24 characters.`);
    if (!isColor(k.color)) problems.push(`"${k.label}": unknown colour.`);
  }
  if (kinds.filter((k) => k.is_default).length !== 1) problems.push("Exactly one type is the default.");
  const missing = inUse.filter((u) => !keys.includes(u));
  if (missing.length) problems.push(`Upcoming tee times use ${missing.map((m) => `"${m}"`).join(", ")} — change them before removing the type.`);
  return problems;
}
