# Birdie Num Num — Display Rules

**Status:** authoritative for all visual work from v177.59 onward.
**Scope:** every `.tsx` under `components/` and `app/`.
**Relationship to APP_RULES.md:** APP_RULES #25 and #26 are the short, enforceable statements of
what is written here. This file is the long form — the reasoning, the worked examples, and the
audit procedure. Where they appear to disagree, APP_RULES wins and this file is the bug.

This document exists because the app was built screen by screen, and each screen quietly invented
its own dialect. As of v177.58 the measured state was:

| | Count |
|---|---|
| Distinct `borderRadius` values | **21** |
| Distinct `padding` strings | **161** |
| Distinct `fontSize` values | **20** |
| Distinct title treatments (size + weight + face) | **38** |
| Card recipes for one component (bg + radius + padding) | **31** |
| Buttons bypassing the `btn()` helper | **174 of 476** |
| Background hex literals outside the palette | **124 uses, 60 distinct values** |

None of these was a bug. Every one was reasonable in isolation. Together they are why the app does
not feel like one product.

---

## Part 1 — How to use this document

**Auditing a screen you did not write:** go to Part 7. It is a checklist you can run by hand in
about ten minutes, and it maps each check to the CI guard that automates it.

**Building something new:** read Parts 2 through 5. If your element is not covered by an existing
token, Part 6 tells you what to do instead of inventing a literal.

**Deciding whether a change is allowed:** Part 8 is the decision tree.

---

## Part 2 — Surface: cream or green

The palette has exactly two families. Which one a surface uses is decided by **what the surface
is**, not by how important it feels or where it sits in the component tree.

### Cream — three cases, and only three

**1 · Scorecards and score entry.**
The hole grid, per-hole cards, the hole-score sheet, the round scorecard table, the public live
card. Surface `C.card` (`#FFFDF6`); text `C.ink`; secondary `C.faint`; dividers `C.line`. A notice someone has to read: surface
`C.noticeBg` (`#FBF1D2`), text `C.ink`, border `C.gold` (212.206).

This is the paper-scorecard metaphor, and it is not decorative. Dark-on-light is measurably easier
for dense grids of numerals, and it is the only combination that survives direct sunlight on a
phone at the course — which is where this app is used. Paper scorecards are light for the same
reason.

Reference implementation: `components/game/scorecard-views.tsx`. Copy it rather than re-deriving it.

**2 · Editable fields.**
`inputStyle` in `components/ui.tsx` uses `C.cream` (`#F7F3E8`) — **not** `C.card`. A field should
read as a filled-in slot, not as a sheet of paper. One definition covers every field in the app;
do not set a field background at a call site.

**Field-style exceptions (owner, Oct 22 2026 — 212.9).** Every input, menu and text box uses `inputStyle`; ci/check_field_style.py fails the build on any other, except these two, each marked in the code with `data-field-exception` and named in the guard:
- **`score-picker`** — the score-entry number picker (`components/ui.tsx`, the hole score menu): compact and centred, white tile, dark text, cream when highlighted. Score entry is its own surface family; the owner reviewed it and kept it as is. **Don't flag it again.**
- **`date-overlay`** — the invisible native date input laid over the styled date button (`components/ui.tsx`): opacity 0, never seen; the visible button carries the style.
A field may adjust *layout* only — width, flex, alignment, margins, a compact size — never its background, text colour or border.

**3 · The outline of a pick control.**
An unselected choice chip is `background: transparent` with a `1.5px solid C.cream` border and a
`C.cream` label. Selected keeps its solid identity colour with `#0E241B` text.

Cream marks *tappable*. Colour marks *chosen*.

> **Never fill an unselected chip with cream.** It then outshines the selected one and the eye
> lands on the option the user did not pick. This was tested against three alternatives; the
> cream-fill version inverted the hierarchy on every screen it appeared on.

