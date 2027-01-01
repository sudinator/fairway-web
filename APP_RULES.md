<!-- 212.149: order-dependent results (match running lead and close-out, skins carry-overs, played-through, the round clock's finish) follow the group's start hole (game_players.start_hole, server-detected from the score audit — lib/start-hole.ts = compute_start_hole); nines, sixes and totals stay by hole number. -->
<!-- 212.108: Summary filter popup is course + dependent tee only; descending-line icon remains inline, yellow only for committed filters. Partner verdicts use qualified results rate. Penalties / round is a per-hole rate across holes with stats, per 18 holes (212.148: sand/penalties are null until a hole has putts, a fairway, a penalty or a bunker; then untouched = none; stat-less par 3s count on cards where every other hole has stats); the penalty-free badge needs every hole counted; never count a bare default zero. -->
<!-- 212.107 analytics: known net handicaps only; raw round comparisons use one length; complete putting cards; established index trends; statistical sample/confidence disclosures. Admin population/cohort/lifecycle definitions: ANALYTICS_212.107.md. -->
<!-- 212.104: 0234 daily 4 a.m. Eastern maintenance; server-only, Test clubs excluded; see release verification. -->
<!-- 212.103: consolidate round recovery into the existing yellow panel; no database/global-rule changes. -->
<!-- 212.95: responsive chart axes and tested cross-axis label separation; display-only, no database migration. See RELEASE_VERIFICATION_212.95.md. -->
<!-- 212.87: pending update banners have Update now only, no Later/Dismiss. Failed attempts retain retry feedback. Confirmed success expires after8seconds only when no newer release is pending. Supersedes dismissal guidance below. -->
# Current update policy — 212.87
The pending-update banner offers Update now only, with no Later/Dismiss control. Downloaded workers wait for that action to activate while app pages remain open. Failed attempts keep retry feedback visible. Confirmed success expires after8seconds only when no newer release is pending. Explicit action reloads; deployment/focus/controller changes never force an open page to restart. Unfinished rounds never gate updating. Confirm success from the version actually loaded; report failures/timeouts and keep all drafts/outboxes. This supersedes earlier no-banner guidance below.

<!-- 212.85.261102: refreshed member capabilities/Help and one-pagers; automatic updates remain quiet. See RELEASE_VERIFICATION_212.85.md. -->
<!-- 212.84.261101: automatic updates on fresh open/refresh; manual update deferral is superseded. See RELEASE_VERIFICATION_212.84.md. -->
<!-- 212.83.261101: correction warnings link to the exact game/round and show its club; see RELEASE_VERIFICATION_212.83.md. -->
<!-- 212.82.261101: saved-score verification and guarded recovery; see RELEASE_VERIFICATION_212.82.md. -->
<!-- 212.81.261101: recap stat corrections; see RELEASE_VERIFICATION_212.81.md. -->
<!-- 212.80.261101: update feedback/dismissal candidate; see RELEASE_VERIFICATION_212.80.md. -->
<!-- 212.79.261101 candidate: updates are deferred during scoring. See RELEASE_VERIFICATION_212.79.md; full source ZIP delivery. -->
<!-- 192.20: fresh-database failure cleanup captures server/container diagnostics before teardown and preserves the failing exit status; privilege assertions verify the actual test role. -->

## Primary scoring device (193.0)

One active device per authenticated scorer account covers personal rounds, game-player scores/stats, markers and Alternate Shot, including Ryder Cup games. Opening a second instance never steals control. Transfer requires an online, explicit Make this device primary action. Database guards reject old/headerless writes under the same transaction lock as transfer; tokens supplement existing RLS/RPC rights. No inactivity expiry: confirmed primary scoring stays usable offline. Pending work is token-isolated, preserved after revocation, and archived before takeover starts from server scores. Legacy unscoped drafts are archived on the first online activation; upgrade online before relying on offline scoring.

<!-- 192.19: game recovery uses confirmed server watermarks; any field deletion is pending; no acknowledgement on failed/zero-row writes; per-row requests serialize. Manual game handicaps/source/audit snapshots survive posting without nine-hole scaling. -->
<!-- 192.18: RPC JSON parsing must map only consumed fields; fixture payloads must include frontend identity placeholders, not simplified database-only objects. -->
<!-- 192.17: historical score edits remain local until Save changes; explicit personal-round save/discard are atomic; draft identity is round/session UUID, never course name. -->
<!-- 192.16: profile privilege enforcement -->
Browser-created profiles must start without system admin or owner privileges. Browser admin promotions/demotions are owner-only and audited atomically. Browser owner-marker and profile-identity changes are forbidden; trusted database maintenance is separate from browser authorization.

# Birdie Num Num — Global App Rules

The standing invariants for this app. These apply everywhere unless a rule explicitly scopes
itself. "CI" = automatically checked by a script in `ci/` (run during every release build); "manual"
= reviewed by hand. Keep this file in sync when a new global rule is agreed.

## UI / layout
1. **No horizontal page scroll — app-wide.** The page never drifts left/right. The single inner
   scroll container (`components/home.tsx`, `scrollRef`) is `overflowY:auto` + `overflowX:hidden`.
   When content is wider than the phone, resolve it in this order — never let it clip silently or push
   the page:
   1. **Resize / reflow to fit (preferred):** flex `flex:1`, `flexWrap:"wrap"`, responsive
      `gridTemplateColumns: repeat(auto-fit, minmax(…))`, `tableLayout:"fixed"` + `width:"100%"`.
      A container that combines `width:"100%"` with padding or a border MUST also use
      `boxSizing:"border-box"`; otherwise its content-box width plus padding extends past the phone.
      **Flex bar charts / any horizontal row of mapped items MUST put `minWidth:0` on each child**
      (flex items default to `min-width:auto` and won't shrink below their content — a `nowrap` label
      then forces the row past the screen and it clips). Put `overflow:"hidden"` on the row, and thin
      out per-item labels (show ~6 max) so they don't collide. Bug history: analytics Weekend-reach /
      New-vs-returning charts (v1.158.x).
   2. **If it genuinely can't shrink (dense data table, full 18-hole strip):** wrap it in the shared
      `<HScroll>` (`components/hscroll.tsx`) so only that element scrolls. It hides the native scrollbar
      and, only while the content overflows, shows a slim custom scroll-position bar BELOW the content
      (in normal flow, so it never overlaps any text or data); the thumb shows position + how much is
      off-screen and is draggable. Hidden when everything fits. Any new horizontally-scrollable box uses
      `<HScroll>` — don't hand-roll a bare `overflowX:"auto"` div.
   3. **Long tables that can exceed the phone height freeze their header.** Pass `maxHeight` to `<HScroll>`
      (so the box scrolls vertically too) and mark the `thead` cells `position:sticky; top:0` with a
      matching background. The top-left corner cell (also sticky-left) gets the highest z-index, other
      header cells next, sticky body cells lowest — so the header row stays readable while rows scroll
      under it. Applied to the Power Users table (`manage.tsx`); use the same pattern for any new long table.
   Boxes using it today: admin drill table (`manage.tsx`), round-detail hole strip (`round-detail.tsx`).
   Intentional exception: the profile/peer badge shelves are carousels that hide the scrollbar on purpose
   (a half-clipped badge is their swipe cue) — leave them. — CI (`ci/check-global-rules.py` guards the
   scrollRef clamp; `ci/check-chart-overflow.py` flags flex bar-columns missing `minWidth:0`; using
   `HScroll` and the full-width padded-container contract are enforced by
   `ci/check_mobile_fit_contract.py`)
2. **Minimum font size 11px.** No rendered text below 11px anywhere. — CI (`ci/check-min-fontsize.py`)
3. **Real glyphs in JSX text, never literal `\uXXXX` escapes** (·, ›, —, …, ×, ‹, ▼). JS string/template
   literals may use `\u`. — CI (`ci/check-jsx-escapes.py`)
4. **Standard popup close control.** Pop-ups/modals close via a corner `×` button: `background:C.greenMid`,
   30×30, `borderRadius:15`, `fontSize:17`, a real `×` glyph. Every popup MUST have a visible, always-
   reachable dismiss (the `×`), and MUST NOT dismiss itself on scroll or an incidental gesture. If a
   dimming backdrop is used behind a *scrollable* sheet, the backdrop must not close on tap (a scroll that
   ends on it reads as a tap and dismisses the sheet) — dismiss via the `×` only. Bug history: admin "who"
   drill sheet closed on scroll (v1.160.x). — manual
5. **Deliberate name-list order.** Any list of people has an intentional order (default alphabetical).
   If the right order is unclear, ask before shipping. — manual

## Roles / admin (be explicit — never just "admin")
6. **System admin ≠ club admin.** Always label them distinctly in UI, confirms, and audit text:
   "system admin" (app-wide, `profiles.is_admin`) vs "club admin" (per-club role). — manual
7. **Owner model.** Exactly one owner (`profiles.is_owner`, seeded to Amit). Only the owner can add or
   remove system admins (promote AND demote); the owner cannot be demoted; no one can change their own
   admin status. All role changes are audit-logged. — enforced in `admin_set_system_admin` (DB)

7b. **Audit log shows names, not emails.** Activity-log entries display the actor's `display_name`
   (resolved centrally in `lib/activity.ts` from `actor_id`), never their email. — code (logActivity)

## Handicap figures — where each one comes from (212.76, owner, Oct 30)

Three figures, three sources, deliberately kept apart. GHIN is the source of truth and it is up to the player to enter
their number; the running index exists to converge with it over time.

- **Handicap index.** The player's profile holds the number they entered (GHIN). A game copies it onto the player's
  row when the game is created or the player joins; the organizer can change it for that game. **Who decides (212.209,
  owner Dec 30):** the CLUB handicap (the profile) is changed by the member, a club admin of a club they are active in
  (Clubs → member list, `set_member_handicap`: the member is told, and it applies in all their clubs), or a system admin.
  The GAME handicap is the organizer's: what they type for somebody else stays in that game (`handicap_set_for_game`) and
  never reaches a profile, even when the organizer is also a club admin. "Refresh handicaps from the club" ticks what is
  out of date and lists what was set for this game apart, unticked. Changing a club handicap never changes a game that is
  already set up. Every game screen,
  the line-up page, the recap and the emails read the ROW, never the profile — the handicap for a game is the one at
  the time it was set up, as modified. The dashboard's running index is computed from rounds and is never used by a game.
- **Course handicap.** ONE accessor for a live player: `courseHandicapOf` / `hasCourseHandicap` (lib/game-shape),
  the same basis the scoring uses — the manual figure when the organizer set one, otherwise the index on the tee.
  The row's stored `course_handicap` is written by joins, tee changes and overrides (and their clearing, which writes
  the derived figure back), and is READ only as a posted round's snapshot. ci/check_course_handicap_reads.py fails
  on any other read. Game 947286 (CH 18 on the card, CH 13 on the leaderboard) is why.
