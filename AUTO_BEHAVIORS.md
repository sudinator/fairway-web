## Current update policy —212.84
Workers install automatically. A fresh online open/refresh uses current network code; an already-open document keeps running without a forced reload, even after focus/controller changes. Unfinished games, drafts and old backup confirmations do not gate updates. Offline scoring restores the last complete cached shell and saved score data. Updates never remove scores or automatically upload them. This supersedes older update-deferral notes; normal game/round auto-completion rules below are unchanged.

# BNN — things the app does automatically (no explicit tap)

Built by reading the current code at v176.3 (components/, lib/, app/, migrations/). This is a
verified catalogue, not a memory dump; where a behaviour lives in a Postgres function I read the
function body. It is organised by how much it can surprise you: first the things that **change your
data**, then things that **reload/refresh the screen**, then **server-scheduled jobs** and
**database triggers**, and finally a list of things that are explicitly **NOT** automatic.

If any single item here shouldn't be automatic, say so and I'll gate it behind a tap or remove it.

---

## A. Automatically CHANGES your data (highest interest)

**A1 · Auto-finish stale complete rounds** — `finish_stale_rounds()` (migration 0083), called on every
home-screen load (`components/home.tsx`, self-throttled to once/hour server-side). Any *in-progress*
round that is 24h+ old **and has all 18 holes scored** is flipped to `final`, stamped
`finished_by = 'system:auto'`, and from then on counts toward your stats and handicap. Partial rounds
(fewer than 18 holes) are left alone. Rationale: rescue rounds you finished but never tapped "Finish".
Not gated — it just happens when you open the app.

**A2 · Auto-complete stale fully-scored games** — `sweep_stale_games()` (0103, revised by 0106), also called on
home load (once/hour). For any non-ended game created in the last 30 days where **every player who has
entered anything has entered all holes**, once it's past the end of its Eastern-time day the game is
auto-ended — which **posts each player's round into their history** (and thus handicap). So a round can
appear in your Rounds tab without you ending the game yourself. Not gated.

Current exclusions (0106): test clubs are skipped entirely; games outside the last 30 creation-days are skipped; any partially scored member card prevents completion. The timing is the next Eastern midnight after `scored_at` was first stamped by the sweep, not 24–48 hours since last play. The legacy eligibility reads member `game_players.scores` arrays; it does not evaluate Alternate Shot/Scramble shared-ball rows. This is not a blanket age-based close/archive rule for partial, empty or abandoned games. Use diagnostics/staging-stale-games.sql to inspect actual rows, deployed definitions and job state without calling the sweep.


**A3 · Auto-record your round when an ended game opens** — `recordMyGameRound()` (components/tournaments.tsx),
run from a `useEffect` when you open a game that's already ended. Writes *your* game scorecard into your
Rounds history (dedup-guarded by `game_id`, so re-opening updates in place rather than duplicating). This
is the normal game→history path; it fires on open, not on a tap.

**A4 · Live round autosave** — components/round-editor.tsx. As you tap each hole it (a) writes a draft to
this device's storage synchronously and (b) schedules a background save to the server, and it re-flushes
on tab-hide / freeze / page-hide (iOS can drop a write on a screen-lock otherwise). This only persists
*your own* entries; it's what lets you lock your phone mid-round and come back to the same card.

**A5 · In-progress round row is created/adopted for you** — components/round-editor.tsx `ensureRoundId()`.
The first score you enter silently creates an `in_progress` round on the server (or adopts an existing
one from the last 12h) so autosave has somewhere to land. In-progress rounds are ignored by all stats and
handicap math until finalized (see A1), so this never affects your numbers on its own.

**A6 · Offline outbox drain** — components/tournaments.tsx, every 20s. Score writes you made while offline
sit in a queue and are flushed to the server automatically when the connection returns. It only completes
writes you already made; it never invents data.

**A7 · Achievement / player-card reconcile** — `syncBadges` / `syncPlayerCard` (components/home.tsx), run
whenever your rounds change. Idempotent recompute of your badges and shared player card; also acts as a
one-time backfill of history. No score or handicap data is changed — only derived badge/card records.