**4 · The phone's own dropdown, or our rows** (owner, Jan 1 2027, 212.224).
The phone draws a native dropdown itself: one line a choice, cut off in the closed box, and no layout of ours. Use one for
short names and numbers (a format, a player, a group, a tee, 2 v 2) and for long lists, where its scrolling and search by
letter help. When a choice needs two or more facts to tell it from the next (a tee time, a game, a round), use `PickRows`
(components/pick-rows.tsx): title, line, note; the chosen row has a gold border and a check.

### Green — everything else

Lists (rounds, games, courses, players), Money, Insights, Contests, Skins, nav, panels, sheets,
buttons, badges, and the frame *around* a score grid.

Surface `C.green` / `C.greenMid` / `C.greenLight`; text `C.cream`; secondary `C.sage`; dividers
`rgba(255,255,255,.08)` to `rgba(255,255,255,.12)`.

### A cream grid inside a green frame is correct

That is the scorecard, and it is the reference pattern — not a violation. The rule prohibits mixing
families **within one element**, not nesting one inside the other.

```
✅  <div background=C.green>            ← chrome frame
      <span background=C.card color=C.ink>4</span>   ← data cell
    </div>

❌  <div background=C.card color=C.cream>   ← cream on cream, washed out
❌  <div background=C.greenLight color=C.ink>  ← ink on green, washed out
```

---

## Part 3 — Text colour belongs to a surface, not to a meaning

This is the rule people get wrong most often, because a colour keeps its name after the surface
under it changes, and nothing in the code objects.

| Cream-surface only | Green-surface only |
|---|---|
| `C.ink` — primary text | `C.cream` — primary text |
| `C.faint` — secondary | `C.sage` — secondary |
| `C.line` — dividers | `rgba(255,255,255,.08–.12)` — dividers |
| `C.green` used **as text** | — |

`C.gold` is legal on either family, subject to Part 4.

### The worked example

The Games list showed a share code as `color: C.green` bold inside a `C.faint` subtitle, on a
`C.card` row. That measures **12.25:1** — excellent.

Move the row to `C.greenLight` and the same code measures **1.54:1**. Invisible. Nothing in the
code changed; the surface under it did.

### The method: preserve the relationship, not the hex

`C.green` was not doing "being green". It was doing **being the darkest thing in a light
subtitle**, so the code separated from the text around it. On a green row the same job is done by
the brightest thing in a sage subtitle — `C.cream` (**7.29:1**).

> When moving a surface between families, ask what each colour on it was *contrasting against*,
> then reproduce that contrast in the other family. Do not translate hexes one-for-one.

### Known cream-only text still in the tree

Safe today because their surfaces are cream. Each breaks the same way if its surface ever flips:

- `components/game/scoring-views.tsx` — skins totals (32px), per-hole results
- `components/game/leader-row.tsx` — leader points
- `components/manage.tsx` — stat values

---

## Part 4 — Gold means someone must act

Gold is the attention channel. It is **not** "good news", "verified", or "highlighted".

Approximately 51 surfaces already use it correctly: a `C.gold` border or an amber/red wash on a
dark surface. The end-game confirmation is the proof that the system works — maximum urgency, and
correctly rendered in dark red rather than shouting in gold.

### The test

> **If the user does nothing, is anything wrong?**
> No → `C.sage` metadata. Yes → gold.

### Applied at 177.59

| Label | Before | After | Why |
|---|---|---|---|
| `· vetted ★` | `C.gold` | `C.sage` | Reassurance. Nothing to do. Also 2.38:1 on `C.card` — a contrast failure, not just a semantic one |
| `★` toggle (vetted state) | `C.gold` | `C.sage` | Must match the label it controls |
| `· ✓ in your library` | `C.gold` | `C.sage` | Same family as vetted |
| `· ⚑ corrected` | `C.sage` | *(unchanged)* | Already correct |
| `· club edit pending review` | `C.gold` | *(unchanged)* | An admin genuinely has to review it |

### Attention never earns a cream surface