- **Tee rating and slope.** Snapshotted onto the player's row when they join or the organizer sets a tee; scoring
  reads the row. The live course tee table is used only for the tee picker's options (merged with row snapshots so
  an old tee still appears), the scorecard's yardages, and setting a tee (which refreshes the row). The daily course
  freshness check reports differences for an admin to apply to the course; it never touches game rows, so a
  correction reaches an open game only when the organizer re-sets the tee — exactly as a posted round behaves.

## Housekeeping (212.113, owner, Nov 17)

- **Per-release records** (RELEASE_VERIFICATION_*, RELEASE_CONTENTS_*, PRODUCTION_HANDOFF_*, the release-verification/
  folder) live in docs/history/releases/, never at the root. **DEPLOY_NOTES.md keeps the current major (212.x)**; older
  entries are archived to docs/history/DEPLOY_NOTES_through_<last>.md when a major rolls over.
- **docs/history/ never ships**: it is excluded from the deploy (.vercelignore) and from the hand-off package. It stays in
  the repository for reference; GitHub's history has everything regardless.
- **No copies of real files at the root.** The real ci scripts are in ci/, the real service worker and version manifest in
  public/. A stale duplicate at the root is the kind of file someone edits by mistake (four were deleted in 212.113).
- A check in ci/ tied to a closed incident stays only while something runs it (package.json, a workflow, a ci script);
  an orphan is retired with a note in the release.

## Data safety
8. **A failed database request is always made known (owner, Dec 29, 2026).** "If a database request fails this must be
   made known to the user." It covers every read, write and server function a person's
   screen depends on, and the app's own server calls (`fetch` does not throw on a server error: check the answer). — `ci/check_db_errors.cjs` fails the
   build on any request whose failure nobody hears; `lib/failures-shown.test.tsx` refuses each request real screens make, one at a time
   - **Writes.** Say what failed and what to do, beside the button or as a toast, through the shared helper
     (lib/db-write `write` / `writeAll`). Put back anything the screen changed ahead of the save. Never say "Saved",
     notify another person or write the activity log until the server has confirmed it. An update or delete that must hit
     a row also asks for the row back: a refusal by the security rules returns NO error, only zero rows.
   - **Reads.** "Nothing here" appears only after a read that succeeded. Otherwise keep the last good copy and say
     "Couldn't refresh · Try again."; with no copy, "Couldn't load … · Try again.". A failed or empty query must not
     delete data or drop the user onto a blank or different screen.
   - **Acting on a failed read.** An action that depends on a list waits until that list has been read. Never save
     anything built from a read that failed.
   - **A lost reply is not a refusal.** When a write's outcome is unknown, check the real state before asking for a retry.
   - **May stay quiet, with a comment saying why:** the activity log, usage analytics, "last active", the remembered
     club, and a small notice to one other person. Nothing a person asked for, and never a results announcement.
8a. **Ryder Cup deletion is format-aware and atomic.** Delete the Ryder Cup, its sessions, and every
    linked game in one permission-checked database operation. Preserve posted personal rounds only
    for own-ball formats (Four-Ball and Singles); remove posted Alternate Shot rounds because they
    represent one shared team ball rather than either player's individual round. — code + CI
8b. **Completed Game deletion is System Admin-only.** An ordinary organizer may delete an active Game
    only before it has a posted round. Once a Game is ended or has posted play, only a System Admin may
    delete it. A Ryder Cup containing any such Game follows the same boundary. Deletion preserves
    own-ball personal history and removes Alternate Shot shared-ball history. System Admin inspection
    must not add the inspector to the club, Game, or Ryder Cup roster. — DB + CI