**A8 · Unsyncable entries are cleared (212.135, owner decision)** — lib/sign-out `retireUnsyncable`, run when
Profile opens and before a sign-out; components/tournaments.tsx when a game room is opened online. A score
entry on this phone for a game the server has DELETED, or has ENDED, can never be sent (the room refuses
scores for an ended game; a deleted one has nowhere to go). Such entries are archived to the recovery copy
(Profile → Download saved scores), then removed, and the Profile row says so in one line ("Unsynced entries
for 1 deleted game were cleared…"). A deleted game's local snapshot goes too, so it can no longer be opened
from this phone. Nothing is cleared on a guess: offline, or when the server cannot be asked, the entries
stay. Entries for ACTIVE games are never touched — those still sync when the scorecard is opened.

---

## B. Automatically RELOADS or REFRESHES the screen

**B1 · PWA update check** — components/register-sw.tsx. Checks for a new deployment every 30 minutes and
on focus / tab-visible / page-show / load. This only *detects* — it surfaces the "A new version is
available — [Update]" banner. As of v176.3 it never activates a new version on its own.

**B2 · Reload after an applied update** — components/register-sw.tsx `controllerchange` → one reload. This
now only fires *after you tap Update* (in the banner or the Manage card). This was the v176.3 fix: before
it, the Manage "App version & updates" card auto-applied on open. Fixed.

**B3 · Game scorecard auto-refresh** — components/tournaments.tsx. A 60-second poll plus a realtime
subscription (~1s) on the game so you see other players' scores land live. Both are guarded so they never
overwrite a score you're in the middle of entering. Read-only re-fetch; changes nothing.

**B4 · Side-contests realtime** — components/contests-view.tsx (shipped in the recent contests work).
Subscribes to the contest tables and re-fetches when an entry changes, so leaders update live. Read-only.

**B5 · Tee-times realtime** — components/tee-times.tsx. Subscribes and refreshes RSVPs live. Read-only.

**B6 · Public live-leaderboard page** — app/live/[token]/page.tsx, refreshes every 25s. A read-only shared
link; no login, no writes.

**B7 · Club/edition switch reload** — components/groups.tsx. Switching the active club mirror triggers a
full page reload. This one is user-initiated (you tap to switch), listed for completeness.

---

## C. Server-scheduled jobs (pg_cron — run on Supabase, not your device)

- **push-subscription-prune** (daily 08:41 UTC, 0170): deletes push endpoints not seen for 60 days. A device that still uses the app re-enrols itself on its next open; a dead endpoint stops being counted and stops receiving wasted sends.

**C1 · Tee reminders** — every 15 min (`send_tee_reminders`, migration 0074). Inserts reminder
notifications for upcoming tee times. Only writes notification rows.

**C2 · Friction sweep** — daily 08:17 (`sweep_friction`, migration 0092). Flags data-integrity anomalies
for admin review and auto-resolves any earlier flag whose data has since been cleaned. Admin-facing;
touches only the friction ledger, not your rounds.

**C3 · Purge old notifications** — daily 04:23 (`purge_old_notifications`, migration 0095). Deletes stale
notification rows only.

Note: A1/A2 (auto-finish) are **not** cron — they run opportunistically when someone opens the app, and
are throttled server-side to once/hour. There is no background process finishing your rounds while the app
is closed.

---

## D. Database triggers (fire automatically on data changes)

**D0 · Activity rows are stamped with the device (212.135, owner)** — `activity_log_stamp_device` BEFORE INSERT on
activity_log. Every row written during a request (by the app or by a server function) gains `details.device`
= {id, name, token} from the request headers the app sends: a per-installation id, a readable name ("iPhone -
home-screen app"), the scoring-device token. Rows written by scheduled jobs carry none. Admin → Activity shows
the name on each row. It names a device, never a person; only system admins can read the log.

**D1 · Sand and penalties follow the hole-stats rule (212.148, owner)** — `normalize_hole_stats` BEFORE INSERT/UPDATE
on holes. On every save of a hole: if it has putts, a fairway, a penalty or a bunker, an empty penalty becomes 0 and
an empty bunker becomes "no"; otherwise both are set to empty (unknown) — including a bare 0 penalty with nothing else
on the hole. Migration 0246 applied the same rule once to every existing hole. Strokes are never touched.

**D2 · A group's start hole is worked out as it scores (212.149, owner)** — `track_start_holes` AFTER INSERT on
score_audit. On every score write the server re-reads when each hole of the group was first scored and stores the hole
the group teed off on (game_players.start_hole); matches, skins carry-overs and the scorecard's played-through follow
it. Moving a player to another tee group works both groups out again. Migration 0247 applied it once to every past
game with audited scores, and moved every complete card's
clock_end to the time its last hole was first scored (it had been stamped when hole 18 was scored).

**D4 · A scramble or alternate-shot group's start hole is worked out as it scores (212.152, owner)** — on every team-score
save the server re-reads when each of the group's holes was first scored and stores the hole the group teed off on
(game_players.start_hole) — a shotgun gives each group its own; a group with too little to go on takes the start most
groups share. Migration 0250 applied it once to every past scramble and alternate-shot game. When a scramble match's two teams are
in different tee groups, each team's start is worked out from its own scores (0269, 212.210).

**D3 · Who may save a held group's scores (212.150, owner)** — after the organizer or a system admin taps "Take over
scoring" for a tee group, the server records them as that group's holder (games.organizer_scoring_holders) and from then
on refuses score saves from anyone else in that group — the old marker, other players, even the organizer when an admin
holds it — until the holder hands back. Nothing changes data on its own: take-over and hand-back are always a tap.

These run inside Postgres when rows change. They're infrastructure/notification plumbing, not gameplay:
- Notifications auto-created on: being added to a game, money owed, a tee time posted, a bet posted, a
  game finishing, a club-member joining (each de-duped; all default to in-app).
- Audit-log rows written on money and course/handicap changes (`group_activity`, `money_audit`).
- Freeze/guard triggers that *block* edits to closed money events and protect privileged columns.
- Tee-time sequence numbers assigned on insert; expired support sessions cleaned up.

---

## E. NOT automatic — these always require an explicit tap

For contrast, none of the following ever happen on their own: deleting a round (soft-delete, with a
game-linked warning), marking a partial round complete, ending a game, logging a side-contest result, emailing you your data (Profile → Your data, once a day),
recording a settlement / marking money paid, creating a game or tee time, changing anyone's handicap,
posting a bet, or posting to GHIN. All are button-driven and confirmable.

---

## Proposed standing rule

Any change that alters existing behaviour — and especially anything in sections A or B above (acts
without a tap, or reloads/refreshes) — gets called out explicitly in chat and in a dedicated
"Behaviour changes" heading in DEPLOY_NOTES, separate from features and fixes. Auto-anything is the
highest-risk category and never gets folded silently into a "reliability improvement" again.