Cream reads as special only while it stays rare. The app is roughly 80% green by surface count,
which is exactly why the scorecard stands out. Spend cream on alerts and you lose the contrast that
makes it work — and cream would then compete with gold and win nothing.

---

- `C.cell` (#FBFAF4) — the scorecard cell surface, a shade off `C.card` so an editable cell
  reads as a field. Added at 178.0; it had been a literal in three places, which is how a
  colour drifts: one gets adjusted and the others silently disagree.

### C.cellChip (186.2)
`#F4F0E1` — a quiet chip sitting on a scorecard cell. Currently the Stableford points box, which is
deliberately NEUTRAL: points are always scored off the course handicap and the orange circle in the
same cell already says so. Tinting the box with the basis hue bought nothing and cost a fourth colour
value, because 11px text needs 4.5:1 where a 6px dot needs 3.0.

## Part 5 — The scales

Five scales. Nothing outside them.

### Radius — 6 values

`999` pill · `14` sheet / large card · `12` card · `10` control · `8` compact control · `6` inline tag

**Corrected at 177.67.** This file originally specified `{999, 12, 10, 6}` — four values chosen
before anything was measured. The app had 20 values across 584 uses, but five already covered 78%.
Enforcing the four-value scale would have changed 278 sites, most of them AWAY from values the app
was already using consistently. The six above are what the code does, with the strays snapped to
their nearest neighbour (108 sites, none moving more than 4px). `r20` and `r24` were swept to 14.

**Pill radius is `999`, never `99`.** CSS clamps a radius to half the box, so both render
identically on a small dot — but two spellings of one intent means the guard needs a permanent
exception and the next person copies whichever they saw first.

### Type

**Weight: 500 body / 700 emphasis / 800 title**, with 500 set as a base on `body`.

1,098 pieces of text declared a `fontSize` and no `fontWeight`, inheriting the browser default of
400. Only 11 explicit 400s existed, so this is one CSS rule rather than a migration. 500 rather
than 400 because light strokes optically thin out on a dark background. 800 is kept for titles
rather than stepping to 700: the app uses it 457 times and it is what makes a title hold against
the green.

Avoid intermediate weights such as 650 — valid CSS, but they only interpolate on a variable font
and snap to 600 or 700 against a static face, so the tier is unpredictable across devices.

**Size: a seven-step scale (212.123).** `11` caption · `12` meta · `13` row and body · `14` figure · `15` card
title · `20` list-card headline figure · `22` sheet and screen title; display numerals `24` and up (hero tiles,
scorecards, the share card). Drawn from use: 11–15, 20 and 22 already carried 92% of all text. The in-between sizes
(16, 17, 18, 19, 21 — about 150 uses) were drift; they are frozen per file by the design-scale guard and retire as
screens are touched. Nothing was resized to introduce the scale.

**Face.** Georgia for numerals and screen titles. Sans for everything else.

**Data rows — one standard (212.120).** Every list or table of members, players or figures OUTSIDE a live
game surface (Club tab, stats and analytics cards, head-to-head, directories) uses the same row: name or label 13px/700
in C.cream (800 for the viewer's own row), captions and counts 11px in C.sage, figures in the sans face at 14px/700,
avatars 28px, an Eyebrow heading, rows separated by a 1px line with 8px padding, on-scale paddings for pills (4px 10px).
Georgia numerals belong to the GAME surfaces — leaderboards, scorecards, recap, money, the share card — and to hero
tiles (a display numeral, 24px and up). A new card takes its neighbour's standard; the Season standings card was first built in
the leaderboard idiom beside the stats table and the members list, each of which had its own sizes — the owner saw
three tables, three fonts.

**List cards — one card per item (212.121).** Where each item is its own card (the Rounds list, team rounds, Your
courses, competitions and tournaments, the Players and club-members admin lists): title 15px/700 cream, a meta line
12px sage, padding 13px 16px, a 32px avatar when the item is a person, and at most ONE headline figure on the right —
a score in Georgia 20px/800 (the Rounds list), a result phrase or to-par in sans 14px/700. Rows INSIDE a card follow
"Data rows" above. The two idioms are the whole vocabulary for lists; pick-control rows (the Cup roster) use data rows.

### Padding — eight values (212.123)

`4px 10px` chip · `6px 12px` compact control · `8px 12px` control and button · `8px 0` row · `12px 14px` compact
card · `13px 16px` card · `11px 20px` primary button · `16px` sheet. Drawn from the 163 values in use: these eight are
what the app reaches for most, and every other value is within a few pixels of one. Padding MOVES things (a button
can drop off-screen, a cell can wrap), so the rest are frozen per file by the design-scale guard and move to the scale
only when their screen is touched and re-rendered — never in a bulk sweep.

### Buttons — four roles, two sizes

    btn()                      secondary, standard
    btn(true)                  primary, standard
    btn("ghost")               transparent, C.sage
    btn("danger")              destructive
    btn(role, "compact")       inline with text, or inside a table row

`btn()` previously offered only primary and secondary. Of 172 hand-rolled buttons in 129 distinct
shapes, **86 were ghost buttons** — a role the helper never provided, so each was invented locally.

**Not every bare `<button>` is a styling failure.** 12 of them wrap a whole card or selector tile:
`<button>` around custom content, with no styling because the child provides the layout. Applying
`btn()` to those would break them. They are correct as written and are excluded from the guard.

#### Allowed off-palette button fills

These are deliberate and must not be swept into the palette. Recorded at 177.68 after converting
21 other bespoke fills to tokens.

| Fill | Where | Why it stays |
|---|---|---|
| `#3D95CE` | Venmo pay button (`money.tsx`) | Brand mark. Recolouring misrepresents the service |
| `#003087` | PayPal pay button (`money.tsx`) | Brand mark |
| `#6D1ED4` | Zelle pay button (`money.tsx`) | Brand mark |
| `#4ADE80` | `nav-debug.tsx` | Orphan file, imported nowhere — see Part 10 |
| `#5BBE7E` x3 | admin resolve-confirm (`manage.tsx`) | Success green. No token exists; adding one for three admin-only buttons is not worth the palette surface |
| `#3F3414`, `#7A4E18`, `#5a3a10`, `#3a3320` | caution actions (setup workspace, manage, money, tournaments) | Amber washes for "this is reversible but think first". Same reasoning — a token for four sites is not earning its place |
| `#0f2a20`, `#14352b`, `#2a2320` | conditional fills in `money.tsx` | Within 4-20 RGB of `C.green`, but each sits inside a ternary paired with a matching text colour. Snapping them risks breaking a correlated pair for no visible gain |

None of these is a contrast failure — every one was measured. They are off-palette, not wrong.

### Colour

Every surface is a member of `C` in `lib/golf.ts`. Bespoke near-duplicates (`#FBFAF4` two pixels
off `C.card`, `#0E3A2C` three off `C.green`) are drift: they read identically and review as
different.

Allowlisted non-palette colours, and the only ones:

| Hex | Reason |
|---|---|
| `#DC2626` | TEST-MODE frame — deliberately alarming, deliberately not brand |
| `#003087` | PayPal brand mark |
| `#3D95CE` | Venmo brand mark |
| `#5AA9E6` / `#E8934F` | Team 1 / Team 2 identity |

---

## Part 6 — Components are mandatory

| Element | Use | Never |
|---|---|---|
| Button | `btn()` from `ui.tsx` | a hand-rolled `<button style={{background:…}}>` |
| Section header | `<Eyebrow>` | `color: C.gold` + `letterSpacing` by hand |
| Horizontal scroller | `<HScroll>` | a bare `overflowX: "auto"` div |
| Popup | `<BottomSheet>` | `position: "fixed"` + scrim + panel |

**A scrollable sheet must pass `dismissOnBackdrop={false}`.** A scroll gesture that ends on the
scrim reads as a tap and closes the sheet mid-entry. This bug has recurred three times.

### If you need a pattern that does not exist

Add a named token to `C` in `lib/golf.ts`, or a helper in `components/ui.tsx`. **Never a literal at
the call site.** A literal is invisible to review, cannot be changed globally, and will be copied.

---

## Part 7 — Auditing a screen

Run these in order against any screen. Roughly ten minutes by hand.

**1 · Surface family.** Is this a scorecard, score entry, an editable field, or a pick-control
outline? If no → every surface on it is green. If yes → only the qualifying element is cream; its
frame is still green.

**2 · Text colours match the surface.** Grep the file for `C.ink`, `C.faint`, `C.line` and
`color: C.green`. Every hit must sit on a cream surface. Grep for `C.cream` and `C.sage` — every
hit must sit on green.

**3 · Gold audit.** For each `C.gold`: if the user does nothing, is anything wrong? If no, it
should be `C.sage`.

**4 · Scales.** Every `borderRadius` ∈ {999, 12, 10, 6}. Every `padding` ∈ the five strings. Every
`fontSize` ∈ {11, 13, 15, 17, 22, 30+}.

**5 · Components.** Every `<button>` uses `btn()`. Every section header is `<Eyebrow>`. Every
`overflowX` is inside `<HScroll>`. Every overlay is `<BottomSheet>`.

**6 · The `undefined` trap.** Search for `: undefined` inside a style object. See Part 9.

**7 · Contrast.** Any text under 18px needs 4.5:1 against its own background. `C.gold` on
`C.greenLight` is 3.34:1 — it fails, and it is the most common near-miss in the app.

### Automated equivalents

| Check | Guard |
|---|---|
| 4 — scales | `ci/check-design-scale.py` |
| Colour closure | `ci/check-palette-closure.py` |
| 5, 6 — components and the `undefined` trap | `ci/check-overlay-contract.py` |
| Same-element family mixing | `ci/check-contrast.py` *(pre-existing)* |

All run in `npm run guards`. They are **ratcheted**: the current counts are frozen as a baseline,
new violations fail the build, and improvements must be committed as a lowered baseline so the
cleanup cannot silently reverse.

Steps 1, 2, 3 and 7 are **manual**. No regex can tell whether a surface *is* a scorecard.

---

## Part 8 — Decision tree

```
Adding or changing a visual element
│
├─ Is it a scorecard, score entry, an editable field,
│  or the outline of a pick control?
│   ├─ YES → cream (Part 2). Text: C.ink / C.faint. Dividers: C.line.
│   └─ NO  → green. Text: C.cream / C.sage. Dividers: rgba(255,255,255,.08–.12).
│
├─ Does it need attention?
│   ├─ Would something be WRONG if the user ignored it?
│   │   ├─ YES → C.gold border or amber/red wash, on a dark surface
│   │   └─ NO  → C.sage metadata. Not gold. Not cream.
│
├─ Is it a button, header, scroller, or popup?
│   └─ Use btn() / <Eyebrow> / <HScroll> / <BottomSheet>. No exceptions.
│
├─ Do the radius, padding and font size exist in Part 5?
│   ├─ YES → use them
│   └─ NO  → you are inventing a dialect. Use the nearest scale value.
│            If genuinely impossible, add a NAMED TOKEN and note it here.
│
└─ Is any text under 18px below 4.5:1 on its own background?
    └─ Fix it before shipping.
```

---

## Part 9 — Code hazards

### Never override a style spread with `undefined`

```jsx
// ❌ BROKEN — this is what shipped on "End game for everyone"
style={{ ...btn(true), background: cond ? "#5A1E1E" : undefined,
                       color:      cond ? "#fff"    : undefined }}

// ✅ CORRECT
style={{ ...btn(true), ...(cond ? { background: "#5A1E1E", color: "#fff" } : {}) }}
```

A JS object literal keeps the key with the value `undefined`, which overrides the spread. React
then applies **no background and no colour at all**, and the control falls back to the browser
default — light grey with accent-blue text on iOS. `btn()`'s gold is discarded entirely.

This is invisible in source review, invisible to typecheck, and invisible to the build. It only
shows up on a device. Two sites shipped this way: `components/tournaments.tsx` (end-game) and
`components/game/organizer-panel.tsx` (copy round summary). Both fixed at 177.59;
`ci/check-overlay-contract.py` now blocks the pattern.

### Radius above half the box is discarded

`borderRadius: 99` and `999` are identical on anything under ~198px tall. Use `999`.

---

## Part 10 — Known debt

Recorded so audits do not rediscover it.

| Item | Status |
|---|---|
| 161 padding strings → 5 | Ratcheted, migration pending |
| 21 radii → 4 | Ratcheted, migration pending |
| 20 font sizes → 6 | Ratcheted, migration pending |
| 38 title treatments → 1 per role | Manual, migration pending |
| 174 buttons bypassing `btn()` | Ratcheted, migration pending |
| 124 off-palette background hexes | Ratcheted, migration pending |
| `borderRadius: 20` ×6, `24` ×1 | **Undecided** — real corners, needs a per-site call |
| `components/nav-debug.tsx` | Orphan. Imported nowhere. Deletion deferred — the overlay deploy path cannot remove tracked files; needs a git-level cleanup |
| `public/ghin-autofill.js` | Orphan. Referenced nowhere, but **served publicly** at `/ghin-autofill.js` because Next serves all of `public/`. Inert — contains no credentials. Same deletion constraint |
| No component test harness | `npm test` is `tsc` + `node`, no jsdom. No component has ever been executed in a test. Every visual change is verified only by typecheck, build, and regex guards. This is the ceiling on how safely the migration can proceed |

## Part 11 — Line endings: no split scores, no lone last word (owner, Dec 2 2026 — 212.144–212.146)

Owner: a result read "<name> 9&" with just the "7" on the next line — "this isn't up to the standard of BNN". And on the
fix: keep the top line full; "need 4½" and "about 3)." go to the second line together, never a sentence cut off mid-way.

1. **A score or result is never split** — "9&7", "9 & 7", "3 up", "−4", "+12", "A/S", "T3", "3½", "1–1", "1½ – ½".
2. **A line that wraps keeps its top line full and ends on a phrase** — at least the last two words; never one word,
   digit or score alone on the last line. (A two-word label that must wrap has no choice; that is allowed.)
3. **How:** `body{text-wrap:pretty}` in app/globals.css (on body, inherited — never on `*`: the shorthand resets every
   child of a `white-space: nowrap` element back to wrapping, which 212.144 shipped by mistake). In the markup, label and
   result text goes through `noSplit(text, after?)` (lib/no-split): scores held whole, the last two words held together,
   and a trailing badge or short score ("NEW", "FINAL", " · 17–1") riding with the last word. Emails do the same through
   `noSplitHtml` (lib/no-split-core) — escaped text only, never inside an attribute.
4. **A held phrase still fits its column.** The last two words are held up to 20 characters (longer, nothing is held);
   with a trailing badge or score, the last two words ride with it up to 12 characters (the recap headline: never),
   otherwise the last word alone. In the app the held phrase is an inline-block (212.147): it moves down whole when it fits and
   wraps inside itself only when it is wider than the whole column; emails keep white-space:nowrap (mail apps handle
   inline-block unevenly). A player-named team may break after a "/" between letters.
   A short label (under 6 words) that must take three lines in a narrow tile may end on one full word; two lines never,
   and a fragment of 4 characters or less never.
5. **Enforced by** `ci/check_no_split.mjs`: every design-gallery screen, with its own names and with long names, at
   320 / 360 / 390 / 430px in four fonts (the page's, Inter, Liberation Sans, DejaVu Sans). Fails on a split score, a
   lone last fragment, no-wrap text that wraps, held text past its column or the screen edge. Every new screen gets a gallery entry.