8c. **Match length is editable until scoring begins.** Manage Game → Format shows the same 18 holes /
    Front nine / Back nine choice as Create Game on an 18-hole course. A change atomically resizes
    `holes_meta` and every positional player array while preserving players, tees, handicaps, teams,
    groups, matchups and contests. Once any individual or Alternate Shot score exists, the control
    remains visible but disabled with an explanation; Reset Scores restores editability. — DB + CI
8d. **The Colosseum is an own-card format (212.136, owner).** Every pair of players in the field is a match read
    off the cards everyone already keeps; a hole goes to the lower NET on each player's OWN strokes (full course
    handicap × allowance — the Stableford basis, never strokes off the lower handicap per pair). 1 point a win, ½ a
    halve; ties by the matches between the tied, then holes up. No pairings, no teams, no shared-ball scores; rounds
    post like Stableford's. With two sides (a Ryder Cup session or "Team Colosseum") only cross-side pairs are
    matches, |A| × |B| of them, each worth the session's points. The standings table is the view — never a card per
    match. The scorecard is the existing group card. — lib/colosseum, DB (0243 setup lock), CI
9. **Yardages on every scorecard.** Per-hole yardages show on ALL scorecards (entry, read-only, game
   group card, round detail, share), based on each player's chosen tee
   (`favorite_courses.data.tees[].yardages`). — manual
9b. **Create Game tee inheritance is draft-only and deterministic.** During Create Game, effective tee priority is **individual player override → one-off flight tee → game default tee**. Changing the game default must not overwrite an explicit flight/player override; changing flights/handicaps may change an inherited flight tee but never an explicit player override. When the game is created, the effective tee is resolved into that player's explicit `tee_name` / `rating` / `slope` / `course_handicap` snapshot; inheritance does not continue after creation. Course changes invalidate all draft tee overrides because tee indexes belong to the selected course. Rating+slope drive course handicap; yardage remains optional metadata. — manual + CI (`ci/check_create_game_tee_inheritance.py`)

## Engineering / process
10. **Diagnose root cause before patching.** Prefer robust, first-principles fixes; design for known
    cross-environment tensions (installed PWA vs browser viewport) up front. — manual
11. **Mock before visual changes; confirm before big/DB/risky/privacy-semantic changes.** — manual
12. **Reuse check before building.** Look for an existing helper/component before adding a new one. — manual
13. **Versioning.** Format is `FEATURE.EDIT.YYMMDD` (e.g. `165.1.260714`). **FEATURE** bumps on a new
    feature; **EDIT** is the refinement/fix counter within that feature and **resets to 0 when FEATURE
    bumps**; **YYMMDD** is the release date in **US/Eastern** (the app's canonical tz — not UTC).
    **Bump EDIT on every ship, even two on the same day**, so two builds on one date never collide to the
    same string (the date is "when," FEATURE.EDIT is "which"). **The YYMMDD segment is auto-stamped at
    build time from the Eastern date by `scripts/write-version.mjs` — you only maintain FEATURE.EDIT in
    package.json; whatever date is written there is a placeholder the build overrides, so it's always the
    real ship date and never hand-typed.** This is valid semver (three non-negative integers), so
    npm/`write-version.mjs` accept it unchanged. History note: versions ≤ `1.165.0` used the
    old `1.MINOR.PATCH` semver (the leading `1` never moved); the scheme changed right after `1.165.0`. — manual
14. **Every migration self-records.** As of 0113 there is a `schema_migrations` ledger. Every migration
    from 0113 onward MUST end with `select record_migration('NNNN_filename');` as its last statement, so
    the DB keeps its own logbook of what ran. Confirm applied state anytime with
    `select id, applied_at from public.schema_migrations order by id;` — this is the source of truth, not
    the manual MIGRATIONS.md checklist. Never assert a migration is/isn't applied from the checklist alone. — manual
15. **Section-header spacing is standardized.** All section/eyebrow headers use the shared `<Eyebrow>`
    component (components/ui.tsx), which carries the app benchmark spacing (`marginTop:16, marginBottom:8`)
    by default. Don't hand-roll header `<div>`s with ad-hoc margins, and don't zero out the spacing — pass
    a `style` override only for a deliberate exception. This keeps vertical rhythm consistent across every
    screen; new screens get it for free by using `<Eyebrow>`.
    - **Tile headers** (the gold, letter-spaced label at the top of a card/tile) ARE `<Eyebrow>`. When the
      header sits in a flex ROW with a control (e.g. a chevron on a collapsible tile), pass
      `style={{ margin: 0 }}` so the row alignment holds and the tile's own padding provides spacing.
    - Distinct patterns that are NOT tile headers stay as they are: e.g. the dashboard's sage
      section-divider (`sectionHead`, a label with a rule line), status pills, badge chips, table column
      headers, and banners. Consistency means "same pattern rendered the same way," not "make everything
      an Eyebrow." Cleanup is being done screen-by-screen; converting a screen means folding its genuine
      tile/section headers onto `<Eyebrow>` while leaving lookalikes alone. — manual
16. **Date inputs must be iOS-safe.** A bare `<input type="date">` renders inconsistently on iPhone
    (missized/clipped/invisible chrome) — a known, recurring bug. Always use the shared `<ShortDateInput>`
    (components/ui.tsx) or, for a full-width field, a raw input whose style includes
    `WebkitAppearance:"none"` (and `appearance:"none"`). Enforced by `ci/check-date-inputs.py`. — manual
17. **Know the perimeter; every popup is POSITIONED inside it.** The screen has a safe usable rectangle —
    inside the notch on top (`env(safe-area-inset-top)`), the tab bar + iOS home indicator on the bottom
    (`72px + env(safe-area-inset-bottom)`), and the side insets — with a small margin off every edge. This
    rectangle is knowable exactly (the red TEST-MODE frame, #20, proves it). Every popup — bottom sheet,
    modal, menu — is built by positioning a bounds box to that rectangle and docking the card inside it, so
    the card's edges are POSITIONED to the perimeter. The card's max size is the perimeter; if content is
    taller it fills the rectangle and scrolls internally. **Never size a popup by height math** — no
    `maxHeight: NNvh`, no fraction of the RAW screen, no "screen minus computed height" leftover. Those
    ignore the notch/nav and are exactly what kept clipping the top under the notch.
    **Use the one primitive:** `<BottomSheet>` (components/ui.tsx) encodes the perimeter once — a scrim + a
    bounds box (`position:fixed; top: calc(env(safe-area-inset-top)+margin); bottom: calc(72px +
    env(safe-area-inset-bottom)+margin); left/right: margin`) with the card docked inside (`flex:"0 1 auto";
    minHeight:0`) and an optional sticky `header` above a scrolling body (`flex:1; minHeight:0; overflowY`).
    Every new popup uses it; don't hand-roll a `position:fixed; inset:0` sheet. Props: `header`, `panelStyle`,
    `bodyStyle`, `maxWidth`, `margin`, `scrim`, `dismissOnBackdrop`.
    Enforced by `ci/check-bottom-sheets.py`: bottom-docked panels must reserve `env(safe-area-inset-bottom)`
    and must not cap with a viewport-relative `maxHeight` (`%`/`vh`/`dvh`) that omits `env(safe-area-inset-top)`.
    — manual
18. **Every popup/menu needs a visible way to close it, and pop-up menus keep the nav visible.** Any
    overlay must offer an explicit close control (a `×`, a "Close"/"Done" button) — backdrop-tap alone is
    not enough (it's undiscoverable). Menus that extend the bottom nav (e.g. the "More" sheet) dock ABOVE
    the nav (`bottom: navH`, the measured nav height) so the nav stays visible and usable underneath; they
    don't cover it. Full-screen detail sheets may cover the screen but must have a visible Close. Popups are built on `<BottomSheet>`, which ALWAYS renders a top-right × when given `onClose` — so pass `onClose` and don't hand-roll a popup without it. Enforced by `ci/check-popup-close.py` (every `<BottomSheet>` must pass `onClose`). — manual
19. **Every migration's full SQL is printed inline in chat** for copy-paste into the Supabase SQL editor,
    and tracked in `MIGRATIONS.md` (tick when run). — manual
20. **Repo docs stay in sync each bundle:** DEPLOY_NOTES.md, SCHEMA.md, BACKLOG.md, README.md,
    MIGRATIONS.md, and this file. — manual
21. **Line endings:** repo text is CRLF, except everything under `ci/` and `.github/` and
    `marketing/onepager-content.txt`, which are LF. — manual (build normalizes)

## Deploy flow
Cumulative `.zip` → unzip to `C:\dev\fairway-web` → GitHub Desktop commit → Vercel auto-deploy →
run any new migration manually in the Supabase SQL editor (see MIGRATIONS.md).
22. **Charts must fit their data to the space.** Before shipping any chart, look at the actual values and set the axis to the best fit — never leave a chart cramped or dominated by one bar. For trend/line charts fit the y-axis to the data range (use `niceDomain` in dashboard.tsx, or AdaptiveTrend which now self-fits when no `domain` is passed); pct stats clamp 0–100. For count bar charts the bars start at 0 but the chart must be tall enough that small bars read as bars, not slivers (min ~150px) — if the fit is still poor, make the chart larger rather than leaving it. Guard flat series (span 0). This is a default, not a per-chart request — don't wait to be told a chart looks wrong. — manual
23. **Money settles per BUCKET, each a self-contained world; the Club is a read-only rollup (v173).**
    A Bucket (the renamed "event", table still `group_events`) nets its own expenses among its members and
    is settled via the "Fewest payments" view WITHIN that Bucket — `bucketTransfers`/`bucketSettled`, and
    every settlement carries its Bucket's `event_id` (NOT NULL). Nothing reroutes across Buckets. "Settled"
    means net-square within the Bucket (no `$X of $Y` figure). The Club scoreboard shows each member's net
    across all Buckets (`clubRollup`, == `computeBalances`) plus the per-Bucket breakdown, even at net-zero.
    Guests always resolve to their sponsoring member within each Bucket. Superseded the club-level-only
    model that shipped in 172.x. — manual
24. **Fixed, full-viewport frames/borders must respect the top safe area (the notch).** A `position:fixed`
    element anchored to the top edge (`inset:0` or `top:0`) that draws a visible `border` will paint that
    border edge-to-edge behind the notch/status bar — the bottom looks fine (it tucks behind the nav), so
    the bug hides in plain sight. This has recurred (the TEST-MODE frame). Anchor the top with
    `env(safe-area-inset-top)` instead of pinning to 0 (e.g. `top: "env(safe-area-inset-top, 0px)", left:0,
    right:0, bottom:0`), and let any label/tab hang from that edge. Full-screen scrims (background only, no
    border) are exempt — they SHOULD cover the whole screen, notch included. Same `env(safe-area-inset-top)`
    principle bottom sheets use to cap their height (#17). Enforced by `ci/check-safe-area-frames.py`; all
    UI guards now run in CI via `npm run guards` (font size, global rules, chart overflow, date inputs,
    bottom sheets, safe-area frames). — manual
25. **Cream is the scorecard. Green is everything else.** Full spec, worked examples and the manual
    audit checklist are in **DISPLAY_RULES.md** — read it before any visual work.

    **CREAM, three cases only.** (a) Scorecards and score entry: `C.card` + `C.ink`/`C.faint`/
    `C.line`; reference `components/game/scorecard-views.tsx`. (b) Editable fields: `C.field`
    (#EBE3CC) on `C.fieldLine` (#C4BB9E) via `inputStyle`. (c) The OUTLINE of a pick control:
    transparent + `1.5px solid C.cream`; selected keeps its identity colour. Never FILL an
    unselected chip with cream — it outshines the selected one.

    **GREEN, everything else.** `C.green`/`greenMid`/`greenLight` + `C.cream`/`C.sage` +
    `rgba(255,255,255,.08-.12)` dividers. A cream grid inside a green frame is CORRECT.

    **Text colour belongs to a SURFACE, not a meaning.** `C.ink`, `C.faint`, `C.line` and
    `C.green`-as-text are cream-only. `C.cream`, `C.sage` and the rgba dividers are green-only. A
    colour keeps its name after the surface beneath it changes and nothing in the code objects — at
    177.58 there were 62 sites where a token sat on the wrong family, the worst at 1.83:1 and 2.24:1.
    Preserve the RELATIONSHIP, not the hex: ask what a colour was contrasting against, then
    reproduce that contrast in the other family.

    **Measure, do not eyeball.** `C.faint` and `C.sage` were both marginally under 4.5:1 on their own
    home surfaces across 405 sites — nobody had ever measured them. Every text/background pair must
    reach WCAG 2.1: 4.5:1 normal, 3:1 for >=18px or >=14px bold. Two cautionary cases from 177.59,
    both of which LOOKED like improvements: moving `vetted ★` from gold (2.38:1) to `C.sage` on a
    cream row made it 1.83:1, and moving the share code to `C.cream` on a cream row made it 1.09:1.

    **Gold means SOMEONE MUST ACT.** Not "verified", not "good news". Test: if the user does nothing,
    is anything wrong? No -> secondary metadata in the surface's own token. Attention never earns a
    cream surface; cream reads as special only while it stays rare.

    **Scales (DISPLAY_RULES Part 5).** Radius {999, 12, 10, 6} — pill is `999`, never `99`. Padding
    {`13px 16px`, `11px 20px`, `8px 12px`, `4px 10px`, `16px`}. Font {11, 13, 15, 17, 22, 30+};
    weight 700 titles / 400 body; Georgia for numerals and screen titles only. Every surface colour
    is a member of `C` in `lib/golf.ts`; new surfaces get a NAMED token, never a call-site literal.

    Reviewed exceptions: `borderRadius: 20` (x6) and `24` (x1) are real corners awaiting a per-site
    decision. Allowlisted non-palette colours: `#DC2626` (TEST-MODE), `#003087`/`#3D95CE`
    (PayPal/Venmo), `#5AA9E6`/`#E8934F` (team identity). — CI (`ci/check_resolved_contrast.py`,
    `ci/check-design-scale.py`, `ci/check-palette-closure.py`, `ci/check-contrast.py`) + manual

26. **Every popup is a `<BottomSheet>`; every button is `btn()`; every scroller is `<HScroll>`;
    every section header is `<Eyebrow>`.** No hand-rolled `position:"fixed"` scrim + panel.
    **A scrollable sheet must pass `dismissOnBackdrop={false}`** — a scroll ending on the scrim reads
    as a tap and closes the sheet mid-entry.

    **Never override a style spread with `undefined`.** `{...btn(true), background: cond ? X :
    undefined}` sets the key to undefined, which overrides the spread; React then applies no
    background and no colour, and the control falls back to the browser's default button — light
    grey with accent-blue text. Shipped on "End game for everyone" and "Copy round summary",
    invisible to typecheck, lint and build. Use `...(cond ? { background: X, color: Y } : {})`.
    — CI (`ci/check-overlay-contract.py`, zero-tolerance)

## Refactor reachability / boundary integrity (v177.19+)
26. **Byte-identical moves are not enough.** Every stateful extraction must preserve and permanently verify the full chain: entry action/effect -> state/props/parameters/refs/context -> extracted render/call -> outputs/callbacks/state updates -> downstream helpers/APIs/RPCs/database writes -> refresh/cancel/retry/exit. Reactive/effect timing is part of the contract. Use explicit exported prop types and `satisfies` for constructed spread-prop objects. CI must include permanent reachability/characterization checks plus orphan-state/dependency hygiene checks. Unused props/state/imports are boundary-drift warnings. Do not continue modularization while a known reachability defect is unresolved. Pure logic still requires old-vs-new differential testing where practical.
   - **CI severity rule (177.36+):** boundary-drift/technical-debt measurements explicitly documented as warnings are **ADVISORY**: they must execute and report, but findings alone do not make a release undeployable. Security/RLS, database reproducibility/migrations, secrets, TypeScript correctness, unit/differential behavior, build, source-contract/reachability defects, and feature correctness remain **BLOCKING**. Never downgrade a blocking check merely to clear a release; severity changes require an explicit documented rationale.
27. **Release candidates start from the current synchronized baseline.** Before applying a new candidate, `main` and `staging` must be synchronized and the candidate must be built from that exact clean `staging` tree, not from an older release ZIP. Differential review must confirm unrelated current branch changes (especially CI/workflow configuration) are preserved.

## External dependency contract monitoring
28. **External providers are contract-tested dependencies.** Treat every external provider identifier as opaque unless the provider explicitly guarantees a format. Never infer numeric/string structure from historical samples alone.
- For every external API BNN depends on, keep a small set of golden real-world fixtures and a non-destructive scheduled contract check covering endpoint availability, schema/required fields, identifier behavior, and response compatibility.
- Provider contract drift must fail visibly and alert the admin before application code is changed. Diagnose provider drift versus application regression from evidence first.
- When a provider changes identifiers, preserve BNN's internal canonical UUIDs/history and reconcile only the provider-owned identifier/metadata after reviewed matching.

## Environment/source transparency
29. **Staging must be visually unmistakable.** The Vercel `staging` branch renders a persistent yellow safe-area-aware border plus a STAGING marker. Production/main must never render that marker. Keep this contract guarded in CI.
30. **External course data never silently overrides BNN canonical data.** When a provider result resolves to an existing `favorite_courses` record, show stored BNN data as primary and label its source. Keep the fresh provider payload separate, show material differences, and require an explicit user action before loading provider values for review. Existing correction/approval rules remain the write path for material changes.

## Stateful UI observable-outcome contract
31. **Stateful interactions are verified through observable outcomes.** For every new or changed interaction, verify the full chain: user action -> handler -> all directly changed state -> all derived/parallel display state -> visible UI -> callbacks/side effects -> cancel/reverse/re-entry behavior.
- Reachability alone is not sufficient. If a state transition changes the underlying model but leaves independent display state stale, the change is incomplete.
- Inventory independent local display state (for example editable text buffers, selection mode, open/closed state, cached labels) whenever the source model can be replaced or switched.
- Every mode/source switch must have a round-trip test where applicable (A -> B -> A) and prove visible values restore correctly.
- Test evidence must be labeled as MODELLED, EXECUTED, or BROWSER-VALIDATED. A modelled scenario must never be reported simply as PASS for real UI behavior.
- Stateful release verification must include an observable-outcome evidence table for each changed interaction.


## Correction workflow terminal-path rule (177.23+)
32. **Validation-required terminal actions expose their complete path.** When a stateful flow can enter a validation-required terminal action, the UI must expose every required input before submission and the primary CTA must describe the actual terminal action.
- For course provider review, Stored BNN -> Provider review -> reason entry -> Submit for approval -> pending/review outcome is part of the observable-outcome contract; the reverse/cancel path must remain reachable.

## Database reproducibility / security baseline (177.25+)
33. **Production database security must be reproducible from source.** Production being correct is not sufficient: committed migrations must be able to reconstruct the expected schema security contract from a fresh database. Core table RLS flags, policies, grants, and policy helper dependencies must be source-controlled and machine-checked against an authoritative Production export.
- Database migrations are executed as database owner/postgres in the Supabase SQL editor. Application roles (`anon`, `authenticated`, and browser/service clients) must never be relied upon to record or apply schema migrations; `record_migration(text)` is intentionally unavailable to ordinary app roles after 0123.
- Migration ledger checks are semantic, not grep-based: every migration from 0113 onward records its exact filename stem as its final executable statement, and every numbering gap in the committed sequence must be documented.
- Historical migration dependency closure is checked across the entire globally ordered stream, including relation creation/use, repository-defined function use-before-create, policy prerequisites, explicit column-state operations, custom types, and extension ordering. Static closure is a prevention layer; the disposable fresh-database replay remains the authoritative executable proof.
- Historical live schema that pre-dates complete migration capture must be represented explicitly in the source-controlled baseline. The fresh-database gate must assert required compatibility columns after replay, because stored procedure bodies can defer missing-column errors until runtime and therefore migration execution alone is not sufficient proof of schema parity.

34. **Game Control Center edits use one transition policy.** `lib/game-setup-policy.ts` is the single source of truth for organizer setup mutations and returns ALLOW / CONFIRM / BLOCK. Once the first score exists, the competition's structural identity freezes: do not change scored-player team membership, scored/locked tee groups, pairings/foursomes, or individual-vs-team structure. Raw-score reinterpretations that remain deterministic may continue with explicit confirmation (Stableford ↔ Stroke ↔ Individual Skins; Four-ball ↔ Trifecta only with the same foursomes; allowance/scoring-rule changes). A scored player's tee or handicap may be corrected only as an explicit whole-round correction; gross scores are never rewritten. Removing a scored player is blocked — use No-show / Out to preserve played holes. Ended games do not create a bypass: reopen only restores the active-state editor, then the same score-state policy is evaluated again. Course replacement is pre-score only and requires coordinated course/hole/player-tee state; do not implement it as an ordinary field update. `ci/check_game_setup_policy_contract.py` permanently guards the policy/write/UI boundary. — code + CI

22. **Assertion-count baseline changes are deliberate.** When a release intentionally adds or removes test assertions, update `ci/test_assertion_baseline.json` in the same release only after reconciling the counts against the actual test report; never weaken or bypass the ratchet. — CI (`ci/check_test_assertions.py`)
## Alternate Shot scoring surface (178.14)
- **Every save of a score waits its turn and is numbered (212.209, owner Dec 30: "ensure this doesn't happen again").** One line per
  player's card (lib/game-score-sync) and per team hole (lib/team-score-sync): the next save goes when the last is answered and sends
  the newest entry; the phone's copy goes only when the answer is for exactly what it holds. Each save carries a number
  (lib/save-numbers) and the database ignores an older one from the same scoring device (0268 `score_save_is_late`), solo rounds
  included. A new format saves through one of these lines, never by itself: ci/check_score_saves.cjs fails the build otherwise.
- Alternate Shot is **one ball per side**. User-facing scorecards must render a side/team as the scoring entity, never duplicated partner rows as separate player scores.
- The score-entry title must use the team/side identity and the canonical side playing handicap; per-hole net uses the side's relative match strokes.
- Alternate Shot has no individual personal scorecard and no individual six-hole/low-net/Stableford side-game leaderboard. Database fan-out to both partner rows is persistence only and must remain invisible as individual scoring.



<!-- 178.25.260830: no global rule change; production migration-parity CI URL hardening only. -->
<!-- 179.3.260902: no global rule change; Cup schedule/scoring contract only. -->


## Mandatory automated testing before code delivery (2026-09-30)

**All new or changed executable code must be automatically tested before being presented to Amit as ready to use or deploy.** This is a blocking delivery requirement, not a request for Amit to discover defects manually in staging.

- Run the relevant existing automated tests against the final changed code. Add meaningful regression coverage for new behavior and bug fixes, including failure and recovery paths. A code review, test plan, source-text check, or successful compilation alone does not establish behavior correctness.
- Run the project's required CI checks, TypeScript/lint checks, and production build before packaging a release. Re-run affected checks after subsequent code changes; evidence must correspond to the delivered revision.
- Stateful UI changes require automated observable-outcome coverage: action, direct and derived state, rendered values, side effects, cancel/reverse/re-entry, and A -> B -> A where applicable. Use actual components and browser automation when integration across screens, sessions, or network conditions matters; simulated tests must be labeled as such.
- Database and security changes require execution of the source-controlled migration chain on a disposable fresh database and behavioral checks for the changed contract, permissions, and rejected writes. Isolated SQL fixtures are useful additional evidence but do not replace the fresh-database gate. Concurrency fixes must exercise delayed or concurrent requests across the relevant boundary.
- Never bypass, weaken, or relabel a failing blocking check to deliver code. If required tooling, source, credentials, or an environment is unavailable, report the exact blocker and the unexecuted checks. Do not present the release as ready; any requested intermediate code must be explicitly marked UNVERIFIED / NOT READY FOR DEPLOYMENT.
- Every delivery must summarize the tests actually executed, their results, environment and evidence level, and any remaining unexecuted checks. Distinguish EXECUTED, MODELLED, and BROWSER-VALIDATED evidence; do not report a planned or simulated check as a live staging pass.
- Automate repeatable staging scenarios wherever practical. Manual phone tests supplement automation for physical-device behavior such as operating-system suspension, installed-app reopening, and connectivity transitions; they do not replace automated coverage of behavior that can be tested automatically.
- Procedure-only documentation edits require a content/diff verification, rather than an unnecessary application test suite.

## Viewport and the bottom nav (standing rule, 199.4)

- The installed app's shell is sized to the **layout viewport** (`window.innerHeight`), never `visualViewport.height`, which iOS leaves stale in Home Screen apps (readout 2026-10-05: innerHeight 894, visualVP_h 611, no keyboard — the nav sat 283 px above the bottom). A Safari tab uses the visual viewport to follow the toolbar. `lib/viewport-height.ts` is the one decision; `ci/check_shell_geometry.py` fails the build if `--app-h` is sized from the visual viewport again.
- Keyboard handling (`data-kb`) is gated on a **focused editable element** (`lib/viewport-editable.ts`), never on a pixel gap alone.
- Any display or viewport change is verified on the device with VIEWPORT DIAG (Admin → Diagnostics): installed → `appH_var == innerHeight` and `navBottom == innerHeight`. The readout from any incident goes into the release note. A screenshot is not evidence.

## Public routes (share links) and scrolling (standing rule, 201.3)

- Public share routes are **bypassed by the service worker** (`shouldBypass()` in `public/sw.js`): public reports must use current server responses rather than a cached app shell. They also carry **server-side metadata** (`layout.tsx` + `generateMetadata`) so chat previews name the game, and show `APP_VERSION` in the footer.
- `html`/`body` are locked (`overflow: hidden`, `body { position: fixed }`) for iOS bounce prevention. Any page rendered outside `.app-shell` — `/live`, `/lineup`, any future share link — must own its scroll container: `className="live-scroll"` (position fixed, inset 0, overflow-y auto). Without it the page does not scroll and taps below the fold hit nothing. `ci/check_public_routes_scroll.py` enforces it.

## Unfinished matches (212.198, owner, Dec 27)
- When a game is ended, a match with **at least 9 holes played counts as it stands** (2 up after 14 = won 2 up; level = halved). Fewer than 9: **no result** — nobody wins, nothing is halved, no record is kept, and in a Ryder Cup its points leave the total, so the score needed to win drops. Same rule in and out of a Cup, every match format. A nine-hole game needs all nine (or a lead that can't be caught).
- A match between two tee groups (a Colosseum's, singles across groups) is the holes **both** groups played. Within one group, a score missing on a hole the group played still loses it (212.143).
- **Scramble strokes** (212.223, owner Jan 1; USGA Appendix C): in a match the lower team plays off 0, the other gets the difference (`lib/scramble` `scrambleMatchStrokes`, applied inside the match engine; `scrambleTeamStrokesFor` for a card's marks). One leaderboard: full team handicaps. `handicap` on a team is its own, `strokes` is what it plays with; never score a match from `handicap`.
- **Stroke marks** (212.223, owner Jan 1): triangle top left, square middle left, dot bottom left on EVERY card, an absent one leaving its place empty. A card uses `StrokeMarks` (components/ui) and names them with `strokeKeyLabel`; none draws its own.
- **A team v team scramble's matches and tee groups are separate** (212.210, owner). `games.foursomes` says who plays whom; `game_players.tee_group` who goes out together. Never work one out from the other. Tee groups come from `lib/scramble-teams` `matchTeeGroups` (a team never splits, at most 4 in a group, the organizer's pick wins where it fits). Results use `lib/scramble` `scrambleMatchHoles`: teams in different groups are scored over the holes both have played. A card takes scores only for the teams in its own group.
- One place decides: `matchCloseoutStatus` (lib/golf) with `closed`; `lib/game-matches` is the one list of a game's matches. Never re-derive "decided" from thru and lead. Applies to past games too (nothing is stored).
- **A Ryder Cup ends by itself** (212.199, 0265): schedule locked and the last session's game ended. The database owns `competitions.status`; the app never sets it. Reopening a game, unlocking, or adding a session puts it back in progress. Each player is told once (type cup_final), and again only if the result changes. Words come from lib/cup-report (`cupState`, `cupScoreLine`): never write "won" from a lead.
- **Nobody types a Cup session's match count** (212.200, 0266): it comes from the two teams when the session is added, then the matchups, then the game. Create never blocks because the number differs; it says what the Cup total becomes. With the schedule locked the count still follows, logged, until the session's first score (after that it can only go down). Points for each match stay the organizer's, per session, and stay locked.
- **Removing a matchup**: the organizer any of them; a captain only one the other side hasn't filled. A half-filled matchup stops Create: finish it or remove it.
- **A session's game is made of the captains' matchups, in every format** (212.211): `planToLineup` hands over `matches`; Create never suggests teams over them.
- **Nothing already set is replaced or cancelled on one tap** (212.211): making matchups or teams again, or cancelling a tee time, asks first (`askConfirm`).
- **Replace a player** (0265 `replace_game_player`) works until the first score and is one step: never remove-then-add, which loses the matchup.
- Group n plays the nth tee time, in the order entered (components/game/group-times; 0264 in notices).

## Lessons become guards (standing rule, 201.4)

- An incident that could recur becomes an executable guard — in `npm run guards` or the full-chain assertions — negative-tested with a deliberate violation, in the release that fixes it. A comment or release note explains the why; it never carries the enforcement. Current set: `ci/check_recurrence_guards.py` (server time formatting, NULL-safe SQL assertions, `is_admin()` arity, OS-assigned CI ports), `ci/check_public_routes_scroll.py`, `ci/assert-no-rpc-overloads.sql`, `ci/check_shell_geometry.py` (layout-viewport rule).


## 212.77 candidate — agreed audit follow-up

212.77 is deployed per user confirmation on November 1, 2026: target-club settlement membership; ended-card clearing restriction; public manual-handicap source/notice; report identity/current readable profile names. Historical names and published reports are preserved. The user confirmed CI and staging tests, skipped manual name testing and deferred public-link testing. The original RELEASE_VERIFICATION_212.77.md records its earlier candidate evidence.


## 212.78 candidate — missing-handicap comparison

Manual course handicap is authoritative for differential comparisons via a game-specific equivalent index using the saved course par, tee rating and slope. Without an entered manual value, use a real recorded game-row index (including explicit0); missing is unavailable, never scratch. No profile writes, stored round changes or 9-hole comparison expansion. See RELEASE_VERIFICATION_212.78.md. Application deployment remains pending; this is a new fix beyond 212.77.

## Automatic app updates (212.84 — supersedes212.79–212.83 update deferral)
- Install workers automatically. A successful fresh navigation uses current network HTML; a complete cached shell is the offline fallback.
- No manual Update action, unfinished-round gate, pending-score checklist or readiness veto from another window.
- Do not force-reload an open scoring document on deployment, controller changes, focus or a visibility change. The new code loads on a fresh open/refresh. Returning to a suspended document keeps it running.
- Preserve local drafts, score outboxes, watermarks and recovery archives. Updating never clears or uploads scores. Keep single-primary-device and database write guards unchanged.
- Warm initial scripts/styles before committing an offline HTML shell. Cache-write errors must not block successful online navigation. Retain older assets while another/older document may need them; prune only from a sole current-version document with a complete cached shell.
- Public share/API/auth/version requests bypass the offline cache.
- Deliver FULL source ZIPs. Require local lifecycle/real-browser upgrade/offline checks, GitHub CI and staging integration before production.

## Saved recap stats (212.81)
- Game fairways are hit/miss/left/right strings, never Boolean flags. Missing/invalid stats are unavailable; recorded zero putts or all misses remain valid.
- A full stat card must cover every scheduled eligible hole; trailing array entries cannot compensate for missing holes.
- Stat tests assert exact winners and values through app/share/email, using typed production-shaped fixtures. Tile presence alone is insufficient.
- Bounce-back names and hole/score descriptions stay paired. Streaks count pars or better; clock spans are scoring windows, not measured tee-to-putt durations.

## Member feature guide (212.85)
When shipping a member-facing feature, review lib/capabilities.json and the relevant HelpSearch answers. Regenerate both public one-pager PDFs and marketing/onepager-content.txt from the shared source. The supported-format guard must cover every GAME_TYPES entry in the guide and the Formats answer. Describe implemented behavior and preserve edition restrictions. Automatic updates remain quiet: no release/update banner. Member education can use a separately reviewed monthly feature email; this rule does not authorize automatic email sends.

## Chart label clearance — 212.95

Use the shared chart-axis policy and Recharts automatic axis width. Keep text at least 11px. Labels must fit their chart and must not overlap labels from either axis; the browser regression requires at least 8px between opposite-axis label bounds. Keep a separate label row and preserve plotting height rather than shrinking text. Keep each point/round and its original statistics; date labels never aggregate the data. ci/test-chart-layout.cjs checks the actual components with modelled reads.

<!-- 212.102: Organizer tee options and saving share the same validated source; no global rule changes. -->


## Pre-release run (212.125)

Before packaging, run every lane GitHub runs (.github/workflows/ci.yml), in this order: `npm test`, then `npm run guards`
(after the suite has FINISHED — the assertion guard reads its report), `npm run ci:app` (the application lane — longer
than a 5-minute shell limit, so run it in the background and wait), `npm run test:charts`, `npm run test:diagnostics`,
`npm run build`. The database lane (ci/test_fresh_db_rebuild.sh) needs Postgres and runs only on GitHub — for a release
with a migration or SQL test, say so in the hand-off. 212.124 shipped after skipping ci:app and failed there.

## Scoring take-over and net bases (212.150, owner Dec 13, 2026)

- **Say the team once** (212.216, owner Dec 31): as a heading, a column, or a side of a match that always has the same team on the left. The team's name after a player's name (TeamTag) is only for a list that mixes both teams and can't be split; a ranking of both teams has the colour in front of the name and a key above (TeamBar, TeamKey).
- **No course handicap before a tee is picked** (212.216): tee times and their WhatsApp summary show the index.
- **Who can fix a score** (212.216, owner Dec 31: "it is after all their club"): the organizer, a system admin, and an active club admin of the game's own club (0272). Live: by taking over the group. Ended: directly, with Correct scores on (0272 refuses an admin's save without it, so scores a phone kept offline can't change a finished result), and they can post the rounds again; the organizer is told when they do. Club admins see all of their club's games in the Games list. Scores, stats and the round clock only, never handicaps, tees, teams or settings; always in the score history under their own name.
- **A round that came from a game is corrected in the game** (212.221), by the organizer, a club admin or a system admin with Correct scores, never on the round alone: the result, the card and the posted round must say the same.
- **A name in a game stays the name it was played under** (0233, 212.77). A member's new name shows on his profile, in his club and in games made afterwards.
- **Joining with a code** brings the member's handicap in BNN and the organizer's tee (212.221, lib/join-game); he is only asked when BNN has no handicap for him.
- **A Ryder Cup tee time is for the Cup's players only** (212.217, owner Dec 31): no guests, and there is one kind of it: a club tee time is made the Cup's on Tee Times (Edit, "A Cup"), after a question that names who comes off (0274).
- **Tee Times list** (212.222): date, then first tee-off time (`lib/tee-clock`), everywhere. A Ryder Cup's tee times are a group of their own only when there are two or more. Only whoever the tee time is for is asked to answer (`fieldFor`).
- **The bet and split belong to the posted winnings** (212.222): `expenses.bet_terms`. Scores are compared at the bet that was posted; a changed amount on the screen is never called a changed score.
- **A score differential is a tenth everywhere** (212.222, Rule 5.1, owner "match GHIN"): `differentialParts().total`. A nine is rounded once, after its other nine is added.
- **Merging clubs loses nothing** (0278): every table with a `group_id` moves, and the merge is undone if anything is left. A new table that belongs to a club needs nothing more unless it has a unique rule per club.
- **A list offers only what may be chosen** (owner, Jan 1). Its test has something in the data that must not be offered, and compares the whole list. A side contest result: players in the game. A guest's host: a member playing in the game.
- **Add session lists only this Cup's own tee times that are still to be played** (212.221, owner Jan 1). Never a club or invite-only tee time, a past one, one whose game exists (finished or not, whatever its date), or one another session uses. Editing a session always keeps its own in the list.
- **Whoever keeps the card now, their card stands** (212.217, owner Dec 31): anybody in the group may take over, without asking. The old phone's unsent scores for it are dropped to the recovery copy (`handOverBackup`, lib/draft), never merged and never compared by time.
- **A round's strokes are out of 18 unless it is a nine** (212.217): on 10 to 17 holes each hole has the strokes of its own stroke index; points are those scored, never scaled up, with the hole count beside them. `allocateStrokes` completes the list; a new screen that shows a round goes into lib/one-round-every-screen.test.ts.
- **Season standings compare like with like** (212.217): best gross and average points over 18-hole games only.
- **A failed list says why** (212.220, owner Dec 31): `loadFailureReason` in lib/errors; never "check your signal" for a fault of the app's own. A table without an `id` needs its key in ORDER (lib/fetch-all).
- **One scorer per tee group.** The organizer, a system admin or a club admin of the game's club may take over a group's scoring on a live game, fix it, and hand it back. While held, only the holder can save that group's scores (server-enforced, 0248). Members' own stats stay theirs.
- **Recap nets are at the game's allowance** (the playing handicap — course handicap × allowance, rounded once, as the matches). Standout rounds stay at the full course handicap.
- **A game round's email is at the game's allowance throughout** (net, position, net birdies, scorecard) and adds the net at the full course handicap; a solo round or 100% game is at the full course handicap and says so. The email's change fingerprint keeps the full-handicap figures.
- **Rounds, the dashboard, personal bests and Season standings are at the full course handicap.** Beside a game's net, the net personal best is labelled "(full handicap)"; the standings say so under the table.
- **A player with two opponents has a column for each** (212.202): the lone player of a Trifecta 2 v 1, and a singles player with a second match. One score, entered once; the strokes and net are that match's. The strokes come from strokeSets with the opponent named, never from the first pairing found.
- **Tees are listed Men's then Women's, hardest first** (212.206, owner Dec 29): rating, then slope, then yardage; one shared list
  (lib/tee-order, components/tee-picker). A tee is picked by its position in the saved list, so the saved list is never reordered.
- **A public page keeps its last good copy** (212.206): one failed refresh changes nothing; from the second it says how old it is. Only the
  server's own answer makes a link "not available" (lib/public-feed).
- **The tee time says who plays, the organizer included** (212.211): a game made from one ticks only those who are In. An organizer who isn't can tick themselves in.
- **The waitlist isn't playing** (212.206, owner Dec 29): In, in signup order, one spot each plus one per guest, up to the tee time's spots; the
  rest wait. One rule: 0267 `tee_time_field` decides, lib/tee-field shows it. Nobody waiting is newly paired; one already paired is
  named, never dropped quietly, and blocks Confirm and Create.
- **Whoever plays along is not in the game** (212.206, owner Dec 29: "they win nothing"): in every format no skin, place, point, match or
  side contest, and their score can't tie anyone else's. The card is kept. Engines score `inTheGame(players)` (lib/game-types).
- **Public pages lay results out, they never work one out** (212.205). The feed becomes the app's rows in lib/live-game only, typed so a
  forgotten field fails the build; results come from the app's engines through lib/live-results. When two screens report the same
  match they use the same calculated result. CI: check_live_page_one_result.
- **Random scores are for testing only** (212.203): offered on staging and in the App Testing club's games (by its id), never in any other club; checked again before saving.

## Testing by clicking through the app (212.211, owner, Dec 30)
- **The default for every release**: run the built app in a real browser, one browser per member, over a scratch database, and follow the process that was added or changed, and what depends on it, from start to finish along each branch: cancel, change, no signal, a save refused, an answer lost, the app closed and reopened. Not the whole app each time.
- **The whole app** once a quarter, and before a big event, a large production merge or a package upgrade; one of those counts as that quarter's run.
- Check what was saved against what the people chose, not only that something was saved. Make their choices differ from what the app would suggest by itself.
- The scripts are in `ci/clicks` (README there). A new or changed process gets its paths in the same release.

## The scoring engine has a referee (212.212, owner, Dec 30)
- `lib/scoring-referee.ts` scores games from the rules alone. It must never import from the app or be "simplified" by calling lib/golf. A change to a scoring rule is made in both, and a new format is added to both.
- The two disagree: show the owner the game hole by hole before changing either.
- **Round only through `exactly()`** (lib/golf): a decimal sum can sit a hair under a half. .5 goes up.
- **Individual skins, game ended:** a player with no score on a hole the field got to is out of that skin; the others play for it.
- A format's name comes from `gameTypeLabel` (lib/game-create), points in a Ryder Cup from `fmtCompetitionPoints`: never the stored word, never a decimal.

## Nine-hole handicaps (212.213, owner, Dec 30)
- USGA Rule 6.1b, as GHIN: half the index to one decimal x the nine's slope / 113 + the nine's rating - its par, rounded once, after the allowance. No nine-hole ratings on the tee: the same with the 18-hole slope and half of (rating - par), and it is called **Estimated** wherever it is explained. Never ask for nine-hole ratings: scorecards don't have them.
- One formula in the app (`nineHandicapExact`, lib/golf), one in the database (`nine_handicap_exact`, 0271), one in the referee. The same table of cases is in lib/nine-holes.test.tsx and ci/assert-nine-hole-handicaps.sql: change both.
- `game_players.nine` and `rounds.nines` are written by the server only.
- Nine holes are never set against an 18-hole rating: read a saved round's rating, slope, par and handicap through `handicapView`.
- Nobody waits for a player marked no-show.
- **10 to 17 holes** (212.214, owner): each hole not played counts as par plus (course handicap + 3) / 18, "a typical finish" (lib/golf `typicalFinish`, `differentialParts`). Not net par. BNN's estimate, since the USGA doesn't publish its figures: say so where it is explained. Nine holes: half of (index + 3) for the other nine. Never in a game.
- **Save numbers never go down on a phone** (212.215): the last one is kept in its storage (lib/save-numbers), and an answer of `late` is never treated as saved.
- **The allowance a format starts at lives in one place** (212.215): `defaultAllowanceFor`, lib/game-create. Four-ball 90% (match play, USGA), trifecta 90% (212.216; from a Ryder Cup session too), alternate shot 50%, the rest 100%; a Lowdown's follows its team size. A starting figure only: the organizer can change it, and existing games are never changed.
- **An estimate is shown where it is made**: before a round or game is ended early, on the round's page, and in "How it's calculated", in strokes over par, never as a bare number of strokes. All read `differentialParts`.
