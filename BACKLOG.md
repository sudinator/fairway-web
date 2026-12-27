## 212.187 — next: Lowdown groups step (any 2–4 mix, teams unchanged) and Lowdown match ledger (hole by hole, both teams' counted scores) — owner's items 3 and 4, mocked up on the 212.187 card

## 212.186 — plays along
- Done (owner, Dec 27): a player who plays along (own card, counts for nothing); the Cup session's planned matches follow what was made, logged, even when locked.
- Later: a plays-along player's own-card round in a Cup singles game shows on the session's card but not on the public live Cup page's match list (by design); if captains want a "plays along" choice on the pairings panel itself (today: leave the player unplaced), add it there.

## Backlog review — Nov 15, 2026 (owner: "most of these have been addressed"; checked against the code)

**Done — verified in the code base (212.110):**
- Personal bests: the dashboard card (variant C) and the "new personal best" celebration in the recap and round email — 212.73.
- Game recap: segments, side contests in the email, stats and streaks, standouts on the share image, no money anywhere — 212.71; field line, trifecta results, Cup points on the recap — 212.72–212.76.
- Standouts include players with a MANUAL course handicap and no index (gameComparisonIndex: the equivalent index from the manual figure) — the Nov 1 case (PJ, Rajat). The 8-player field / own-index switch is still in place — see Open.
- Test clubs out of every stat (head-to-head, Season Wrapped, club reports) — 0231 / 212.70.
- A name change reaches every game row (0232), and 0233 keeps the original names on existing game records — 212.76 / 212.77.
- One source for a live player's course handicap, with a CI guard and a round-trip test; the handicap-source rules written down (APP_RULES "Handicap figures") — 212.76.
- Agreed audit fixes (212.77, migration 0233): settlement submissions need active target-club membership; participant edits rejected and clearing completed on ended games; manual course-handicap authority in the public game / Cup feeds; reporting identities consolidated by user id. Ticked below.
- Organizer-chosen team colours — the compact team card in Create (212.44) and Manage Game let the organizer set names and colours.
- Courses → Add a course manually — present in Round setup (round-setup.tsx: "＋ Add a course manually").
- Ryder Cup sessions in the one-step Create flow, v1.0 parity for all 32 scenarios — 212.68–212.69.
- Summary filter on the display rules; line-up title's doubled date; a description for the live link — 212.110.

**Open (still needed):**
- DONE 212.149: **Shotgun / back-nine starts — play order for matches and the round clock** (owner, Dec 12, production game 795575 started on 10). Matches run and close out in hole-number order (lib/golf matchProgress), and clock_end is stamped when hole 18 is scored (tournaments.tsx), not the group's last hole. Decided: fix all games incl. past (no money impact); nines/sixes stay by hole number; the server records each tee group's start hole at its first score, old games read from score_audit. Walk through downstream effects and list changed past results before building. Inspection SQL: docs/sql/inspect_game_play_order.sql. Details: project doc todo/next-release.md §1.
- DONE 212.126: **Games list: richer rows** — format, players, date; once FINAL your place or match result and your own line (gross, points, differential, net birdies); team result for shared-ball formats; no money.
- DONE 212.153 / 212.154: **Node 22 → 26** (212.153, with ESLint 10, jsdom 31, @types/node 26; eslint-config-next removed as unused) and **web-push 3 → 4 + nodemailer 10.0.14 → 10.6.11** (212.154); **212.155** the minors (Next 16.5.3, recharts 3.11, supabase-js 2.121) and all five npm advisories cleared. Owner, Dec 22: nodemailer 11 (released that day with three same-day patches) deferred to its own drop in mid-January. Production test for 212.154: Send a test push + one solo round in the test club right after the deploy; not Dec 29–31.
- DONE 212.156: **nightly production backup** (`backup-production` workflow; Supabase free plan has none — owner, Dec 23), restored every night into a scratch Postgres and checked by `ci/backup_invariants.sql`; failed scheduled jobs listed from `cron.job_run_details`. See docs/BACKUPS.md. **Next, 212.157 (owner's design, Dec 23): mirror each night's backup into staging** (reset staging, load the dump incl. `auth`, apply staging's pending migrations = a nightly rehearsal of the production deploy on real data, run the invariants, re-create the test club + test account from a script), plus the Admin → Diagnostics line for backup/cron status. No production-restore button (owner): restores are done with the developer, from a backup seen on staging first. Then: Supabase CLI 2.101 → 3.x (CI only; grants), nodemailer 11 (mid-Jan), Playwright 1.66, html-to-image 2.
- DONE 212.157: **test-club rounds reached the Rounds list and the BNN index** (owner, Dec 23) — 0106's guard was lost when 0109/0110/0139/0161 recreated the posting function; 0251 restores it AND adds a trigger on `rounds` (the table is the one rule); repair script soft-deletes the rows already posted. Lesson → guard: ci/assert-test-club-rounds.sql through the real path, negative-tested.
- DONE 212.158: **the test club is an island — proven** (owner, Dec 23): ci/assert-test-club-island.sql snapshots 38 cross-club reads before/after a test club's twin activity (must be identical); ci/check_test_club_island.py keeps app-side readers filtered. Closed: Standout watch and the "you're in a game here" nag saw App Testing games. By design still visible to admins: account merge preview, game oversight, admin to-dos; notifications stay inside the test club (push testing).
- DONE 212.184: team name after each player in groups/matchups/scramble builders
- DONE 212.183: Cup tee time without a session → no club create, points to the Cup
- DONE 212.182: Cup session Create Game lists the roster, sign-ups preselected, roster players addable
- DONE 212.180: scan a scorecard (photo/PDF → Gemini → reviewed grid → course); no migration
- DONE 212.179: tee times C — invite-only tee times (alphabetical avatar picker), invite more / open to the club, types per club with a default (Club game to start); migration 0260
- DONE 212.178: trip sign-ups B — captains' pairings per session (own side, confirm, play-along), uneven-side rules by format, seeded into Create Game, live Cup page shows the plan; migration 0259
- DONE 212.177: trip sign-ups A — tee times for every club, trip-only tee times (Cup roster audience), Cup session from a tee time with its field, captains; migration 0258
- DONE 212.176: the scoring-device banner names the primary device ("your iPhone (installed app), last active 3 min ago") — migration 0257
- DONE 212.175: Admin tab regrouped (four job groups + Needs attention strip) and one coloured emoji set (owner, Dec 25)
- DONE 212.174: club story rows under Clubs — published years only, two on show, "Earlier years" expander; "so far" row on staging alone
- DONE 212.173: Season Wrapped — one "SEE THE ROUNDS ›" row per card (option D, no underlines), sections list, labelled back pill, round/game back returns to the list then the card; club story standings say "club games"
- DONE 212.172: club story polish II (timer bar, formats + solo line, hole columns, tie ranks, % improvement by halves) + Season Wrapped club card tells game rounds from solo rounds filed under a club
- DONE 212.171: **Season Wrapped drill-down** (owner, Dec 25): every figure opens the rounds/holes/games behind it; one shared story player (20 s, countdown, arrows, pause) for both stories
- DONE 212.170: **club story polish** (owner, Dec 25): 20 s timer + arrows + pause, dynamic ladder, top-5/top-3 lists, best rounds with course/date and gross in brackets, "so far" link under Clubs via /api/club-story
- DONE 212.169: **club story in rounds** (owner, Dec 24): how much golf the club played collectively — every member round, ladder, strokes, gross/net bands, hole by hole; supersedes 212.168 before it ships
- DONE 212.168: **"Club 2026" story** (owner, Dec 24): the club's year as an in-app story, Dec 31 at noon (three hours after Wrapped), via the club-report pipeline (`<year>-YEAR` period, never emailed); club-page card, deep link, admin preview. Fallback send date if not on production by Dec 28: January 4.
- DONE 212.164: **System health in Admin + failed-job push** (owner, Dec 24): ops_runs/ops_record/get_system_health (0252); the backup job records itself and the latest mirror; ops_alert push to active system admins. Still open from the operations list: UptimeRobot for "is it up" (owner-side, ten minutes), email alerts beyond GitHub's own (needs the in-app mailer; not built).
- DONE 212.163: **restore tooling** (owner, Dec 24): any backup date into staging (`mirror-staging` → backup_date); `restore-rows` (one game or one round from a dated backup into staging or production, dry run first); `restore-production` (typed phrase, pre-restore backup kept 90 days, same script in production mode). Still open from the operations list: Admin → Diagnostics health line (backup/mirror/cron/size), admin push + email on a red nightly job, UptimeRobot (owner-side setup).
- DONE 212.161: **staging mirrors production nightly** (owner, Dec 23: "staging gets overwritten nightly with production data"): `mirror-staging` runs after each backup — decrypts the artifact, empties staging's public schema, merges auth users (same ids both sides), restores with production's grants, drops webhook triggers, applies the staging branch's pending migrations on real data, runs the invariants. Follow-up: an Admin → Diagnostics line showing the last backup/mirror/cron result (needs a small table + RPC; the run summaries carry it for now).
- DONE 212.159: **backup artifact encrypted** (AES-256 via gpg --symmetric; secret `BNN_BACKUP_PASSPHRASE`, owner's password manager first); the nightly restore check runs on the decrypted artifact copy, so the passphrase on file is proven nightly. Owner, Dec 23.
- [ ] **Stale-index nudge** (owner, Nov 17): flag when the profile index is unchanged for 4 weeks AND the member has completed 2+ 18-hole rounds in the app since it last changed. Games: no member prompt — the organizer's line-up shows the flag (organizers manage game handicaps). Single rounds: round setup ASKS first (Update / Not now; "Not now" holds until another round is played). An admin's edit counts as an update; existing members start at the migration date.
- DONE 212.123: **Presentation B** (owner, Nov 17): one segmented control with SQUARE buttons (owner prefers them to rounded pills; the dashboard's Last 5/20/Season/All is the model) for every view/sort choice incl. the standings sort; the Personal bests card onto data rows (keep the hero figure); money section titles to Eyebrow. Add money and profile to the gallery first for before/after.
- DONE 212.123: **Presentation C**: a type scale (seven steps) and a realistic spacing scale (~8 values) with guards; a list-idiom guard.
- DONE 212.124: **Presentation D** — all 129 remaining native pop-ups replaced (D1 member/organizer, D2 admin); the guard now bans them.
- DONE 212.122: **Presentation A**: the confirm sheet and the member-facing migrations (42 sites) with the ratchet guard.
- DONE 212.116 / 212.117: **Season standings** — two tabs (Club games, Rounds), one sortable table each, top 5 with Show all, the Profile switch for sharing rounds (on by default); the quarterly report carries a snapshot from the games engine.
- [ ] **Stale handicap index nudge** (owner, Nov 17): a database timestamp set whenever profiles.handicap_index changes (an admin's edit counts the same as the player's); a prompt on opening a game you're in when the index is older than N weeks; a "last updated" column on the organizer's line-up.
- Parked: scorecard attestation after the game (non-blocking "Looks right / Query a hole" from the round email or a push; queries go to the organizer) — revisit for the Cup. Recurring guests → member invite: later.
- DROPPED (owner, Nov 15): smarter pairing suggestions — "this only makes sense once we have enough data in the system". Revisit when a season's worth of games exists.
- DONE 212.114: standouts heading names its basis (option 1).
- Season Wrapped — DONE (components/season-wrapped.tsx; dashboard and Rounds entries). Only the unapproved follow-up idea of a public per-golfer share link is unbuilt; the mid-December dry run is an event, not code.
- [ ] Head-to-head excludes cancelled rounds (Ebrahim Basrai) — no handling of cancelled / voided games found in lib/match-outcomes.
- Personal bests — DONE: the dashboard card lists every best, each opening its round (the separate "records list" page idea is unnecessary).
- Balanced matchups within a Cup session — DONE: balancedTeamMatchups (lib/grouping, strongest v strongest across the sides) via Create's "Build balanced matchups"; sessions use the one-step Create flow since 212.68.
- DROPPED (owner, Nov 17): the parity-job alert — the owner checks that every job is green on each pull request, and GitHub emails a failed run; no extra alert needed.
- DROPPED (owner, Nov 17): the Wipe button — "we dont need or want wipe - it has many follow through effects". Remove (account blocked, history kept) covers leaving, duplicates and bad actors; Merge covers duplicates. If a right-to-erasure request ever comes, build an ANONYMISE action then (other players' results must not change), never a delete.
- DONE 212.114: the skipped-hole check in the Rounds editor's entry card too.
- DONE already (confirmed Nov 17): Admin → Player admin shows every player's clubs to the app admin — migration 0202 added the is_admin() clause to group_members_select_visible; the October note predated it.
- [ ] Physical-phone validation items from 212.87–212.100 (update rollout, installed-app checks, Vercel protection on staging, the 212.97 incident) — owner's phone, not code.
- [ ] Repository housekeeping: the ~7.5 MB of root documents and historical verification records.

## 212.108 analytics follow-ups

Implemented: owner-approved inline descending-line filter icon + course/dependent-tee popup; qualified partnership results rate; minimum recorded-opportunity floors; explicit penalty confirmation with legacy unknowns, snapshot protection and edit invalidation. Preserve all earlier backlog items below. Before production: native 212.108 CI/Vercel staging and required feature checks, statistics data-profile review, actual 0234–0236 ledger reconciliation against reported production 212.101, staging-to-main verify and Production Ready/safe smoke check. No native result is inferred from local checks.

## 212.107 analytics cleanup

Implemented approved analytics corrections and repeat-use observability; definitions and limits in ANALYTICS_212.107.md. Release gates: native 212.107 GitHub/Supabase CI, Vercel staging feature/regression checks and existing production docs/sql/data_profile.sql review. Observe 28 days before interpreting new feature-return cohorts. Earlier deleted drafts/feature observations cannot be backfilled. Preserve all pre-existing course/setup backlog items below.

## 212.106.261114 — scheduler permission-test correction

Staging test candidate. Native GitHub/Supabase CI and Vercel staging validation remain blocking release gates; this is not production approval.

The concurrency helper directly updated provider-owned cron.job to pause and restore the daily job. Supabase rejects both writes, producing the two errors in the reported CI failure. Replace both writes with cron.alter_job, restore the original enabled state independently of fixture-cleanup success, and verify restoration. Extend the existing recurrence guard to reject direct scheduler metadata writes, including multiline SQL.

Local evidence includes the full 232-migration chain and a restricted non-superuser reproduction: the old helper fails with the two reported errors; the corrected helper passes actual competing sessions with initially enabled and disabled jobs; an injected setup failure remains a failure and restores the scheduler. These checks supplement the native Supabase gate.

No additional migration. All existing SQL migrations, including 0234, and application behavior source remain byte-identical to 212.105. Generated version metadata advances to 212.106. Analytics is paused and no analytics changes are included. See RELEASE_VERIFICATION_212.106.md.

## 212.105 — CI permission-call regression

Corrected in candidate: stale-game assertions repeat the documented 208.4 revoked-function-call failure pattern. Central privilege catalogue and recurrence guard extended. Confirm native GitHub/Supabase database lane before staging promotion. Analytics review paused at owner request; no analytics changes included.

## 212.104 — Agreed stale-game process implemented

- Daily 4 a.m. Eastern execution replaces the old app-open sweeps. Empty games delete seven days after later of created/play date; full cards complete after 24h scoring inactivity; partials go to organizer review; Test clubs excluded.
- Guests, no-shows, canonical team cards, 9/18 personal rounds, retry/rollback, score-write serialization, job history and Operations status are covered by the new migration-chain tests. Live staging validation and deployment remain pending.
- Existing unfinished cards begin with a conservative migration-time score-age baseline. Partial scores are preserved; meaningful financial/contest/history records are not treated as empty.

## 212.103 — Round recovery consolidation

- Implemented one yellow card per identified round; preserve local recovery and server management actions. Local recovery, browser and application checks passed; live staging validation pending.
- CI follow-up: investigate intermittent chart-tooltip Close tap timeout observed during local validation; unchanged baseline and candidate later passed. No chart test was weakened.
- Approved stale-game policy remains separate and unimplemented: daily 4 a.m. Eastern; empty game deletion seven days after later of created/scheduled date; completed cards after 24h scoring inactivity; partials for organizer review; Test clubs excluded.

## 212.102 — saved-tee selection correction

- Implemented a shared validated option list for Organizer tee selection and saving; regression checks cover round trips and failure/retry. Live staging validation remains pending.
- Stale-game policy proposal remains undecided: scheduled hourly execution, complete cards after inactivity, organizer review for partials, archive empty drafts. No policy/database change in this candidate.

# 212.101 candidate follow-up

- Same existing phone installation: keep 212.100 open through staging deployment; verify banner, Update now, actual 212.101 app/worker, retained success after banner expiry and saved scores. No replacement shortcut or storage clearing.
- Physical phone: summary match/no-reply clarity, refresh after offline/reconnect; context export/share/cancel/retry and optional-description reset after reopening; inspect exported JSON; disposable staging score/offline sync test still required.
- Original stuck installation: root trigger of protected-access expiry/redirect loop remains unresolved. A healthy second installation does not prove the old one recovered.

## 212.100 phone support reports — candidate

- [x] Shared local, exportable diagnostic history with account filtering, bounded storage, transport/save/update observations and memory fallback; existing recovery exports remain separate.
- [ ] On the existing working Home Screen installation: keep it open through the next staging release, verify banner → Update now → actual 212.100, then export through the phone share sheet/Files and review event version, worker version and ordinary workflow entries.
- [ ] Stage a disposable score-save/offline/reconnect scenario, export after reopening and confirm report/draft preservation. Complete protected same-installation recovery, GitHub/Vercel gates and a second actual release transition before production clearance.
- [ ] Original 212.97 session incident remains unresolved; support reports only start with this diagnostic-enabled code. Do not delete the original app/drafts or interpret missing older events as proof of no request.
- [ ] Repository housekeeping: separately review the ~7.5 MB of root documents and historical verification records in 212.99 for archiving; preserve CI regression fixtures and reproducibility. Source ZIP size is distinct from phone download size.

## 212.99 update reliability — candidate, not production-cleared

- [ ] Physical iPhone: update the existing working 212.98 installation to 212.99, verify the actual running version and preserved pending scores; no new shortcut.
- [ ] Physical iPhone: same-installation protected access renewal through normal navigation and Reconnect; save any in-memory entry first. Confirm no redirect loop and restored version checks. Repeat with a second real release before production.
- [ ] Public production-like origin: existing-installation update, server/offline failure and retry, older/sleeping window and active-entry preservation. Keep Vercel staging protection enabled.
- [ ] Original 212.97 incident remains open: Vercel CDN log shows /app-version.json HTTP 302 at Nov 12 20:29:25.854 GMT-5, request w4m88-1794533365854-734ad053b147. Logs omit Location/cookie state; initiating session event and Safari loop remain unproven. Do not sign out/clear local data to diagnose.
- [x] Implement redirect passthrough before saved navigation fallback and exclude followed-redirect shell caching; retain historical regression fixtures in mandatory CI. Local result is recorded in RELEASE_VERIFICATION_212.99.md, not evidence of live iPhone recovery.

## 212.98 — protected staging recovery validation

- [ ] Restore Vercel authentication protection by removing the staging-domain exception. Confirm an unauthorized browser is denied.
- [ ] Validate delivery of this candidate to the existing installed app with protection enabled. Do not claim an old client already has the new recovery link. Confirm deployment login from installed mode, return to the same app origin, working version checks, pending update banner and saved draft recovery. Safari login alone is not proof of installed-app authorization.
- [ ] Current version-check diagnostics and explicit recovery path implemented; live Vercel/iPhone behavior remains pending. No embedded bypass secret or public staging exception is required by the new code.

## 212.97 — installed staging update investigation

- [ ] Installed phone app reports 212.95 while the staging version endpoint reports 212.96 (build 0d002fec2ba4c77c211e9d88207783771fea4b15). Check version reportedly gives no visible response. Obtain the installed app's Latest version/status after a fresh check; verify its actual origin and Vercel authorization before changing update policy. Safari access alone does not prove the installed app's fetch succeeds. Preserve saved drafts; do not clear site data as a diagnostic.
- [ ] Run updated touch-tooltip CI and physical phone tests. Existing recent-form, CI timing and external release validation items below remain open.

## 212.96 — recent-form and CI speed validation

- [ ] Benchmark three warm-cache CI runs and one cold run on the same commit. Record total wall time, runner queue time, setup/cache time and all lane timings. Approximately three minutes remains a target, not a proven runtime.
- [ ] Initial implementation: separate database, application, charts and build jobs; retain fail-closed verify, full coverage, database security reconstruction and serialized staging integration. Confirm actual GitHub execution before further scheduling changes.
- [ ] Follow-up after measurement: assess isolated bounded ticking-clock/test workers, duplicate test invocations, readiness-based browser waits and dependency-cache keys stable across version-only releases. Do not reduce assertions or scenarios. Do not parallelize shared staging mutations.
- [ ] Physical iPhone/PWA and staging validation of 20% recent form, marker taps, 5/20/Season/All reversibility, sparse percentages, eligibility and unchanged score save/reopen.
- [ ] Existing product work retained: restore Courses → Add New Course with duplicate prevention; safe historical rating/slope corrections; individual tee selection independent of yardage; explicit allowed/blocked Manage Game format/state transition matrix. Check current behavior before each fix.

## 212.95 — chart validation follow-up

- [ ] Run GitHub verify, Vercel staging build, staging integration, physical iPhone/PWA chart and tooltip checks on 212.95 before production approval. Exercise narrow/wide screens, 5/20/Season/All round trips, signed and flat player-card histories and active scoring/save/reopen. No migration required.

## 212.87 — update rollout validation (open)

- [ ] Investigate the reported staging phone remaining on212.84 after refresh. Collect the exact app origin/URL, Current/Latest versions and deployed build/version metadata; confirm the actual phone upgrade. Cause remains unverified. The saved212.84 build has no restart-result verifier, so it cannot display the new failure messages if that old code is returned.

## 206.2 — backlog

## Agreed audit fixes — 212.77 deployed (user confirmed November 1, 2026)

User confirmed production 212.77. In-app manual handicap, organizer correction and settlements passed staging; manual name test was skipped and public-link testing deferred. The records below describe the shipped scope:

- [x] Target-club active membership required for settlement submissions; preserve legitimate historical counterparties and separate club/bucket balances.
- [x] Reject participant edits and complete clearing on ended games; preserve organizer corrections/resets and reset fencing.
- [x] Retain manual course-handicap authority in public game/Cup feeds and scoring adapters; clarify hole count and separate allowance.
- [x] Consolidate registered reporting identities by user ID and display current readable profile names; retain historical game names and existing published reports. Guests are never merged by name. Unavailable profiles retain the saved name; query failures stop generation.

See RELEASE_VERIFICATION_212.77.md for the original candidate evidence; the user subsequently confirmed CI and production. Other review findings remain deferred.


- **Choose which API changes to apply.** An approval takes only the changes the admin ticks (e.g. the new slope, not the provider's stroke indexes) and keeps every hand correction it does not touch; still bound to the reviewed revision of an unedited course.

## 205.0 — follow-up

- **Public Season Wrapped link.** A shareable page per golfer per year (readable slug, revocable, like the line-up link). Needs a stored snapshot written when the golfer opts in, since others cannot read their rounds.

## 203.1 — follow-up

- ~~Retire the RELEASE_VERIFICATION / WORKFLOW_SIMULATION conventions and move the files to docs/history/~~ — done in 203.2.

- **Balanced matchups within a session.** Pair the k-th strongest of one side with the k-th strongest of the other (singles), and for four-ball/foursomes split each side's strong/weak into complementary pairs. Separate from balancing sides; needs a decision on how it coexists with captains' picks and the Trifecta swap rule.

## 202.4 — follow-up

- **Organizer-chosen team colours.** Colours are fixed by team order today. A per-team colour setting is small; the line-up band already derives from any colour through `lib/team-tint.ts` (contrast guaranteed); the chip/frame variants and the in-app scorecard bars would need per-colour handling.

## 202.0 — follow-up

- **Parity job alert.** The live production migration parity job went red for 0176 and nobody noticed because the deploy succeeded. Have it open/update a GitHub issue on failure, as External API Contracts does, so the owner gets a notification. Workflow-only change.

## 199.5 — follow-ups (added 2026-10-07)

- **Admin → Players: clubs panel for players outside the admin's own clubs.** `group_members_select_visible` (0137) has no `is_admin()` clause (insert/update got one in 0144), so the app admin sees a player's memberships only for clubs they share; others read "Not in any club" and the Add-to-club dropdown is built from that incomplete view. Fix: migration 0173 adds `public.is_admin()` to the select policy, asserted on the full chain (app admin sees memberships of a club they are not in; a member still sees only their clubs). Also surface the CLUBS list on the expanded player row instead of behind *Manage*. Works today only because Amit is a member of every club.
- **Admin → Users: Wipe button.** `admin_wipe_user` (0032) exists in SQL with no UI. Expose it app-admin-only with type-the-name confirmation; on the Merge confirmation, remind that the duplicate's login must be deleted in Supabase → Authentication → Users (the app never touches `auth.users`).
- Courses tab: pending-review count badge.
- Course data: one-tap "remove from library" for "No club" (orphaned shared) courses.
- Merge `course_api_checks` and `course_freshness` into one verification story.
- Team-format game-final notification states the match result (needs the client to post it when the organizer ends the game — touches scoring, do in a quiet week).
- Optional: purge read notifications older than N days (pre-0165 generic text ages out at 90 days anyway).
- Close the UNVERIFIED 192.19–193.2 entries below: they shipped and were superseded.

## 195.0 — follow-ups

## 194.0 — follow-ups

- Course API: a badge on the Courses tab with the pending-review count would make the queue visible without opening Courses.
- Course API: `course_freshness` (0124, user-triggered diff) and `course_api_checks` (0156/0164, provider ledger) are two systems with two timestamps. Consider having the 0124 check record into the ledger as well, so one table answers "when did the provider last answer".
- Notifications: the team-format game-final message points at the app for the match result rather than stating it; stating it needs the scoring engines, not SQL.
- A persistent `error 404` on one library course in the Outcomes table means the provider removed that id; re-link the course in Courses to the right provider course.

## 193.2.260930 — CI-only posting fixture correction (UNVERIFIED candidate)

The fresh-database handicap-posting fixture now calls begin_game_score_write(gid,0) before both scored-player INSERT sites. New games start at version 0; primary-device and reset guards stay enabled. The isolated PostgreSQL runner also executes migration 0161 and the actual posting fixture alongside 0162/0163. Application behavior and all migration bytes are unchanged from 193.1.

Reproduced the original BN163 failure, then passed the corrected 48-case posting matrix and reset/setup assertions locally. Complete GitHub fresh Supabase reconstruction and CI must rerun on the existing draft PR before any merge or deployment.

## 193.1 reset fencing — UNVERIFIED candidate

Per-game scoring_version and versioned player/stat/Alternate Shot RPCs fence pre-reset writes. Reset locks serialize writes and resets. Testing requirement copied into APP_RULES.md. Required automated release gates have not yet completed; do not deploy.

## 193.0 primary-device scope

Implemented account-level primary scoring with server fencing, phone-first viewing/explicit transfer, pending-work isolation and recovery downloads. Staging device verification and GitHub fresh database/integration jobs remain release gates. Full simultaneous scoring is intentionally unsupported. Existing broader audit bugs are still separate work; production is not cleared.

## v192.20 — Fresh-database CI blocker

192.19 GitHub rebuild lost its connection during the final permission-denial probe after the posting matrix completed. Backend cause unconfirmed. Candidate changes that probe to current-caller ACL verification and adds failure diagnostics; GitHub confirmation pending. 192.19 device-test plan remains outstanding. Production stays deferred; existing audit findings remain open.

## v192.19 — Game recovery/posting candidate and remaining audit work

G1/H1 implemented in candidate; GitHub fresh-database and staging/device validation remain required before closure. User reports 192.18 staging tests good; 22P02 appeared once then stopped. Production remains deferred. Remaining review: cross-device score-write/reset concurrency (inferred from the existing server contract), structural partial operations/game creation atomicity, club-admin handicap writes, failed-read behavior outside GameRoom, push retries, stale card/badge clearing. Approval workflow and Member since remain deferred. Existing feature backlog still requires current-code verification.

## v192.18 — New-round staging blocker

192.17 staging report: save of a new personal round returns 22P02. Reproduced from the exact empty id field supplied by RoundSetup. Fixed in candidate 0160 with UI-shaped database regression fixtures. Staging confirmation is outstanding. R1–R3/H2 remain under release validation. Approval workflow and G1/H1 remain deferred.

## v192.17 — Round persistence candidate and deferred work

R1–R3 and editor-side H2 implemented in candidate; release gates remain outstanding. Pending-access approval workflow stays deferred. Next separate release: game offline recovery (G1) and nine-hole game posting (H1). Then structural partial operations, club-admin handicap writes, failed reads, push retries and stale card/badge clearing. Member since remains pending. Existing feature backlog items require current-code verification before rebuilding.

## v192.16 — Security candidate and audit follow-ups

- [ ] Clear full release gates and staging validation for migration 0158 (profile INSERT privileges, owner-only admin changes and audit).
- [ ] Fix RoundEditor Cancel/save failures and cross-round draft identity.
- [ ] Fix offline score recovery, correction/deletion synchronization and false success states.
- [ ] Preserve manual nine-hole handicaps during posting and editing.
- [ ] Make game creation atomic; review club-admin handicap updates that affect zero rows.
- [ ] Players page: show Member since next to each player.

## v192.15

- [ ] Apply 0157 (the role check in record_course_api_check; without it the monitor cannot record results).
- [ ] 0156 is UNCHANGED from its released form. Never edit a migration already on main.
- [ ] Then run External API Contracts once: expect "Checking 5 of 18", 10 requests.
- [ ] Confirm rows land with last_status 'ok' and no 'claimed, awaiting result' notes:
        select provider_id, last_status, note from public.course_api_checks order by last_checked_at desc limit 6;

## v192.12 — re-run the contract

- [ ] Deploy, then run External API Contracts once.
- [ ] If it still 404s, the message now prints the path it tried. Check BNN_PRODUCTION_SUPABASE_URL
      has no trailing slash and no path, and confirm 0156 is applied to PRODUCTION:
        select id from public.schema_migrations where id like '0156%';
- [ ] Expect "Checked 10 of 18 (oldest first...)".

## v192.11 — deploy order

1. [ ] 0156 to STAGING; deploy; search + SELECT a course; confirm a course_api_checks row. (DONE — 5wng1nrq recorded.)
2. [ ] PR staging -> main.
3. [ ] 0156 to PRODUCTION.
4. [ ] NO new secrets needed. Confirm the `production` GitHub environment allows the branch the
       workflow runs from (main), or the credentials arrive empty.
5. [ ] Run External API Contracts ONCE: expect "Checked 10 of 18".

## v192.10 — deploy order (staging first, including migrations)

1. [ ] Apply 0156 to the STAGING Supabase.
2. [ ] Deploy 192.10 to staging. Search a course; confirm a row appears in course_api_checks.
3. [ ] PR staging -> main.
4. [ ] Apply 0156 to PRODUCTION.
5. [ ] Add repository secrets BNN_SUPABASE_URL and BNN_SUPABASE_SERVICE_KEY pointing at PRODUCTION.
6. [ ] Run External API Contracts ONCE: expect "Checked 10 of 18". A second run the same day should
       take the remaining 8, and a third should report nothing due.

## v192.9 checks

- [ ] Apply 0156 to PRODUCTION (the app shares this ledger, so it must be the production database).
- [ ] Add GitHub repository secrets BNN_SUPABASE_URL and BNN_SUPABASE_SERVICE_KEY.
- [ ] Run External API Contracts ONCE. It should report "Checked 10 of 18". That is 10 requests.
- [ ] Run it a second time the same day: it should take the remaining 8, then report nothing due.
- [ ] Search a course in the app, then check course_api_checks has a row for it with last_status ok.

## NEXT SESSION — ration the GolfCourseAPI to 10 checks a day (agreed Sep 17)

THE CONSTRAINT, discovered the hard way: the free tier allows **35 requests per DAY**. The contract
monitor makes **31 in a single run** — 89% of the daily budget. One scheduled run leaves four
requests for the entire app; any manual re-run exceeds the limit outright. On Sep 17 four manual
runs plus a 19-request yardage backfill exhausted the quota, the provider returned
`429 {"error":"daily usage limit exceeded"}` with `retry-after: 67453`, and the monitor reported it
as CONTRACT DRIFT. Six releases were then spent hunting a provider change that had never happened.

DESIGN, decided with Amit:
- **10 requests per day**, automatically, leaving 25 for the app and for ad-hoc debugging.
- **Rolling**: each run takes the fixtures checked longest ago until the budget is spent. A full pass
  over 18 fixtures completes in about a week, then idles.
- **Skip anything verified within 7 days.**
- **State in PRODUCTION Supabase** (Amit's choice over a committed file or the Actions cache), so the
  app and CI share one freshness record.
- **The app writes to it too**: a live `/api/courses` lookup IS a verification, so app traffic
  REDUCES monitor load instead of competing with it. This is the part that actually protects the
  budget, since app searches are the larger consumer over time.

WORK:
- [ ] Migration 0156: table `course_api_checks` — `provider_id` (pk), `last_checked_at`,
      `last_status` (ok/drift/error), last-seen `club_name` / `course_name` / `location` so drift is
      reported as a diff, and `note`. Plus a claim RPC: "give me the 10 stalest not checked in 7 days
      and mark them claimed", server-side so two concurrent runs cannot take the same ten.
- [ ] A service-role key as a new GitHub secret for the contract workflow, which today has no
      Supabase credentials at all. Amit has approved this explicitly — it is a powerful key in CI.
- [ ] `/api/courses` records each successful lookup as a verification.
- [ ] Honest reporting. Today's heading "CONTRACT DRIFT: the GolfCourseAPI response changed" is a
      claim about the whole API. Once only 10 of 18 are checked it must say so both ways:
      "Checked 10 of 18 (oldest first). 10 OK. 8 not due." and on failure
      "Checked 10 of 18. DRIFT on 1: Forest — location: got ... want ...".
      A monitor that overstates what it verified is one you will misread later.
- [ ] Document the 35/day limit in HANDOFF.md next to the key. Nobody knew, which is why nobody was
      rationing.

NOT decided: whether a "re-check this course now" control belongs in the admin UI. The 25 spare
requests currently cover app searches and debugging.

DEBUGGING RULE at this tier: one request at a time. Reach for `/api/courses?raw=1` (admin-only,
returns the provider's response untouched) before anything that fans out.

## NEXT DROP — version hygiene (two small fixes, agreed Sep 17)

- [ ] **The date segment in package.json is stale.** It reads 260907 while the app correctly reports
      260917. scripts/write-version.mjs auto-stamps today's Eastern date into lib/app-version.ts and
      public/app-version.json at build time and deliberately does NOT write back to package.json — so
      that segment is inert, and it drifted because every version bump hand-copied the previous date
      forward. Ten days of releases all read 260907.
      Fix: stamp it correctly, AND make ci/check_version_ledger.py require package.json's date segment
      to equal today's Eastern date. A field the build overwrites but humans hand-edit will always
      drift; either it is checked or it should not be there.

- [ ] **Stop bumping FEATURE for fixes.** DEPLOY_NOTES.md line ~2594 states the rule plainly:
      "FEATURE bumps on a new feature; EDIT counts refinements within that feature and resets to 0 on
      a FEATURE bump." It was not followed. 191.0, 191.1 and 192.0 were all bug fixes — a share-card
      halving fix, a CI tolerance change, and an RPC fix — and should have been 190.6, 190.7, 190.8.
      The last legitimate FEATURE bumps were 188.0 (Cup live link), 189.0 (manual handicaps) and
      190.0 (round handicaps). We would be at ~190.16 rather than 192.8.
      The trigger that was wrongly used: "has a migration" or "feels significant". The actual test:
      CAN A USER DO SOMETHING THEY COULD NOT BEFORE? A migration is not a feature. An engine with no
      UI is not a feature until it is reachable.
      Going forward (history stays as shipped, per Amit): next fix is 192.9; the half-stroke option
      takes 193.0 when it becomes reachable.
      Consider a guard, if it can be made precise without being noisy: a FEATURE bump must be
      accompanied by a DEPLOY_NOTES entry naming something newly possible.

## v192.8 — after the quota resets (roughly 19h from 2026-09-09 ~13:00 UTC)

- [ ] Re-run External API Contracts. It should pass; if it 429s again it now says DAILY QUOTA plainly.
- [ ] Re-run the yardage backfill preview. Failures now name the real reason.
- [ ] Consider whether the free tier is sufficient: the contract monitor alone makes 31 requests a week,
      and the backfill makes one per course. A paid tier or a longer cache would avoid competing for quota.

## v192.7 — get ground truth on the course API

- [ ] Deploy, then as an ADMIN in the browser console:
        fetch('/api/courses?raw=1&q=fiddler').then(async r => console.log(await r.text()))
        fetch('/api/courses?raw=1&id=vqbyfsjx').then(async r => console.log(await r.text()))
- [ ] Paste both outputs. One pass then checks the envelope, field names, id type, location shape
      and tees grouping together, instead of one symptom per release.

## v192.6 — find out what the provider is actually doing

- [ ] Deploy, then in the browser console while signed in:
        fetch('/api/courses?id=vqbyfsjx').then(async r => console.log(r.status, await r.text()))
- [ ] The message now names the cause. If it says the key was rejected, regenerate at golfcourseapi.com
      and update GOLF_API_KEY in Vercel AND the GitHub secret — they are independent copies.
- [ ] The yardage backfill's "likely a stale/wrong id" text should be reworded to report the real
      reason too; it is currently a guess baked into the message.

## v192.5 — read the contract run

- [ ] Re-run External API Contracts. It now prints progress, so you can see it working.
- [ ] If it fails, the message names the field and shows code points. Send me that block.

## v192.4 — read the contract failure

- [ ] Merge, then re-run External API Contracts.
- [ ] The failure now names the field and shows code points. Send me that output and I will fix the fixture.

## v192.3 check

- [ ] Share game 328330: rows read "plays 10 (CH 12 @ 85%)" and the number matches the dots.
- [ ] A 100% game reads just "plays N" with no parenthetical.

## v192.2 check

- [ ] Nothing new to click — comment only. Deploy with 192.1 and run its check.

## v192.1 check

- [ ] Game 328330 (or any Stableford at 85%): the dots on the card match the panel and the points.
- [ ] Christopher: 10 dots, not 12.
- [ ] A game at 100% allowance is unchanged.

## v192.0 checks — manual handicaps, end to end

- [ ] Apply 0155.
- [ ] Set a manual course handicap. The figure shown ABOVE the scorecards now matches the one used in it.
- [ ] The Strokes panel, the stroke dots and the group card all agree on the same number.
- [ ] Share that game: the public page uses the manual figure too (it was deriving).
- [ ] A Ryder Cup session with a manual handicap: same on the Cup page.
- [ ] A player with NO manual handicap is unchanged throughout.

## v191.1 check

- [ ] Re-run the external-api-contracts workflow: it should pass.
- [ ] Close the admin alert issue it opened, if one is still open.

## v191.0 check

- [ ] Share a NINE-hole game where someone has a manual handicap: the strokes on the image match the app, not half of them.
- [ ] The handicap printed on the share card is what the player plays off for that many holes.
- [ ] An 18-hole share card is unchanged.

## NEXT — finish the half-stroke option

- [ ] Migration: games.handicap_rounding ('whole' default / 'half') + setup-policy confirm for changing it mid-round.
- [ ] Thread the setting through every scorer, AND a guard that fails if a scoring path calls matchAllowance
      without it — a caller that forgets silently falls back to 'whole', which is the exact shape of the
      Trifecta bug that started all this.
- [ ] The half glyph, rendered for approval before it ships.
- [ ] The setting in the UI beside allowance.

## v190.5 check

- [ ] New round: stroke marks are ORANGE CIRCLES, legend reads "course hcp". No triangle, no "team match".
- [ ] A real match card (singles/four-ball/Trifecta) still shows its own basis labels correctly.

## v190.4 staging/production check

- [ ] New round: stroke marks are ORANGE CIRCLES labelled "course hcp". No triangle, no "team match".
- [ ] New round: an "18-HOLE COURSE HANDICAP" field appears (or 9-hole on a nine).
- [ ] Enter a figure: the stroke marks change to match it immediately.
- [ ] Finish the round, reopen it: the manual figure persisted and still drives the strokes.
- [ ] Leave it blank: the derived figure is used, exactly as before.

## NEXT

- [ ] Widen ci/check_handicap_single_source.py to components/round-editor.tsx. Its absence is why the
      New round screen kept its own handicap path through three releases.

## v190.3 staging check

- [ ] The app still signs in and loads data normally (the client is built on first use, not at import).
- [ ] Dependabot's next PR should now pass CI without secrets.

## v190.2 staging check

- [ ] Individual match in Results: each player on their own row, each name ONCE.
- [ ] Margin beside the leader only; nothing beside the trailing player.
- [ ] All square: gold "AS" beside the first player, no extra line.
- [ ] Decided match: header reads "match complete on hole N" and the margin shows the close-out.
- [ ] Tapping the card still opens MATCH PROGRESSION.

## v190.1 staging checks

- [ ] Expand a four-ball or alt-shot hole panel: "HOLE" and "NET" are separated.
- [ ] Same panel: the right column reads MATCH state (1UP / 2DN / AS) in BOTH four-ball and alt shot.
- [ ] A decided alt-shot match: the row reads "match complete on hole N", and agrees with the header's close-out.
- [ ] Four-ball session header: the caption names the projection and the decided figure separately.
- [ ] A team with a plural name reads "need", not "needs".

## v190.0 staging checks

- [ ] Apply 0154. Open a solo round in the editor: a "18-HOLE COURSE HANDICAP" field appears (or 9-hole for a nine).
- [ ] Enter a figure: strokes on the round card change to match it; the label reads "manual - used as entered".
- [ ] NINE-hole round: enter 12, confirm strokes are based on 12 and NOT 6.
- [ ] Clear it: the round returns to the derived figure.
- [ ] Start a round as a SINGLE player: stroke marks are orange CIRCLES labelled "course hcp" - no triangle, no "v opponent".
- [ ] Once a matchup is set in a real match, the triangle returns.

## v189.2 staging check

- [ ] RE-APPLY 0153 (idempotent; it replaces the function).
- [ ] Confirm a non-organizer still cannot change match length, and that a game with alternate-shot scores cannot either.
- [ ] Then run the 189.0 manual-handicap checklist.

## v189.1 staging check

- [ ] Nothing new to click; this release is test coverage only. Deploy alongside 189.0 and run the 189.0 checklist.

## v189.0 staging checks — manual course handicaps

- [ ] Apply 0153. In an 18-hole game the field reads "18-hole course handicap"; in a nine it reads "9-hole".
- [ ] Enter a manual figure: the row says "manual - used as entered for N holes", and the derived figure no longer applies.
- [ ] NINE-HOLE, the important one: enter 12 on a nine. Strokes must be based on 12, NOT 6. Check the stroke dots.
- [ ] Allowance still bites: with 85%, a manual 12 plays off 10.
- [ ] Side games and posting use the manual figure too (course-handicap dots, Stableford points).
- [ ] Clear the field: the player returns to the derived figure.
- [ ] Change the hole count on an unscored game with manual handicaps: a confirm warns they will be cleared, and they are.
- [ ] Enter one mid-round: a confirm warns that strokes on played holes will be recalculated.
- [ ] A non-organizer does not see the field.

## v188.5 staging check

- [ ] Cup link: a team named "Red" has a RED dot; "Blue" is blue.
- [ ] Header and session dates read "Sep 7, 2026", not "2026-09-07".
- [ ] The context box explains that a match is worth its points however it is won, and halves split.
- [ ] Before play: no "needs N more" on either team. After a match settles: it appears, and the two teams differ.
- [ ] Scores line up in a column and 0 reads as a zero.

## v188.4 staging check

- [ ] RE-APPLY 0152, then reload the Cup link: the context line reads the true player count and split (e.g. "12 players, 6 v 6").
- [ ] Each team lists each person ONCE.
- [ ] A player on the Cup roster who is not in any session yet still appears in their team's list.

## v188.3 staging check

- [ ] A Cup with a match in progress: the row shows "thru N" under the margin.
- [ ] A finished match: the row shows "final - thru N" at the deciding hole.
- [ ] Session header reads "N of M finished" once play has started.

## NEXT — Cup page presentation (from the first live look, Sep 7)

- [x] FIXED 188.4: **ROSTER IS DOUBLED — real bug.** The page showed "24 players, 12 v 12" for a 6-a-side Cup and
      listed every name twice. liveCupContext de-duplicates on player id, but the payload's id is
      `game_players.id`, which is a DIFFERENT row per session for the same human — so each person
      counts once per session they appear in. Do NOT patch the de-duplication: the Cup already has
      `competition_players`, a stable roster with fixed A/B membership. Return that from
      get_live_competition and build the roster from it.
- [x] FIXED 188.5: **Say it is match play.** The page never states the format of the COMPETITION — that each match
      is worth a point however it is won, and a halved match splits it. A viewer who has not seen a
      Ryder Cup cannot infer that from the numbers.
- [x] FIXED 188.5: **Team colours are hardcoded** blue/orange, so a team called "Red" gets an orange dot. Derive
      from the team name with the app's existing teamAccent().
- [x] FIXED 188.5: **Dates render raw ISO** ("2026-09-07") in the header and every session. Format them.
- [x] FIXED 188.5: "needs 6.5 more" shows on BOTH teams before a ball is struck. Before play, state the target once;
      "needs N" earns its place once points are on the board.
- [x] FIXED 188.5: The score numeral in Georgia at that size makes 0 look like a letter O. Tabular figures, or a
      different face for the score.

## v188.2 staging checks

- [ ] RE-APPLY 0152 (idempotent; it only replaces set_competition_share).
- [ ] Ryder Cup as organizer: Create live link now mints a token and shows the URL.
- [ ] Copy the link, open logged out: the Cup page loads.
- [ ] Stop sharing: the link stops resolving.
- [ ] Sanity: as a NON-organizer, non-admin, the control is not offered at all.

## NEXT — move the Cup live link into the Ryder Cup settings panel

188.1 placed ShareControl just ABOVE the SESSIONS heading, where it reads as part of the sessions
block rather than as a Cup-level setting. Amit's ask: put it under Ryder Cup settings, reachable
once the Cup has begun.

Note it is ALREADY reachable after play starts — the control is gated on `manage` only, not on
`locked` or on competition.status — so this is placement, not visibility.

- [ ] Move the `{manage && <ShareControl ... path="live/cup" />}` block from just above the SESSIONS
      Eyebrow into the scoring-contract panel (components/competitions.tsx ~line 443, the
      `background: C.greenLight` card that holds "IF THE RYDER CUP FINISHES LEVEL"), below the tie-rule
      select. That panel stays on screen in both draft and locked states, which is exactly the
      requirement.
- [ ] Keep it OUTSIDE any `!locked` condition — the link must work during and after play. The tie-rule
      select next to it IS disabled when locked; the share control must not inherit that.
- [ ] Check on a phone: that panel is already dense, so the control may need to collapse to a single
      row (link + copy) once a token exists rather than the full three-part layout.

## v188.1 staging checks — end-to-end Cup link

- [ ] Apply 0151 and 0152 if not already.
- [ ] Open a Ryder Cup as organizer: "Ryder Cup live link" control appears above SESSIONS. Non-organizers do not see it.
- [ ] Create link, copy it, open logged OUT in another browser.
- [ ] Context line: right player count and split, session and match counts, total points, and the target to win.
- [ ] Team scores: both rosters listed, leader in gold, "needs N more" correct.
- [ ] Each session inline with its matches; winning side bolded, margin read from the winner.
- [ ] A session with no linked game shows "not started" and still expands.
- [ ] An Alternate Shot session shows one row per side and agrees with the app.
- [ ] Stop sharing: the link stops resolving.

## v188.0 staging checks — Cup live link

- [ ] Apply 0152. Mint a token:  select public.set_competition_share('<competition_id>', true);
- [ ] Open /live/cup/<token> logged OUT. The context line reads the right player count, split, session and match counts, total points and target.
- [ ] Team scores show both rosters and the leader in gold; "needs N more" is right.
- [ ] Each session shows its matches inline, with the winning side bolded and the margin read from the winner.
- [ ] A session with no linked game shows "not started" and still expands.
- [ ] An Alternate Shot session shows one row per side, matching the app.
- [ ] Revoke:  select public.set_competition_share('<competition_id>', false);  the link stops resolving.

## DONE in 188.1 — Cup share toggle in the organizer UI

188.0 ships the route and the RPCs but NOT a button. `set_competition_share(competition_id, true)`
must be called to mint a token, so today the link can only be created from SQL. Add the same
share toggle the game room has to the Cup screen (organizer or admin, matching the RPC's rule),
showing the /live/cup/<token> URL with a copy action.

- [ ] Toggle + copy in components/competitions.tsx, gated on organizer-or-admin.
- [ ] Revoking must clear the token (the RPC already does; the UI needs to offer it).
- [ ] While unset, show nothing rather than a dead link.

## v187.3 staging checks

- [ ] 248110 share link: Scorecards shows TWO cards per foursome (one per side), named "A & B", not four player cards reading "not started".
- [ ] Expanding a side card shows the side's gross per hole and its net; no Stableford points row.
- [ ] Only the receiving side shows stroke dots, on the hardest holes; the other side shows none.
- [ ] The side handicap in the row subtitle matches the app's Strokes panel for that game.

## v187.2 staging checks

- [ ] 248110 in the APP: the Alternate Shot card shows the close-out (e.g. 3 & 2), not a running "4 UP".
- [ ] 248110 share link: TEAM SCORES now shows the points, not 0-0.
- [ ] The share page's matchup margin and the app's card agree.
- [ ] Known and NOT fixed yet: the share page's per-player scorecards for alt shot still read "not started".

## NEXT — Alternate Shot scorecards on the share page must be TEAM cards

Reported on staging 248110: the share page lists a scorecard per PLAYER, all reading "not started",
for a format where nobody plays their own ball. Alternate Shot posts ONE score per SIDE per hole
(game_alt_shot_scores, 0140/0141), so the per-player rows have nothing in them by construction —
they are not stale, they are empty and always will be.

- [x] DONE 187.3: Render one card per SIDE for alt_shot, not per player: side name from the two partners
      ("Amit Sud & Chris O'Neal"), the side's gross per hole, the side handicap from altShotSides,
      and the side's net. The existing PlayerDetail grid is the right shape — it needs a side-shaped
      input rather than a LivePlayer.
- [ ] The leaderboard rows above the cards have the same problem: they rank players by individual
      gross/points, which for alt shot is always zero. Rank SIDES, or suppress the leaderboard for
      this format and show the matchups only.
- [ ] Extend the parity harness beyond legs: it currently compares matchup legs only, so a scorecard
      or leaderboard that shows nothing is invisible to it. That is why this shipped in 187.0.
- [ ] Same question for the Cup page: an Alternate Shot session inline must show side cards too.

## v187.1 staging check

- [ ] Group scorecard, a Trifecta cell with all three glyphs: triangle, square and circle sit on a clean vertical line down the left edge.
- [ ] Personal card: same, stacked in the Hcp column.

## v187.0 staging checks — Alternate Shot on the share page

- [ ] Apply 0151. Share an ALTERNATE SHOT game; the matchups block shows each foursome's side match with a margin.
- [ ] The margin matches the app's own Results for the same game.
- [ ] Clear a hole's side score in the app; the share page shows it as unplayed, not as the old value.
- [ ] Share a game with a GUEST in a foursome: the guest appears and their side is no longer dropped.
- [ ] A nine-hole Alternate Shot: strokes and margin match the app.

## v186.3 staging check

- [ ] 641032 group scorecard: the legend at the top reads "v opponent", NOT "v Michael".
- [ ] The per-player lines under each player's initials still name that player's own opponent.
- [ ] Personal card on a Trifecta hole with three bases: the three glyphs have room, not bunched.

## NEXT — Ryder Cup public share page (scoped with Amit, Sep 7)

Decisions taken:
- Show **scores and handicaps**, same depth as the game share page.
- **Sessions render INLINE** — no leaving the Cup page to see a session's matches.
- **Live during play** — must handle sessions not yet started and sessions with no linked game.
- **Organizer or system admin** creates the link, matching the game share link.

What exists already:
- `lib/competition.ts` computes session tallies and Cup standings, alt shot included. The maths is done.
- Share tokens exist ONLY on `games` (0018). Competitions have none, so a Cup cannot be shared at all today.
- `get_live_scorecard` (0047) returns no alt-shot side scores — the reason alt shot cannot render on the
  share page is a DATA gap, not a UI gap.

Work:
- [ ] Migration: `share_token` on `competitions` (same pattern as 0018) + `get_live_competition(token)`
      security-definer RPC returning the Cup, its sessions, each linked game and its match states.
      Extend `get_live_scorecard` to return `alt_shot_scores`.
- [ ] Alt shot branch in the game share page's MatchupsBlock (the coverage guard already fails the build
      for a rendered format with no parity fixture, so this is enforced).
- [ ] New public route `/live/cup/[token]`: standings on top, each session inline with its matches.
- [ ] Parity fixtures for alt shot and for Cup standings, holding the public numbers to competition.ts.
- [ ] Watch the guest gap: `get_live_scorecard`'s user_id map drops guests. A Cup RPC written the same
      way inherits the same bug — fix it in the new RPC rather than copying it.

## DONE in 186.3 — two stroke-label/layout fixes found on 641032

- [ ] **DEFECT: the group-card legend prints one player's opponent as everyone's.** The legend builds its
      labels by walking players and taking the FIRST label per basis, so on 641032 it reads "v Michael" —
      true for exactly one of four players. The legend is card-wide and must be GENERIC: "v opponent",
      "off the low", "course hcp". The PER-PLAYER header lines under the initials already use each
      player's own label ("v Michael", "v Amit") and are correct — leave those alone.
      Introduced by me in 185.0; the fixtures assert the per-player labels, not the legend, which is why
      no test caught it. Add an assertion that the legend label is generic.
- [ ] **Personal scorecard rows are too tight with three glyph rows.** The Hcp column now stacks up to
      three glyphs in a row height sized for one or two, so they bunch. Increase the row height (and the
      per-glyph spacing) when a hole draws more than two bases. Check on a phone — that is where it is
      worst — and keep the two-basis and one-basis cases at their current height so nothing else grows.

## v186.2 staging check

- [ ] Group scorecard: the small points box bottom-right of each cell is neutral (stone fill, dark grey number), not orange.
- [ ] The same box on the dark green OUT/IN summary row reads clearly.
- [ ] The three stroke glyphs are unchanged.

## v186.1 staging check

- [ ] Group scorecard on a PHONE, outdoors if possible: all three glyphs visible on the cream cells — the teal square is the one to watch.
- [ ] Stableford corner box number still reads clearly, on both the peach cell fill and the dark green summary row.

## v186.0 staging checks — stroke dot shapes

- [ ] Trifecta group scorecard: triangle (top), square (middle), circle (bottom) down the left edge of each cell.
- [ ] Architects Jul 5 hole 7: Sachin shows a HOLLOW triangle (he gives), BK a FILLED one (he receives).
- [ ] Architects Jul 5 hole 9: BK shows all three — triangle, square, circle.
- [ ] Personal card: same glyphs stacked in the Hcp column; legend shows each glyph with its label.
- [ ] Share card: same glyphs and labels as the app.
- [ ] Legends and player-header lines show the GLYPH, not a generic bullet.
- [ ] On a phone, in sunlight if possible: the three shapes are distinguishable at arm's length.

## DONE in 186.0 — group scorecard dot layout and colour separation

- [ ] **Three dots crunched into the top-left of the cell.** scorecard-views.tsx stacks the basis rows
      at `top: 4 + ri * 8, left: 5` — with three bases they bunch in the top-left corner of a 44px
      cell. Amit's ask: spread them down the LEFT EDGE — top, middle, bottom — so each basis has its
      own vertical slot and the count per slot stays readable. Cell is `position: relative`, so this
      is `top: 4` / `top: "50%", transform: translateY(-50%)` / `bottom: 4`, all at `left: 5`.
      Keep the ORDER stable per format so a player learns "my single is the top one".
      Note the personal card (ui.tsx) stacks its rows inside a narrow Hcp column instead — check
      whether the same treatment is needed there or whether the column stacking is fine on a phone.
- [ ] **Orange and purple are hard to tell apart** on the cream cells at 6px. Measured contrast is
      fine against the BACKGROUND (basisCourse #9A4A08 6.15:1, basisGroupLow #7A5BB0 5.22:1) but that
      is the wrong measurement — what matters is separation from EACH OTHER, which was never checked.
      Options, in order of preference:
        a. shift the group-low hue further from orange (a bluer purple, or swap group-low to the teal
           family and opponent to something else) — recompute pairwise separation, not just contrast;
        b. differentiate by SHAPE as well as colour (filled circle / ring / square), which also
           survives greyscale and colour-blind readers — the app already uses filled-vs-hollow for
           receive-vs-give, so shape is an established channel here;
        c. size or spacing changes only — weakest, probably insufficient at 6px.
      Whatever is chosen, verify on a real render at phone width with all three bases present
      (Trifecta, Architects Jul 5 foursome 1 is the fixture), not in the abstract.
- [ ] While in here: widen ci/check_stroke_dot_bases.py to EVERY file that renders a stroke dot, not
      the two surfaces named in the 185.0 audit. The share-page card slipped through precisely because
      the guard's file list was hand-written from an audit that had missed it.

## v185.1 staging checks — share page scorecard

- [ ] Open a share link, expand a player: Score row and its dots line up under the hole numbers.
- [ ] A NINE-hole game shows ONE table of nine holes with a TOT total — not a 5/4 OUT/IN split.
- [ ] An 18-hole game still splits OUT / IN.
- [ ] Four-ball share card: purple (team, off the low) AND orange (course hcp) dots, both named in the legend under the card.
- [ ] Trifecta share card: teal / purple / orange as applicable.
- [ ] Stableford share card: orange only, "course hcp".

## v185.0 staging checks — stroke dots

- [ ] Trifecta (641032 or 557495), player card: THREE dot colours where applicable — teal "v <opponent>", purple "off <low>", orange "course hcp" — and the legend names all three.
- [ ] Jul 5 Architects card as BK: hole 14 shows purple only (team leg), NO teal — he gets no stroke in his single.
- [ ] Singles match card: teal + orange, and the legend is now visible (it was suppressed in match mode).
- [ ] Four-ball card: purple + orange.
- [ ] Stableford / stroke / individual skins: orange only, labelled "course hcp".
- [ ] Alternate shot: teal ("your side"), unchanged arithmetic.
- [ ] Group scorecard: cell dots readable on the cream cells (the course-handicap row was 1.83:1 before), legend names each basis, player headers show a line per basis.
- [ ] Group scorecard: only ONE Stableford corner box now (course handicap). The match-basis box is gone.
- [ ] Solo round card: orange only.

## v184.1 staging checks

- [ ] 571157 in the APP: Group 1 reads 5 & 3 (was 8 UP); Group 2 halved. Share link unchanged.
- [ ] 268834 in the APP: all four singles read the frozen margins (3 & 2, 5 & 4, 2 & 1, 3 & 1).
- [ ] Any share link on a PHONE: scrolls to the bottom, and does not rubber-band past the ends.
- [ ] The installed app still does not rubber-band (the global lock was deliberately left alone).
- [ ] 641032 share link: rows read "won 4 & 2" / "won 4 & 3" next to the highlighted winner — no "lost".
- [ ] An 18-hole match decided early: app and share link both hold the margin after later holes are scored.

## Banked from 184.0 staging testing — ALL THREE FIXED IN 184.1

- [x] **In-game match and four-ball cards ignore the close-out freeze.** FIXED 184.1. CONFIRMED on staging 571157
      (nine-hole four-ball, Group 1 DeShawn+Amit v Christopher+Michael): the app shows **8 UP** at the
      9th where the match was decided **5 & 3 at the 6th**. Handicaps are correct — 8 is the running
      count, not a stroke error. `components/game/scoring-views.tsx` uses count-based `matchStatus`
      (singles and team match cards) and `fourballStatus` (four-ball card); `competition.ts`,
      `computeTrifecta` and now `lib/live-scoring.ts` all use `matchCloseoutStatus`, which freezes.
      So after 184.0 the PUBLIC SHARE PAGE is more correct than the app for these formats — the share
      link reads 5 & 3, the app reads 8 UP.
      Fix: route the in-game cards through `matchCloseoutStatus` too (or have matchStatus/fourballStatus
      delegate to it), so there is one close-out rule. Watch the "AS" vs "Halved" wording difference —
      `competition.ts` currently string-patches around it; that patch should go away with the fix.
      Real-data fixtures available: 571157 Group 1 (5 & 3 thru 6, app shows 8 UP) and Group 2 (halved
      thru 9); 268834 all four singles pairings.
      Extend the live/app parity harness to cover this once fixed — it did NOT catch this because the
      harness compares the live path against the ENGINE contract, not against what scoring-views draws.


- [x] **Live share page does not scroll.** FIXED 184.1. `app/globals.css` locks the document for iOS bounce
      prevention (`html{overflow:hidden}`, `body{position:fixed;overflow:hidden}`); the only scroller
      is the inner container inside home.tsx's `.app-shell`. The public route renders its own
      `minHeight:100vh` div straight into that fixed body, so anything below the fold is unreachable.
      Affects EVERY share link with more than a screenful, all formats — predates 183/184 work.
      Fix: give the public route its own scroll container (`position:fixed; inset:0; overflow-y:auto;
      -webkit-overflow-scrolling:touch; overscroll-behavior:contain`) and drop the `minHeight:100vh`.
      Do NOT relax the global rules — that reintroduces bounce in the installed app.
      Needs a check that the live route establishes its own scroll context.
- [x] **Live row contradicts itself: highlighted winner labelled "lost".** FIXED 184.1. 184.0 added
      winner-highlighting driven by who actually won, but kept the page's old wording, which reads
      from the LEFT player's perspective. Amit (left) v Christopher (right): Christopher's name is
      green and bold, and the margin next to it says "lost 4 & 3". Two opposite signals in one row.
      Fix: phrase the margin from the WINNING/LEADING side always — "won 4 & 3", "3 up" — in green,
      and let the highlight say who. Never "lost", never "dn". Matches the in-game row, which shows
      the bare margin and lets the highlight carry the winner. Rendered test on the 641032 rows.

## v184.0 Live share page held to the app's answers

- [x] Extract the live page's matchup scoring to lib/live-scoring.ts; page renders from it.
- [x] Parity harness (app path vs live path) over real games, with a fence proving it detects the old behaviour.
- [x] Coverage guard: no direct engine calls in MatchupsBlock; every rendered format has a fixture.
- [x] Fixed en route: nine-hole handicap halving and close-out freeze on the live page's match and four-ball legs.
- [ ] Staging: share a NINE-hole match and a nine-hole four-ball; strokes and margins must match the app.
- [ ] Alternate shot is not rendered by the live page at all (no branch, and the RPC returns no side scores). Add the format, then a parity fixture.
- [ ] Skins is not rendered by MatchupsBlock; SkinsCarry is a separate path with no parity fixture.
- [ ] Guests are dropped from pairings/foursomes by the user_id map in get_live_scorecard (0047) before scoring runs — a DB-side fix, not reachable from the harness.
- [ ] The Stableford/leaderboard side of the live page (computePlayer) is not in the parity harness yet; only matchup legs are.

## v183.1 Trifecta results readability + one singles source

- [x] In-game Results row names the winner (bold gold / muted); leader styled distinctly from winner.
- [x] Live share page singles come from computeTrifecta, not a second matchStatus computation.
- [x] Live share team leg shows its close-out result; stale per-hole blurb rewritten.
- [x] trifectaRowState lives in lib/golf.ts; guard keeps both renderers on it.
- [ ] Staging: reload the 641032 share link — singles read "won 4 & 2" / "lost 4 & 3", team leg shows its close-out, blurb no longer says "three points a hole".
- [ ] Not addressed: the live page's `match` and `fourball` blocks still use count-based matchStatus/fourballStatus, so a decided singles match or four-ball outside Trifecta can still drift past close-out on the public page. Same class of bug, different formats — needs its own real-data check.

## Admin: read-only "view card as player" in Games oversight

Raised 182.2: the personal scorecard is bound to the signed-in user's own game_players row, so a
System Admin inspecting a game sees Results and the group scorecard but never another player's card.
The 182.2 Trifecta strip bug lived only on that screen and was invisible to the organizer for months;
verifying the fix on Staging required signing in as a test player, which is not possible for every
account. Proposal: is_admin-gated, read-only render of any player's ScoreEntryCard from Games
oversight (no score entry, no stats edits, logged like other oversight actions).

- [ ] Decide whether this belongs to super-admin only or also to the game organizer (support use vs
      privacy: a player's card shows their own strokes and side-game position).
- [ ] Render the existing ScoreEntryCard with `myRow` = the chosen player, all handlers disabled.
- [ ] Rendered test: admin viewing Sachin's Jul 5 card reads 5UP at 18.

## v183.0 One Trifecta rule

- [x] Rule confirmed with Amit: Trifecta = two 1-v-1 singles + four-ball, one point each; per-hole variant removed (zero production games used it).
- [x] Engine, all call sites, create form, in-game picker, policy action, live page, migration 0150, guard, fixtures.
- [ ] Staging: create a Trifecta — the format step shows one description and no scoring toggle; Results for game 557495 (Architects replay) unchanged at R.K. v Lex 5 UP / 4 & 2.

## Stroke dots — show the basis each contest is actually scored off (found 182.2, Architects Jul 5 replay)

Raised by Amit after the 182.2 reproduction: on a Ryder Cup Trifecta the player card shows team-leg
dots (orange, foursome basis) and course-handicap dots (blue, full playing handicap) but nothing for
the SINGLES, which decide two of the three points and are scored off the pair basis. R.K. on the 9th
saw an orange dot (team leg: stroke off Marcus) with no indication that in his single v Lex he gets
nothing there; the 14th is the mirror case for Lex.

Principle: every contest the format scores gets its own labelled stroke set; the full course handicap
stays because side games (TGC sixes, low-net/Stableford pot) and posting are scored off it, but it is
the side-game basis, not the match basis, and must be labelled as such.

- [ ] Trifecta: add a SINGLES dot set (pair basis) alongside the team-leg dots; label
      "singles v <opponent>", "team leg", "course hcp (side games)". (183.0 removed per-hole, so no branching.)
- [ ] The singles dot must be a first-class basis in `dotStrokes`/`shapeOf` and covered by the
      scoring-matrix test (card draws == result uses). NOT an inline calculation on the card: that
      would be a third implementation of the pair basis.
- [ ] Group scorecard legend reads "match hcp / course hcp" for every relative format. Rename per
      format: singles match → "v opponent"; four-ball / 2v2 skins → "four-ball (off low)"; 1:1 team
      skins → "v opponent"; trifecta → both "singles" and "team leg". Personal card `matchStrokeLabel`
      already varies by format; the group card legend does not.
- [ ] Singles match personal card: blue course-hcp dots are drawn (showIndivDots is true for every
      relative basis) but the legend that explains them is suppressed in matchMode — the Match strokes
      box only explains the orange/hollow dots. Either label the blue dots or hide them in singles.
- [ ] Group scorecard net colour (under/par/over) uses the MATCH-basis recv on relative formats, so a
      "net par" cell in a singles match means "level with your opponent's strokes", not net par vs the
      course. Decide which the colour should mean and label it.
- [ ] Audit each format's card and group card against the table in the 182.2 review before building;
      alternate shot already models "the dot means the SIDE gets a stroke here" and is the pattern to
      follow.

## v182.2 Trifecta card uses Ryder Cup singles basis

- [x] Pin the Architects Jul 5 Foursome 1 rows (Sachin v BK) as a real-data fixture: wrong card answer (1UP thru 14, 4UP) and correct result (2UP thru 14, 5UP, 4 & 2).
- [x] Pass `game.trifecta_scoring` from the player card into `computeTrifecta`.
- [x] Guard: every production `computeTrifecta` call passes the scoring argument explicitly.
- [x] Rendered test: real GameRoom card for Sachin/BK/Karan reads 2UP/5UP, 2DN/5DN, 4DN off the DOM; fails on the 182.0 card.
- [ ] Staging: open the Jul 5 Architects game as Sachin or BK and confirm the card strip reads 2UP after 14 and 5UP at 18, matching Results.
- [ ] Deferred, never fired in Production data (skins/no-show query returned no rows): individual skins `computeSkins` ignores `noShow` and resolves a hole only when every player has a score, while the setup policy promises "their unplayed holes score nothing". A marked-out player would block every later skin. Fixture will have to be synthetic.
- [ ] Deferred, needs a real game first: in-game match and Four-Ball cards use count-based `matchStatus`/`fourballStatus`, which can rewrite a decided margin if scores continue after close-out; the Cup tally uses `matchCloseoutStatus`. Query for decided matches with post-close-out scores before touching it.
- [ ] Deferred, needs a real game first: public live share page — no nine-hole halving for match/four-ball/skins/trifecta, `fourballStatus` without `team_score_mode`, no `alt_shot` branch, guest players dropped from pairings/foursomes by the user_id map in `get_live_scorecard`.

## v182.0 editable match length

- [x] Reuse the Create Game match-length picker inside Manage Game → Format.
- [x] Preserve players, tees, handicaps, teams, groups, matchups and contests across length changes.
- [x] Resize the game and player positional arrays atomically through an organizer-authorized RPC.
- [x] Keep the control visible with a scoring-lock explanation and restore it after Reset Scores.
- [x] Execute Front nine → 18 → Back nine → score lock → reset → 18 against a fresh database.
- [ ] Apply migration 0149 to Staging and complete the browser smoke test.

## v180.3 Ryder Cup deletion-state closure

- [x] Remove a successfully deleted Ryder Cup from the visible list immediately.
- [x] Replace zero-row `.single()` coercion errors with friendly missing-record handling.
- [x] Use singular **Ryder Cup** for the selector, section title, and back navigation.
- [x] Preserve plural grammar for the collection heading and empty state.
- [ ] Verify delete → list return → deleted title absent in the real Staging browser.

## v180.2 separate system-admin fixture corrective

- [x] Preserve User A as an ordinary user throughout the authorization-denial tests.
- [x] Create a separate disposable System Admin C for cross-club oversight and protected deletion tests.
- [x] Attribute administrative audit records to System Admin C.
- [x] Permanently reject direct admin self-promotion in the fresh-database fixture.
- [ ] Confirm the complete GitHub fresh-database behavior suite passes before browser verification resumes.

## v180.1 fresh-database fixture corrective

- [x] Create disposable `auth.users` principals before inserting FK-protected Ryder Cup fixtures.
- [x] Permanently guard fixture ordering in the lifecycle source contract.
- [ ] Confirm the GitHub fresh-database `verify` job passes before continuing Staging browser verification.

## v180.0 Ryder Cup lifecycle and System Admin Game oversight

- [x] Allow the organizer, a club admin, or a system admin to rename a Ryder Cup, including after its scoring schedule is locked.
- [x] Delete a Ryder Cup and all linked session games atomically through one permission-checked RPC.
- [x] Preserve Four-Ball and Singles personal rounds when deleting the Ryder Cup because each golfer played their own ball.
- [x] Delete Alternate Shot posted rounds with the Ryder Cup because they represent a shared team ball.
- [x] Remove device-local score backups for every deleted linked game.
- [x] Record rename and deletion in the activity log and permanently guard the lifecycle contract.
- [x] Restrict deletion of an ended Game, a Game with a posted round, or a Ryder Cup containing completed play to a System Admin.
- [x] Add a searchable System Admin Games directory that can inspect any Game without joining its club or player roster.
- [x] Keep the additional `game_players` access SELECT-only; all destructive work remains permission-checked RPC behavior.
- [x] Add disposable fresh-database tests for ordinary-user denial, cross-club System Admin visibility, and own-ball/shared-ball preservation.
- [ ] Apply migration 0145 to Staging and complete the real-browser lifecycle/oversight scenarios before Production.

## v179.7 Staging integration workflow corrective

- [x] Identify the manual workflow failure: `npm run ci:staging` reached prebuild without `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
- [x] Give the manual workflow the same public-key variable/fallback contract as normal CI while retaining the mandatory drift check.
- [x] Extend the VAPID source guard so this workflow wiring cannot silently regress.
- [ ] Push to `staging` and rerun **Staging integration** with confirmation `YES`; the complete workflow must be green before Production promotion.

## v179.6 complete-overlay corrective

- [x] Identify the v179.5 Vercel failure as an incremental-package mismatch: v179.5 `components/competitions.tsx` imported the v179.4 `competitionOutcome` helper while the deployed repository still contained v179.3 `lib/competition.ts`.
- [x] Include all omitted v179.4 runtime dependencies: `lib/competition.ts`, `lib/competition.test.ts`, and `components/game/scoring-views.tsx`.
- [ ] Vercel Staging build must be Ready and the combined v179.4/v179.5 browser verification must pass before Production promotion.

## v179.5 Ryder Cup naming and quiet session defaults

- [x] Rename the user-facing Cups surface and related setup/result copy to Ryder Cup.
- [x] Explain Game versus Ryder Cup directly below the Games/Ryder Cups selector.
- [x] Default Ryder Cup session games to Group Results off and money-game participation off for every participant.
- [x] Preserve standalone Game defaults and keep optional hole contests absent until explicitly added.
- [ ] Deploy to Staging and verify a newly created Four-Ball, Alternate Shot, and Singles session each reports Side games: None before any organizer opt-in.
- [ ] Product/legal follow-up: confirm permission to use the third-party “Ryder Cup” name in production branding.

## v179.4 weighted Cup outcome clarity

- [x] Format quarter-point totals and requirements with golf fractions instead of decimal notation.
- [x] Distinguish “can win” from “can only share” using secured points and the locked remaining pool.
- [x] State Team Singles requirements in match points, including halves, and name the session explicitly.
- [x] Wrap long player names on the Ryder-style Singles running board.
- [ ] Deploy to Staging and verify the live 13½-point `Main Test` state before completing the final three matches.

## v179.3 Cup schedule and scoring refinement

- [x] Make the planned Cup schedule the locked source of truth for total points.
- [x] Configure matches and points per match for each Four-Ball, Alternate Shot, and Singles session.
- [x] Configure the overall tied-Cup rule; audit any schedule reopen with a required reason.
- [x] Show secured points, points needed, and an early Cup-clinch state.
- [x] Stop counting live Four-Ball / Alternate Shot matches as complete.
- [x] Preserve the first mathematical close-out result in Cup aggregation.
- [x] Show winning player/pair identity, `Halved`, and long names in Cup session rows.
- [x] Link Cup games back to Cup standings and route setup to the next incomplete tab.
- [x] Correct the Four-Ball score-entry legend and keep the profile nudge off the Games/Cups workspace.
- [x] Apply and verify migration 0143 on Staging (9/9 structural checks; legacy schedule backfill confirmed at 3/3/6).
- [ ] Run GitHub CI, real Staging integration, and `RELEASE_VERIFICATION_179.3.md` browser scenarios.
- [ ] Separate follow-up: investigate Berkshire Valley source payload and expand course freshness integrity checks to par, stroke index, and yardage plausibility.

## v179.2 competitive assignment UX

- [x] Show unassigned players above Four-Ball / Alternate Shot group cards.
- [x] Show named team sides and playing handicaps in each group slot.
- [x] Remove an assigned player from all other group dropdowns while retaining the current selection.
- [x] Build only valid 2-v-2 balanced team groups; leave incomplete-team leftovers unassigned.
- [x] Apply the same one-use assignment model to standalone and team Singles match play.
- [x] Preserve existing scoring engines and Cup aggregation.
- [ ] Deploy to Staging and run the real 12-player browser acceptance scenarios in `RELEASE_VERIFICATION_179.2.md`.

## v179.1 staging correction
- [x] Restore omitted Cup `buildPlayerRows(includeCreator)` shared contract/test in the staging package; add source guard. No migration.

## 179.0.260901 — Ryder Cup-style team competition

- [x] Add Cup parent + persistent two-team roster model.
- [x] Add Four-Ball / Alternate Shot / Team Singles sessions linked to ordinary BNN games.
- [x] Seed child Create Game with Cup date, format, roster, team names and team assignments.
- [x] Aggregate live projected and decided match points across sessions.
- [x] Reuse canonical Alternate Shot side scores and existing Four-Ball/Singles scoring engines.
- [x] Keep the new feature inside Games (`Games | Cups`) so the established bottom navigation does not change.
- [ ] Apply and verify migration 0142 on Staging.
- [ ] GitHub dependency-backed CI/type/test/build green.
- [ ] Vercel Staging Ready.
- [ ] Real Staging integration gate green.
- [ ] Browser acceptance: create Cup, roster teams, create each session type, finish/halve matches, live aggregate updates, re-entry/reload, invalid/partial session setup, adjacent ordinary Games workflow.
- [ ] Only after all gates: staging → main PR, Production migration parity, Production smoke, then main → staging sync.

## 178.26.260830 release-candidate hardening

- [x] Fix PR-only Staging integration crash when verifying Alternate Shot reset count; preserve full Supabase head/count response and permanently guard the contract. No app/database behavior change.

## 178.25.260830 release-candidate hardening
- Production migration-parity CI now canonicalizes Supabase URLs so copied REST endpoints cannot create duplicate `/rest/v1` paths. No product backlog behavior changed.

- [x] **178.24 Team Individual Match result layout** — approved Ryder Cup-style one-row match summary: team 1 left, THRU/AS centered, team 2 right, leader-only UP status, Details opens net-score progression.
- [x] **178.23 Match progression clarity** — Team Individual Match historical progression now shows hole, both player net scores, and rolling match state instead of status-only chips.
## 178.22 staging regression fixes
- Four-Ball team names, Group Results/Legs visibility+Off suppression, and Team Individual Match clickable progression addressed in 178.22 staging candidate; validate manually before production.

## 178.21.260829 — CI assertion baseline / downstream preflight

- [x] New Four-Ball uses Teams + Groups; no redundant Matchups step.
- [x] New Alternate Shot uses Teams + Groups; no redundant Matchups step.
- [x] Trifecta retains Matchups because individual 1v1 opponent identity affects scoring.
- [x] Alternate Shot persists first tee player per side and derives alternating drivers from that choice.
- [x] Alternate Shot new/edited scoring writes one canonical side score per hole, not duplicated player scores.
- [x] Historical Alternate Shot duplicated scores remain readable as fallback.
- [x] Canonical side score path supports offline draft/retry, realtime refresh, clear/re-entry, reset protection and finish blocking while unsynced.
- [x] Migration 0140 added; Staging structural and security verification passed.
- [x] Legacy clear/re-entry edge case found during pre-release simulation; migration 0141 added so a cleared canonical hole masks any historical duplicated player score.
- [ ] Apply and verify 0141 on Staging before deploying the 178.19 application candidate.
- [ ] GitHub dependency-backed CI/type/test/build must pass on staging candidate.
- [ ] Vercel staging build must be Ready.
- [ ] Targeted staging acceptance: Four-Ball Teams+Groups, Alternate Shot first-driver + side-owned scores, Trifecta Matchups retained.

## 178.18.260829 — Environment hygiene release correction

- [x] Document `BNN_MIGRATION_LEDGER_FIXTURE` in `.env.example` as test-only so environment hygiene matches the migration-parity tooling.
- [x] No runtime, scoring, persistence, or database behavior change.

## 178.17.260829 — React hook-order release hardening
- [x] Move `GroupSegmentSummary` hook above the Alternate Shot early return so hooks remain unconditional.
- [x] Preserve Alternate Shot side-game suppression (`return null`) after hooks are initialized.
- [x] Add a dependency-free source guard for top-level early-return-before-hook regressions.
- [x] Keep ESLint hooks lint as the authoritative gate; source guard is a pre-lint backstop.

## 178.16.260829 — Alternate Shot TypeScript build correction
- Completed: remove unreachable Alternate Shot comparisons/branch from the individual card after Alternate Shot moved to team-based scoring.
- No behavior change; staging build must pass TypeScript before release proceeds.

## 178.15.260829 — Migration parity release gate

- Added live staging/Production schema_migrations parity checks to CI.
- Added generated MIGRATIONS.md freshness enforcement.
- Added released-migration immutability protection for PRs targeting main.
- No database migration.

## 178.14.260829 — Alternate Shot team card corrected
- [x] Alternate Shot group scorecard now renders two side/team scoring columns rather than four duplicated individual player columns.
- [x] Alternate Shot score modal identifies the team, shows side playing handicap, and applies side match strokes.
- [x] Individual personal card and individual six-hole/Group Results side-game surfaces are suppressed for Alternate Shot.
- [x] Alternate Shot side-game component hard-stops if accidentally invoked.

## Hole count cannot be changed after a game is created (open)

`set_match_length` exists in lib/game-setup-policy.ts, is negative-tested, and NOTHING dispatches it.
`MatchLengthPicker` is rendered only in Create Game, so once a game exists the 9/18 choice is fixed
even before any score is entered.

Building it means more than surfacing the picker: changing the length must rewrite `holes_meta` and
re-derive every player's course handicap (chBasis halves for a nine), and decide what happens to a
`leg_config` whose scheme assumes 18 holes.

Found at 178.8 by the owner. Same shape as the 178.2 setup dead end: policy and guard written, no
route to reach them.

## Trifecta singles legs: foursome basis vs 1v1 (open, needs a rules decision)

`computeTrifecta` draws every leg's nets from `fourballNets`, so a SINGLES leg is scored off each
player's handicap relative to the foursome's lowest — not off the difference between the two players
in that leg.

The two allocate the same NUMBER of strokes but on DIFFERENT holes. For A 10 vs B 5 with a foursome
low of 2, they disagree on 6 of the first 9 holes:

    SI 1-3: foursome basis gives both a stroke (net 0); 1v1 gives A one
    SI 6-8: foursome basis gives A one; 1v1 gives neither

Arguments both ways. Against changing it: a player sees ONE set of dots on the card, used for all
three legs, and changing the basis per leg means two different dot patterns for the same player.
For changing it: the owner's stated rule is that the singles legs are 1v1.

Recorded at 178.6. Not changed, because it is a rules judgement rather than a defect.

# Birdie Num Num — Backlog & Improvements

Running list of things to build or tighten. Newest ideas near the top of each section.

## Create Game convergence — staging release train
- [~] 177.47–177.58: Create Game convergence uses the **Lean Create** architecture: canonical draft, shared structure helpers, Game → Players → Format → Review workspace, default/flight/player tee inheritance, durable Resume Setup, TGC-scope hardening, and the restored guided Stroke / Match Play format hierarchy with clarified team naming, Production-faithful selector styling, and corrected custom handicap-allowance editing. Advanced teams/matchups/foursomes/tee groups remain authoritative in Manage Game after creation; Production remains on the pre-convergence release until cumulative CI + browser validation pass.
- [x] Full pre-create structural draft rejected by design: it duplicated Manage Game state and added risk without meaningful capability. Lean Create hands structural formats to Manage Game after the core game exists.
- [ ] Before Production: de novo 177.46 Production → final staging line-by-line contract comparison, complete format-selection matrix browser QA, adjacent Create → Manage → Play scenarios, full release gate, then one cumulative staging → main PR.

## Admin: system health notifications (designed 177.73, not built)

Two signals surfaced in the admin panel, both requested after the GolfCourseAPI monitor was found
to have been broken since the day it was added.

**1 · Course library exceeds 50.** Easy: `get_admin_todos()` (migration 0084) already returns a
JSON object of counts that `AdminHome` renders as card badges. Add `courses_total` from
`favorite_courses where coalesce(deleted,false)=false`. Threshold 50 — the point at which the
monitor's 18 hand-curated golden fixtures stop being representative and the run gets long enough
that batching starts to earn its place.

**2 · The weekly contract monitor did not run.** Harder, and the more valuable of the two. The app
cannot see GitHub Actions, so this needs a heartbeat — the workflow writes a timestamp on success
and the admin panel flags it when stale.

*Why it matters:* if the workflow stops running — cron disabled after 60 days of repo inactivity,
secret revoked, workflow file broken — **nothing fails.** No alert fires because nothing ran.
Silence is indistinguishable from success. That is exactly how `GOLF_API_KEY` stayed unset from
the day the workflow was added until 177.73. A dead-man's switch is the only way to detect absence.

### Design

- **NEW migration `0139_ops_heartbeats.sql`** — `ops_heartbeats(key text primary key, last_ok_at
  timestamptz not null default now(), detail jsonb)`. RLS on, admin read only. Must end with
  `select public.record_migration('0139_ops_heartbeats')` per the ledger contract.
- **`external-api-contracts.yml`** gains a final step, only on success, writing the heartbeat via
  `psql "$SUPABASE_DB_URL"` — the `SUPABASE_DB_URL` repository secret already exists and
  `robustness.yml` uses it the same way.
- **`get_admin_todos()`** gains `courses_total` and `monitor_stale` (`last_ok_at < now() -
  interval '8 days'` — one missed weekly run plus a day of grace).
- **`AdminHome`** gains a "System health" card showing both.

### Notes before building

- This is a **schema change**. DEPLOY_NOTES records that deploy order puts code before migrations,
  so the migration must be applied FIRST, then the code — otherwise `get_admin_todos()` queries a
  table that does not exist yet.
- The heartbeat table generalises: any scheduled job can write a keyed row, and the same staleness
  check covers it. Worth keeping the schema job-agnostic rather than golfcourseapi-specific.
- Related and still open: the VAPID guard skips in CI because `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is not
  set there — the same class of problem as `GOLF_API_KEY`, a check that reports success because it
  never ran.

## Make the permanent-delete cascade atomic (identified 177.76)

`manage.tsx` deletePlayer runs five deletes in sequence from the client: hole scores, rounds, game
entries, club membership, profile. 177.76 made it stop at the first failure and report which steps
already completed — but **it still cannot roll back.** A failure partway leaves a genuinely mixed
state, and the toast can only say so honestly.

The fix is a Postgres function so the whole cascade is one transaction:

    create or replace function public.delete_player_permanently(p_user uuid) ...
    security definer, single transaction, ends with record_migration

Then the client makes one RPC call that either fully succeeds or fully rolls back, and the
"partial change" message stops being possible.

Needs: a migration, admin-only `grant execute`, and the existing RLS/ledger guards satisfied.
Same treatment would suit any other multi-table client-side cascade — worth grepping for them at
the same time.

## Nine-hole course handicap is not halved (diagnosed 177.86, NOT fixed)

Reported from staging: in a 9-hole match the STROKES panel shows "ph 16" and "a stroke on every
hole, + 2nd on 10, 13, 16, 17, 18" — the full 18-hole allocation squeezed onto nine holes.

### Why the card and the panel disagree
The player card reads the STORED `course_handicap`. The strokes panel RECOMPUTES through
`chBasis(p, game.course_par)`. Two sources for the same number, and only one of them is wrong.

### The maths, verified
`chBasis` = `index * (slope/113) + (rating - coursePar)`. For index 14, slope 130, rating 71.5:

| | |
|---|---|
| 18-hole course handicap | **15.6** |
| what a nine currently gets | **15.6** — the full figure, unhalved |
| slicing coursePar to 36 alone | **51.6** — WORSE, and visibly absurd |
| par and rating both halved | 15.9 — the slope term is still full |
| **half the 18-hole figure** | **7.8** — correct |

Only halving the WHOLE figure works, because the slope term dominates and par does not touch it.
That is exactly `courseHandicapForLength()` in `lib/match-length.ts`, already written and tested.

WHS proper would use that nine's own Course Rating and Slope. BNN has neither — GolfCourseAPI
publishes one pair per tee for the full course — so halving is the documented practical substitute.

### What the fix needs
`chBasis` must know the hole count. All 21 callers pass `game.course_par` uniformly, so the
plumbing is consistent, but it spans six files including `player-scoring.ts` and its baseline — it
is the scoring engine, and every net score, stroke dot, leaderboard position and money calculation
reads it.

### The trap
`coursePar` in `tournaments.tsx` is deliberately the FULL course par even for a nine, with a
comment saying so. Slicing it looks like the fix and makes things worse. Do not change that line
on its own.

## Batched for next release (small)
- **Remove the "Built: <date>" line** in the version display — `components/manage.tsx:3659`
  (the `{APP_BUILT_AT ? <div ...>Built: …</div> : null}` line). Redundant now that the release date is
  in the version number itself (FEATURE.EDIT.YYMMDD, auto-stamped as of 166.3). Display-only, no
  migration. Requested during 166.3; do not ship standalone — fold into the next release.

## Achievements / badges
**Phase 1 — data foundation (SHIPPED v1.123.0):** `member_badges` table + `show_card` opt-out +
`group_badges` peer-read RPC (migration 0079); `lib/badges.ts` = 33-badge catalog (`BADGES`) +
pure `evaluateRound` (35 unit tests). Not yet wired into anything.

**Phase 2 — surfaces + wiring (TODO):**
- [x] Compute-on-finish + backfill unified as `syncBadges` (recompute+diff on rounds change) — v1.124.0.
- One-time backfill of existing finished rounds (chronological, so 'first'/'best' resolve correctly).
- **PlayerCard** component (reused self + peer): photo, handicap index + trend, career bests,
  badge highlight row (hidden scrollbar, a badge half-clipped at the right edge as the scroll cue),
  recent-form = last-5-differentials rolling average as a smooth line. Coach + weakness panel stay PRIVATE.
- [x] **AchievementsWall** in the Profile tab (earned vs locked, grouped, counts+records) — v1.124.0. ('See all' link from the card still TODO.)
- [x] Players-tab roster rows tappable -> peer PlayerCard (v1.127.0, via group_badges + group_cards / migration 0080).
- [x] `show_card` opt-out toggle (v1.128.0) + member-to-member contact (phone tap + PII-free nudge, migration 0081).
- [x] Dashboard teaser (v1.129.0, Variant B strip -> wall with 'Next up' milestone progress).
- [x] Badges-earned-this-round strip on round detail (v1.130.0).
- Peer trend on the card needs the peer's differentials (rounds RLS is own/admin) — likely a small
  denormalized card-stats field or a SECURITY DEFINER RPC; decide when building the card.


## Games redesign — SHIPPED (v1.44.0 → v1.46.1)
Done: **Stroke play** (gross/net, lowest-total leaderboard) · **net-double cap lifted at entry** for stroke play AND four-ball/trifecta so real triples+ can be recorded (handicap still caps each hole at net double via `adjustedHoleScore`) · standalone **four-ball best-ball/shootout (aggregate)** scoring · **guided two-family chooser UI** (Stroke vs Match → Individual/Team) · new team/match games **open on Setup** with a "finish setup first" prompt on the Scorecard until handicaps/teams/matchups are done.

Still open from the original spec:
- **Split skins (DONE v1.47.0)** — no-carryover variant where tied players share the hole. Only *carryover* exists today; "split" was never built. Useful for big fields where carryovers stall.
- **Optional hard-gate:** block the Scorecard entirely until setup is complete (today it's a prompt, not a lock).

## Backlog checklist
Living list. `[x]` = built & verified in code (file noted). `[~]` = partially done.
`[ ]` = open. Check items off here as they ship.

### Setup / Manage Game redesign
- [x] 177.40 preparatory extraction: move the existing post-create setup render/navigation boundary into `components/game/setup/game-setup-workspace.tsx` with zero intended behavior change. Database writes and mutation handlers remain in `GameRoom`; permanent reachability/source-contract guards protect the boundary.
- [x] 177.41 Persistent Game Control Center UX: replace the one-way post-create setup stepper with revisitable Game / Players / Format / Teams & Groups / Review sections, including access back to the saved game details before scoring. Course replacement remains a separate semantic change because it must coordinate holes/tees/player snapshots safely.
- [x] 177.42 setup roster ordering fix: Players and team-assignment rosters are now alphabetized with a stable id tie-breaker, so a tee/handicap/team save followed by `load()` cannot move the edited player merely because PostgreSQL returned rows in a different physical order.
- [x] 177.44 Policy test-fixture correction: add the required `Game.code` field to the dedicated transition-policy test fixture so dependency-backed TypeScript/CI can compile the suite; no runtime behavior change.
- [x] 177.43 Central setup transition policy: one pure ALLOW / CONFIRM / BLOCK policy now governs organizer edits. Structural identity freezes at the first score; individual scorecard reinterpretations remain available with confirmation; scored-player removal/team/group moves are blocked; tee/handicap corrections are explicit whole-round corrections. Course replacement remains a separate pre-score-only implementation.

### Features
- [x] Historical round rating/slope correction (177.39): existing recorded rounds can edit the stored tee rating/slope; the round's course handicap is recalculated from that round's stored handicap index and course par, then differential/app-estimated handicap refresh from the existing round-history engine. Gross-only rounds preserve their total score; game-linked personal rounds do not rewrite game results; course-library data is not changed unless the separate Save course flow is used. No migration.
- [~] Dashboard rework (from the audit) — shipping in pieces:
  - [x] Time-window toggle (v1.116.0): Last 5 / Last 20 / Season / All scopes every stat, chart, and average on the dashboard; the WHS index hero stays on full history (best-8-of-20). Caption shows what's in view.
  - [x] Index-over-time trajectory sparkline in the hero (v1.117.0): running WHS index after each round, gold line + first→current delta.
  - [x] “Where you're gaining & losing shots” synthesis (v1.118.0): 4 categories (off-tee=fir, approach=gir, short game=scramble, putting=putts) on a band-relative 0–100 scale (50=peer avg); verdict Strength/On par/Focus; biggest-opportunity driven by the shared Aspire goal. Scrambling band sourced from Break X; held to a ≥15-round guard. Gated on hole-detail (scores-only golfers see a one-line nudge instead). Aspire control lifted to Dashboard, shared with How-you-compare.
  - [x] Regroup the 17 stat cards (v1.119.0): SCORING (Rounds/Avg vs par/Best/Avg differential/Stableford, always shown) + collapsible “scoring by par 3·4·5”; BALL-STRIKING (Fairways/GIR); SHORT GAME & PUTTING (Scrambling/Putts + collapsible sand/3-putt/penalties). Ball-striking & short-game groups gated on hole-detail. Differentials-used list hidden behind a hero “how?” tap.
  - [ ] Optional: one goal with progress; consistency (differential spread); per-course averages on the dashboard.
- [x] Unfinished-round guard (v1.115.0): can't start a new round while one is unfinished — the ＋ New round button routes you to resolve it first (finish / mark complete / discard). The resume banner now shows the count of unfinished rounds and a one-tap “Discard all N”. Root-caused from real data: `RoundEditor.backgroundSave` inserts an `in_progress` row per session and only the most recent was ever surfaced, so abandoned sessions piled up invisibly (A Masud had 12 at Weequahic). In-progress rounds never counted toward handicap/stats (app already filters them); this just stops the clutter.
- [x] WHS partial-round handicap (v1.114.0): `roundDifferential` now counts 9–17-hole rounds — played holes capped at net double bogey, unplayed holes filled at net par (derived from course_par and course handicap), 9-hole floor enforced. Running index picks them up automatically. Round detail shows a “Partial round — counted for your handicap” banner; rounds-list shows a compact “N net par for hcp” note. Validated against a real 15-hole Francis Byrne round (differential 12.5) as a regression test.
- [x] Admin analytics — golf-cadence engagement (v1.113.0, migration 0078): `get_admin_engagement()` RPC + `AdminEngagement` panel. WAU/MAU on rounds, weekend reach (Fri–Sun golfers/week), weekend-vs-weekday share, rounds per active golfer (28d), new-vs-returning per week, in-game vs solo split. Complements the DAU-framed `get_admin_analytics` (0020) with metrics fit for a weekend-skewed golf app. Measures logged activity (not rounds played-but-unlogged).
- [ ] Large-field leaderboard (>16 players): default to top-10 + a window around the viewer (pinned self-row + neighbors), a My-group / Overall / Flight filter, compact one-line rows (rank · name · thru · to-par), virtualized full-field view only on demand. Mockups shown; build pending. Flight filter depends on Flights (below).
- [ ] In-app desktop pairings builder (large groups) — DECIDED: an in-app desktop screen (never leaves the app), two linked views: a spreadsheet grid (Player · Hcp · Flight · Group · Tee) with live validation, and a drag-and-drop board (unassigned tray → group cards with live 4/4 capacity checks). Plus "auto-fill by handicap". Assumes all players are registered members (accepted requirement — also what makes handicaps/leaderboard/analytics work). Phone flow stays for small groups. Depends on Flights.
  - Inline handicap adjustment on the pairings screen, with a read-only Course Handicap field that recomputes live from the player's index + their chosen tee (slope/rating/par). Design decision to settle: edit should be a per-event override (does NOT overwrite the player's stored WHS index used elsewhere), not a global change.
- [x] Flights Stage 1 COMPLETE — 1a setup v1.141.0, handicap gate v1.141.1, 1b segmented leaderboard v1.142.0. NEXT: Stage 2 season league (group_flights + assignments under Club settings; enable greyed 'Season league'). Stage 3 enhancements (season-long running leaderboard, best-X-of-Y).
- [~] Flights history — Stage 1a shipped v1.141.0 (one-off setup control + data model 0093 + lib/flights.ts). NEXT: Stage 1b segmented leaderboard. Then Stage 2 season. Original note below.
- [ ] Flights (SEASON-LONG handicap bands) — REFRAMED (Jul 2026): flights are defined ONCE at the group/season level and stay stable, NOT split per-event. Model: group-level flight definitions (name + index range) + a persistent player->flight assignment (admin-owned). Default = use the defined flights; "auto-split" is an OPTIONAL convenience to seed assignments from handicap index. Late joiners: RECOMMEND a flight from their index but require the admin to assign affirmatively (no silent auto-place). Each event's leaderboard segments by the player's season flight (snapshot onto game at post time for historical stability). Prereq for large-field leaderboard flight filter, pairings flight column, auto-fill-by-handicap.
- [ ] ENH (from Flights, Jul 2026): Season-long running leaderboard — aggregate results across all of a season's events, per flight + overall, updating as games finish. Depends on season-long flights.
- [ ] ENH (from Flights, Jul 2026): Best X of Y rounds count — configurable per season (e.g. best 6 of 10) so only a player's top rounds count toward the season leaderboard; ties to the season leaderboard above.
- [~] KILLED (Jul 2026): Tee Times for LEMG — the group confirmed it does not want the feature. Not building. Tee Times stays TGC-only.
  - Workflow: one or a few organizers book and post ~5–6 different tee times for up to 20–30 players total; members self sign-up or cancel their spot.
  - Enable per-group, not by hardcoded ID: replace the single-ID gate with a "tee-times enabled" group flag (or an allow-list) and turn it on for LEMG (needs LEMG's group id, like `TGC_GROUP_ID`).
  - **24-hour lock (the core new ask):** unused tee times must be released back to the course ≥24h before play, so signups must LOCK at a cutoff. Reuse existing `tee_times.signup_deadline` + `deadlinePassed()` (+ `max_spots`); default the deadline to (tee-off − 24h) on creation and hard-lock RSVP once it passes so the roster is final.
  - Organizer "unused / under-filled tee times" view before the cutoff, so extras can be cancelled on the platform (status → cancelled) and — a manual step — with the course by phone. The app locks + flags; it does not call the course.
  - Builds on the tee-time roles model (migration 0075, still pending to run): creator manages signups; captain runs the game.
  - Open decisions: hard block vs warn at lock; whether to notify organizers at the 24h mark (a `tee_reminder` push already exists, migration 0074); whether members may still cancel (not add) after lock.
- [x] Marketing one-pagers auto-synced from one source + linked on Help — capability list in `lib/capabilities.json` feeds both PDFs (`npm run gen:onepagers`) and a live “What Birdie Num Num can do” section on the Help page (TGC vs club aware); `public/BNN-onepager-{tgc,club}.pdf` are served + linked; CI job `onepager-sync` fails if the list changes without regenerating (v1.112.0)
- [x] Dashboard: running handicap index + differential/form trend charts — `components/dashboard.tsx`
- [x] Dashboard: stats vs peer group + "Aspire to" goal band — `components/compare-stats.tsx`, `lib/benchmarks.ts` (cited Break X Golf percentile tables)
- [x] In-app "How do I…" help search (no-LLM, offline FAQ) — `components/help-search.tsx`
- [x] Feedback / wishlist capture + admin review tab — `components/feedback.tsx`
- [x] Post-round stats completeness reminder (FIR/putts, par-3 aware) — `components/round-detail.tsx` (StatsReminder)
- [x] Pre-conclusion completeness popup (endGame + finish-group) — `components/tournaments.tsx`
- [x] Copy scorecard / leaderboard to chat as plain text — `components/share-card.tsx` ("Copy as text")
- [x] Round-summary action row on one line — shipped v1.63.0
- [x] Scoring audit trail (who/when/old→new per hole) — migration 0042 + admin view
- [~] "No tee set — playing off scratch" warning — non-silent in StrokesSummary + setup-missing list (`tournaments.tsx`); optional gentle finish-time confirm NOT built
- [ ] Real GHIN auto-import — deferred (needs GHIN-login backend; ToS/credential risk). Manual handicap + "Post to GHIN" export exist today.

### Hardening (deferred, not urgent)
- [x] Server-side score validation (bounds sanity-check trigger) — migration 0040
- [x] Auth-login disconnect (removed user can't silently re-join) — v1.50.0 / migration 0038
- [x] Whole-array score writes — reviewed; non-issue by design (single-writer marker model)
- [~] Surface silent `catch{}` failures — bet-post now shows the real error (v1.111.1); `recordMyGameRound` / `logActivity` / background save still swallow
- [x] Shared course-data blast radius — GATED: a member edit applies to their own club only and queues for admin GLOBAL approval (`course_edit_requests`; `manage.tsx` approve/keep/reject). Doubles as the member correction workflow (Courses → All App Courses → edit SI/yardage/par + reason). Residual: takes effect for the submitting club immediately, and no correctness check beyond validateStrokeIndexes (SI 1–18 once). Possible polish: a labelled "Suggest a correction" button for discoverability.
- [x] Orphaned support sessions — auto-expire after 12h (`expire_support_sessions`, migration 0039); reaped opportunistically on admin enter + oversight-overview load. Nuance: opportunistic, not a hard scheduler.
- [ ] Default-group auto-join reach (BY DESIGN, monitor) — `join_default_group` (0038) adds any signed-in, non-blocklisted user to the `is_default` club on load and adopts their homeless rounds. Safe while invite-only + `banned_emails` blocklist hold; a liability only if sign-ups ever open to the public.
- [x] Automated testing — 6 TS suites (~480 assertions: golf math, money/betting, stroke alloc, grouping, legs, sync) + CI `robustness.yml` (tsc/test/build on every push/PR + daily) + read-only schema guard (`ci/schema-check.sh`)
- [~] Behavioral tests for PL/pgSQL RPCs — existence-checked (`verify_migrations.sql`) but not behavior-tested (no pgTAP); validated ad-hoc in Postgres per change

### Ops / pending (carried from recent sessions — action items, not code)
- [x] Migration 0075 (tee-time roles) — CONFIRMED applied (pg catalog check, Jul 2026)
- [x] Migrations 0076 + 0077 (duplicate-hole fix) — CONFIRMED applied
- [x] Migration 0073 (bet / tee-new / game-finished / group-member notifications) — CONFIRMED applied
- [x] Migration 0071 (name title-case backfill) — not needed: no lowercase names present (checked Jul 2026)
- [ ] Group push onboarding — v1.111.3 added the iPhone install warning; members still need to install from Safari + enable to actually enroll

## Housekeeping
- **Marketing one-pagers:** single source `lib/capabilities.json` → `npm run gen:onepagers`
  (`marketing/make_onepagers.py`) writes `public/BNN-onepager-club.pdf` + `public/BNN-onepager-tgc.pdf`
  and the `marketing/onepager-content.txt` manifest. The Help page reads capabilities.json live.
  Add a feature in capabilities.json, run the script, commit. CI `onepager-sync` guards drift.
  (Old `make_onepager.py` / `Birdie-Num-Num-overview.pdf` superseded.)

## Shipped
- v1.111.3 - Push notifications: explicit iPhone install warning + subscription hardening (client-only, no migration). The in-app Notifications section now shows an unmissable red warning in the iPhone-not-installed state stating that phone notifications only work when BNN is installed to the Home Screen from Safari and opened from that icon, with numbered steps and the Chrome caveat. Hardening: new syncPushSubscription() (lib/push.ts) re-saves this device's live browser subscription on app open (app/page.tsx) and on the settings screen — healing an iOS-rotated endpoint that the SW re-subscribes but can't persist, and repairing a row the sender disabled. The settings toggle now reflects true server enrollment (a saved row) instead of just the browser subscription, so it can no longer show a false "on". Root context: push_subscriptions was empty for everyone because iPhone users had been trying from Safari rather than an installed PWA, and nothing re-persisted rotated subs.
- v1.111.2 - Fix duplicate-hole doubling on posted rounds (migrations 0076 + 0077, plus a client guard). Root cause: `holes` had no unique constraint on (round_id, hole_number), and both posting functions (post_game_rounds/post_group_rounds) do delete-then-insert, so two concurrent posts of the same (game,user) — likely in group scoring when several finish a tee group at once — each snapshot no committed holes under READ COMMITTED and both insert a full set, leaving 36 rows for 18. That doubled gross/net/Stableford and the scoring buckets and rendered each hole twice. Fix: 0076 adds unique index holes_round_hole_uk; 0077 changes both functions' hole insert to `on conflict (round_id, hole_number) do update` so a racing post updates in place instead of duplicating (validated on Postgres: double-post now yields 18 holes, gross correct; manual dup insert rejected). Client belt-and-suspenders: new dedupeHoles() in lib/golf.ts, applied at the round-load points in home.tsx and manage.tsx, collapses any duplicate hole rows (preferring the scored copy) so the UI can't double-count even on legacy data. Note: individual round delete is soft (deleted_at, holes survive); deleting a game with same-day rounds hard-deletes the round + holes.
- v1.111.1 - Bet-post error hardening + migration audit tool (no migration). Both bet-post paths in tournaments.tsx (initial post + re-post after edit) now surface the real Postgres/PostgREST error in the rolled-back message and console.error the full {payers,shares} error objects, instead of a generic "Couldn't post the splits — rolled back." Motivated by a live incident where migration 0063 (expense_shares.sponsor_user_id) hadn't been applied, so every share insert was rejected with an opaque message. Added ci/verify_migrations.sql: a one-shot read-only audit that checks a sentinel DB object per migration (0014-0075) and reports present=true/false, so an unapplied migration is caught in one pass rather than one bug at a time.
- v1.111.0 - Tee-time roles opened up (migration 0075). ANY active member can now create a tee time (was admin-only); the tee-time CREATOR can manage all signups for it (mark in/out, promote, remove guests) and edit/cancel/reminder/sign-up-link — i.e. acts as organizer for the tee time they made. Captain assignment/reassignment allowed for admin, creator, or current captain (new captain must be RSVP'd In), via SECURITY DEFINER rpc set_tee_time_captain (so it grants no other edit rights). The captain sets up the game: guided flow in the tee-time detail walks organizers to assign a captain (can be themselves if In), then the captain gets "Create game from this tee time"; game runs off created_by === user.id as before. Game→tee-time link now via rpc link_tee_time_game (caller must have created the game + be captain/creator/admin, same group). RLS: tt_insert opened to active members (created_by must = caller); ttr_insert/update/delete add the tee-time creator as an organizer. Validated on Postgres (15-case authorization matrix). Admin can still create the game directly as a fallback.
- v1.110.1 - Tee-time form fixes (no migration): (1) signup-deadline default no longer lands in the past — was always play_date-3d (so a round tomorrow got a deadline 2 days ago); now clamped to [today, play_date]. Added save-time validation (new tee times: no past play date, no past deadline; always: deadline not after play date) plus native min/max on the date inputs. (2) Date fields (Play date, Signup deadline) now have a grey caption line beneath them ("Tap to choose the round date." / "Auto-set 3 days before — tap to change. Can't be in the past.") since type=date inputs with appearance:none render as an empty bar and ignore placeholder.
- v1.110.0 - Tee-time reminders (time-based) live via Supabase pg_cron (migration 0074): (A) deadline nudge ~24h before signup_deadline to active club members with no RSVP row; (B) morning-of (06:00-12:00 ET on play_date) to players who chose 'in'. Function only INSERTs tee_reminder notifications -> existing webhook/push pipeline (no pg_net/Edge Function). De-duped per (user, tee time, kind) via link marker (&r=deadline / &r=day); no new table. Flipped tee_reminder live in prefs. ALSO: Net Stableford leaderboard fix - header aligned to rows (padding 9px 16px, avatar-spacer 40), Thru/Gross/O-U/Pts columns widened to 44/48/44/40 (header + rows), name font 14 + leaderName shortener (full name -> "First L" -> as much of a long first name as fits). App code + migration 0074.
- v1.109.0 - Wired 4 event notifications (tee_new, bet_posted [6h dedup], game_finished, group_member) via triggers; flipped live in prefs menu. Migration 0073. Only tee_reminder (needs pg_cron) remains 'soon'.
- v1.108.1 - RLS fix: profiles readable by co-members (shares_active_club helper). Members now see club-mates' names/avatars in Club list, Players, Money, game roster. Migration 0072. Was: self-or-admin only, so members saw emails.
- v1.108.0 - Member-facing lists show names (email only for no-name pending invites); Club list alphabetised by name. Migration 0071 title-cases existing names to match app's titleCaseName. Admin Users panel keeps email.
- v1.107.0 - UI rename Group -> Club everywhere user-facing (roles stay members/admins). In-game group concept (tee groups, group scoring/scorecard/scorer) preserved. DB + code internals unchanged. No migration.
- v1.106.0 - Groups tab now visible to all members (showGroupsTab=true) so any member can request a new group + switch groups. No migration.
- v1.105.0 - Push notifications phase 2: Vercel sender route (/api/push) + Supabase notifications webhook + event triggers (game_added, money_owed [6h de-dupe], money_paid) + per-type Push/In-app/Off preference menu + ?tab= deep links. Migration 0070. Requires SUPABASE_SERVICE_ROLE_KEY + PUSH_WEBHOOK_SECRET env vars and the DB webhook.
- v1.104.0 - Push notifications phase 1 (subscription plumbing): push_subscriptions table + RLS, profiles.push_prefs, notifications type/link, create_notification extended; SW push/click/subscriptionchange handlers; Profile opt-in with iOS 'install via Safari' path. Migration 0069. Requires Vercel VAPID env vars. Phase 2 (sender + webhook + event wiring) pending.
- v1.103.0 - Admin Users list gains a per-user 'Test account' toggle (admin_set_test on any user), so a second test account can be excluded from analytics. No migration.
- v1.102.0 - Analytics accuracy: rounds = completed only (deleted excluded), started tracked apart, abandoned% spans games+rounds; opens counter -> unique+total views for today/week/month (stickiness stays unique); test-account mode (profiles.is_test, admin toggle) excluded from all metrics; new stats (rounds/user, churn, round-completion%, engagement: tee times/RSVPs/bets/settled/invites/joins/group-scoring%). Incomplete-round nudge (finish/mark complete/delete). Weekly profile-completion nudge. Auto title-case profile names. Migration 0068.
- v1.101.0 - (a) Group scoring: every player sees their own card in Results; non-marker's gross is view-only (kept by X) with stats editable via the chokepoint (ScoreEntryCard/HoleScoreModal scoreLocked mode). (b) Admin 'Copy sign-up link (new players)' on a tee time mints a group invite code + /join/<code>?tt=<id> so a brand-new player joins the group and lands on the tee time to RSVP; existing members skip the join. No migration.
- v1.100.1 - Results tab now shows the group scorer their own individual card mid-round (gate fixed from 'any marker exists' to 'someone else owns my row'). No migration.
- v1.100.0 - Group scoring: a player can keep their OWN putts/fairways/sand/penalties (tap own row in the group card; score greyed/view-only, kept by the marker). Last-write-wins on stats. Server-enforced by save_hole_stats chokepoint (migration 0067). Client writes are now column-scoped (only-changed-columns) so the two writers never clobber. Individual scoring unchanged.
- v1.99.4 - Six-hole segment card ranks the in-progress leader by under-par pace (points/net relative to holes played), matching the main leaderboard, instead of raw cumulative points; shows the leader's own points·thru. Completed sixes and payouts unchanged. No migration.
- v1.99.3 - Betting consistency: overall 1st/2nd (and clean sweep) only pay once all 18 are in for every bettor ('no payout yet' until then), matching the sixes; sixes tightened to require all bettors complete that six. Mid-round display only; final posted amounts unchanged. No migration.
- v1.99.2 - Games with <=4 players default all players into one tee group at creation (tee off together); organizer can still split manually. No migration.
- v1.99.1 - Bet-generated Money guests tagged with source_game_id (migration 0066), keyed per game (re-post reuses; different game = separate record), and hidden from the add-a-guest picker + Retire list so they don't clutter deliberate Money guests. Group-agnostic. Names still resolve on expense detail + 'incl.' balance line.
- v1.99.0 - Guests can be in a posted bet: booked as their own line (win or lose), attributed to game_players.guest_of sponsor. Migration 0065 adds guest support to expense_payers (mirrors 0063 for shares); settle-up resolves payer guest->sponsor; bet guest materialized as a Money guest at post time (dedup by name). Still blocks unsponsored guests / non-member accounts. Tests added.
- v1.98.0 - Money: per-expense guest sponsor (blank+required on each expense; sponsor moved from group_guests to expense_shares.sponsor_user_id, legacy fallback keeps old balances). Guest creation is name-only. Retire-guest (archived + optional became_member_id) hides a guest from new-expense picker without touching history; un-retire restores. Migration 0063. Tests added.
- v1.97.1 - Game guests made per-game only. Removed group_guests auto-writes + the 'past guests' quick-pick from both game guest-add flows; kept per-game guest_of (sponsor) for the randomizer. Tee-time handoff guests still seed into setup. Money's guest feature untouched (betting posts by user_id, so nothing depended on the writes). No migration.
- v1.97.0 - Resume drafts for course creation + tee-time creation, on a shared lib/form-draft.ts helper (game setup refactored to delegate). New-course editor and new-tee-time form each save a device-local draft and show a 'Resume?' banner (Resume/Start fresh), cleared on save. Editing existing records is not drafted. No migration.
- v1.96.1 - Automated robustness CI (.github/workflows/robustness.yml): job 1 tsc+test+build; job 2 read-only DB schema guard (ci/schema-check.sh + assert-defaults.sql) that hard-fails if a state-column default drifts (the automated SMOKE_TEST). Enable by adding SUPABASE_DB_URL secret. App/code unchanged; no migration. Validated against real Postgres.
- v1.96.0 - Resume interrupted game setup. Device-local draft (lib/setup-draft.ts, keyed by group+teeTime) saves in-progress CreateGame state (name/date/course/tee/format/options/members/guests/teams); a 'Resume your setup?' banner offers Resume (restores, course matched by name) or Start fresh; draft cleared on create. Seed prefill guarded so Resume isn't overwritten. No migration.
- v1.95.0 - Robustness hardening (RUN migration 0062). (1) Defensive writes: all game_players inserts set NOT-NULL state cols explicitly via shared GP_STATE_DEFAULTS (fixes the whole missing-default class, not just bets). (2) Migration 0062 re-asserts defaults on ~18 columns that 'add column if not exists ... default' can silently skip. (4) Global toast (components/toast.tsx) surfaces failed game-setup writes (add member/guest, tee-group, bet toggle, randomize) instead of silent no-ops. Added SMOKE_TEST.sql (Supabase SQL-editor smoke check for default drift; read-only + rolled-back).
- v1.94.3 - Fix: 'null value in column bets' on game setup. Member inserts (roster/self-join/add-member) omitted bets and relied on the DB default, which fails if game_players.bets is NOT NULL without a default. All four game_players inserts now set bets explicitly (members true, guests false). Code-only; optional 'alter column bets set default true' offered to restore the root-cause default.
- v1.94.2 - Tee-time deep link now auto-switches to the tee time's group. home.tsx resolves the tee time's group_id (RLS-scoped to the user's memberships), switches active group + persists, and gates initialTeeId behind a deepReady flag so Tee Times only tries to open it once the right group is loaded (fixes the race where it consumed the link against the wrong group). Graceful fallback when unknown/not-a-member. Code-only.
- v1.94.1 - Added the clickable deep link (\U0001F449 Open in the app: /?tt=<id>) to the main 'Copy for WhatsApp' tee-time export; previously only the reminder message carried it. Uses the existing deep-link capture (survives Google sign-in). Code-only, no migration.
- v1.94.0 - Randomize groups + guest sponsorship (MINOR; RUN migration 0061). New game_players.guest_of records each guest's sponsoring member (populated from the tee-time RSVP on handoff, and via a 'Guest of…' picker + a 'past guest' quick-pick sourced from group_guests on both the create-flow and in-game add-guest; new guests sync back to group_guests; in-game guests now insert bets=false). New set_tee_groups batch RPC writes all tee groups atomically (creator/admin gated). '\U0001F3B2 Randomize groups' in the Stableford/stroke Groups step shuffles into balanced foursomes keeping guests with their sponsor; a sponsor keeps a full foursome (self + up to 3 guests) and any overflow guests are left unassigned with a naming banner for manual placement; never >4 per group; pre-round only (disabled once scores are in / a group is locked). Pure lib/grouping.ts + 281 tests.
- v1.93.2 - Tee-time reliability sweep (PATCH; RUN migration 0060). #1 organizer/RSVP actions capture Supabase errors, surface a message, and skip the success log + navigation on failure. #2 DB assigns tee-time number atomically (advisory lock + unique index; migration 0060) so concurrent posts can't collide; client seq is now a display preview only. #3 max_spots validated 1-60, blank=60 (fixed 0->null and negative footguns; input has min/max/step). Waitlist wording clarified (still signed up, auto-promotes) with 'Waitlist #N' position and 'In the field' status; computed model unchanged.
- v1.93.1 - Bug-fix sweep (PATCH; code-only, NO migration). #1 re-post rolls back a half-written expense on split failure (clean un-post instead of wrong balances). #2 organizer mark-out/maybe clears that member's guests (no lingering/reappearing guests). #5 'who's betting' now derives from the persisted bets flag (same source as the clean-sweep banners) so they can't disagree; toggle is optimistic + persisted, removed the separate in-memory list. #7 stale-notify guard resets when winnings are corrected so a new stale episode re-notifies. Round-delete confirm for game-linked rounds clarifying it only affects personal history, not the game/winnings. Dropped/left: #3, #4, #6.
- v1.93.0 - Betting->Money Phase 2 (MINOR; NO migration). Detects when a score edit makes the posted bet winnings stale (posted expense payers/shares vs live recompute). Organizer sees 'Review & re-post' in the Betting panel with an old->new per-bettor preview; play view shows a room banner (edit-time warning) and the organizer is notified (bet_stale + best-effort push). Re-post deletes the old linked expense and posts the corrected one; settlements are group-level so computeBalances reconciles automatically (overpayers show as owed back), residual settles via normal Settle. Logged bet_reposted. Also fixed a v1.92.0 bug where the bettor-sync effect re-added guests to the bet (now respects bets!==false).
- v1.92.0 - Betting include/exclude a player (MINOR; RUN migration 0059). Per-player game_players.bets flag; TGC members default in, guests default out. Betting-panel 'Who's betting' toggles persist via organizer-gated set_player_bets RPC (buttons disabled for non-organizers); realtime keeps banners synced. Excluded players still play + show on the leaderboard tagged 'no bet' ($0); pot + payouts computed over bettors only, so an excluded low-scorer hands 1st to the next bettor (amateur-in-a-pro-event). Clean-sweep watch/achieved banners follow the money (segWinnersBet/segTotalsBet); standings still show all scores. Tests added for bettor-only payout.
- v1.91.0 - Tee Times guest handling (MINOR; NO migration). (1) Guest carry-forward: the P4 handoff now carries IN-list guests into Create Game as guest players; those without a handicap show a NEEDS HCP flag + inline index field and are still created (play off scratch) if left blank (corrects v1.90.0 which skipped guests). (2) Drop-a-guest: organizer can remove an individual guest from a member's IN row on the Signups tab (removable chips); frees one spot and the next waitlisted member auto-moves into the field by signup order; logged tt_guest_removed and the host is notified.
- v1.90.0 - Tee Times P4 (round→game handoff, MINOR; NO migration). Organizer detail shows 'Create game from this tee time' (no game linked + IN list non-empty) or 'Open linked game' (once linked). Create hands a seed up via home.tsx (one-shot gameSeed/openGameId, cleared on leaving Games; mirrors moneyInitialTab) → Tournaments opens Create Game prefilled with course (+ default tee), play date, and IN-list members preselected; organizer picks format/tee/allowance and creates; on create the game id is written to tee_times.game_id and a tt_game_linked row is logged. Group/tee-group assignment stays manual (game setup) and guests are added manually in review (no per-guest handicap edit UI). Also: TGC tee default = 'member' tee by name, else tee closest to 6400 yds, else first (defaultTeeIdx, TGC-gated); Stableford/100% is already the app default. Activity-log timestamps now include the year (visible to all on the Activity sub-tab).
- v1.89.0 - Tee Times P3 (notifications/reminders + activity log, MINOR; NO migration). (1) DEADLINE REMINDER as a WhatsApp export with a deep link: organizer taps 'Copy reminder for WhatsApp' on the detail → pastes to the group chat; the message ends with birdienumnum.vercel.app/?tt=<id> which opens the app straight on that tee time's RSVP window. Deep-link handling added in app/page.tsx (stash ?tt= to localStorage before auth, clean URL) + home.tsx (read once, open Tee Times tab, pass initialTeeId → tee-times.tsx opens detail + RSVP sheet). (2) ACTIVITY LOG to group_activity (0051, immutable + member-visible) with tt_-prefixed actions (tt_posted/tt_cancelled/tt_rsvp/tt_rsvp_org/tt_promote/tt_captain), each with meta.{tee_time_id, seq}; new Activity sub-tab on the detail shows that tee time's history ('but I signed up' resolution). money.tsx filters tt% actions out of the Money log. (3) UI: shared Eyebrow got an optional style prop; Tee Times spaces the gold section labels (list + Signups) that were sandwiched against the cards. Decision: member-facing comms lean on the WhatsApp posts (posted/reminder), so no duplicate in-app 'posted' bell was built.
- v1.88.0 - Tee Times P3 (part 1): 'Copy for WhatsApp' export on the tee-time detail (Info tab). Header uses the live GROUP NAME (so a rename shows correctly) + tee time #, title/auto-name, type, date, all tee-off times (slash form), course, captain, and signup deadline. Lists IN (with total/max) then WAITLIST only, one line per player: 'First L (index · CH n) +guests', showing both handicap index and course handicap. Course handicap is derived from the tee time's course in favorite_courses using the first tee as reference (falls back to index-only if no tee data). Still to do in P3: notifications (posted / deadline-approaching / non-responder nudge).
- v1.87.5 - WhatsApp round recap reformatted to the compact one-line-per-player standings: 'First L - front6/mid6/last6 total . Gross gross' (e.g. 'Amit S - 13/15/17 45 . Gross 78'), rank number dropped (list is sorted). Names are First + Last-initial throughout the recap (standings, sixes, overall, money). SIXES/OVERALL/MONEY sections otherwise unchanged.
- v1.87.4 - Tee Times: the scheduled-round summary now lists ALL tee-off times in compact slash form (e.g. 8/8:10/8:20) in the detail header and the Info "Tee-off" row, and the home/needs-response nudge shows all times instead of only the first.
- v1.87.3 - CRITICAL resilience fix: v1.87.1/1.87.2 filter rounds by .is(deleted_at,null); if migration 0058 hasn't been run the column doesn't exist, the query errors, and loadRounds treated null data as 'no rounds' — showing an EMPTY rounds list (no data was deleted; every round was intact in the DB). Now loadRounds (and both manage.tsx player-round readers) detect the error and fall back to an UNFILTERED query, so a missing column / any query error can never blank the list again. Running 0058 restores the deleted_at filtering. NOTE: run migration 0058 regardless — without it, soft-delete of rounds won't persist.
- v1.87.2 - Round-delete fix, hardened: now soft-deletes EVERY round via an owner UPDATE (sets deleted_at) instead of a hard DELETE for manual rounds. Reason a deleted round survived even after also deleting the game: a hard DELETE that RLS doesn't permit silently removes 0 rows (the code never checked), and deleting a game keeps already-posted rounds unless same-day — so the row never left and kept feeding stats/handicap. UPDATE (owner has full access) is reliable, and the delete now surfaces an error if it fails. Still requires migration 0058 (rounds.deleted_at). Reminder: the Tee Times detail already has an organizer Edit button (v1.87.0) to fix a tee time (e.g. add a forgotten course).
- v1.87.1 - Bug fix: deleted rounds were still counting toward stats & handicap. Root cause: a game-recorded round (game_id set) that was hard-deleted got silently re-inserted by recordMyGameRound() the next time the ended game was opened. Fix: game-recorded rounds are now SOFT-deleted (rounds.deleted_at, migration 0058); every stats reader (home loadRounds, manage player-stats x2) excludes deleted_at IS NOT NULL, and the re-post existence check still finds the hidden row so it updates in place instead of re-inserting — so the delete sticks through reopen/re-end. Manual rounds (no game_id) are still hard-deleted. Also confirmed: all TGC-specific behavior is gated by group_id === TGC_GROUP_ID (not name), so renaming the group is safe; and the Rounds tab already lists a user's rounds across every group (loadRounds is by user_id). Requires migration 0058.
- v1.87.0 - Tee Times Phase 2 (organizer & captain, MINOR): (1) organizers can EDIT a tee time (the create form doubles as an editor — prefilled, keeps the number, saves changes); (2) CAPTAIN assignment — Info tab shows the captain with Assign/Change (picks from the In list) and a Duties checklist modal (default duties; group-configurable later); (3) signup-DEADLINE late-change warning — RSVP sheet shows a warning banner once the deadline has passed (non-organizers) but still allows responding; (4) past tee times are FROZEN for non-organizers (no RSVP; 'This tee time has passed'); organizers retain edit; (5) organizers can PROMOTE a waitlisted player ('Move up' bumps their signup order into the field). No schema change (uses 0057).
- v1.86.2 - Tee Times fix: Play date & Signup deadline (native date inputs) were overflowing the right edge on iOS/Safari because the native control ignores width:100% and sizes to its own intrinsic width. Fixed by stripping native appearance (-webkit-appearance/appearance: none) and capping width (maxWidth:100%, minWidth:0) on both date fields.
- v1.86.1 - Tee Times refinements: (1) create-form fields kept within phone width — the side-by-side Max spots / Signup deadline row is now single-column (a native date input + number input no longer overflow a narrow screen); (2) tee-off time(s) are now REQUIRED to post; (3) a tee time with no title now displays as Type · Course · Date (e.g. 'Scheduled · Forest · Jul 19') instead of a generic 'Tee time'; (4) tee-time numbers now follow a year+round convention — 2-digit year + per-year count (2026 round 1 = 2601, counting resets each year).
- v1.86.0 - Tee Times Phase 1 (TGC-gated, MINOR): new components/tee-times.tsx and a 'Tee Times' entry in the More menu (shown only for the TGC group). Organizer/admin can create a tee time (type Major/Scheduled/Friendly, title, date, tee-off times, course from the group's favorite_courses, max spots, auto-filled deadline, notes). Members RSVP In/Out/Maybe with named guests; over-capacity In responses show as Waitlist. Detail view has Info + Signups sub-tabs; Signups shows In/Maybe/Out counts and lists (handicap index + guests), a waitlist tag, and organizer mark-in/mark-out for responders AND not-yet-responded members. Filters Upcoming/Past/Cancelled; organizer can cancel a tee time (moves it to Cancelled). Reuses group_roster RPC, favorite_courses, C palette + ui helpers. Requires migration 0057. Event-type labels are hardcoded for now (group-configurable later); course handicap display and the round->game handoff are deferred.
- v1.85.2 - Tee Times scheduling — Phase 0 foundation (no UI yet): migration 0057 adds tee_times + tee_time_rsvps (multi-group, group_id-scoped) with RLS mirroring the money tables (members read; organizer/admin or creator manages; members write own RSVP, organizer writes anyone's). New SCHEDULING_PLAN.md. Name is 'Tee Times' (not 'Rounds', which BNN already uses for recorded golf). Event→game handoff deferred (captain sets up the game manually for now); guests are a name list on the RSVP. RUN migration 0057 before the UI ships. Phase 1 = create/list/RSVP/waitlist, TGC-gated.
- v1.85.1 - Permissions robustness: the Betting→Money membership check now resolves group members via the SECURITY DEFINER group_pay_roster RPC (member-safe, same pattern as the Money tab) instead of a direct group_members read, so it doesn't depend on non-admin RLS visibility. Verified the money tables (expenses/shares/payers/settlements/group_activity) all grant SELECT to any active group member (not admin-only), so net losers can see the posted bet and their balance. No schema change.
- v1.85.0 - Betting→Money Phase 1 (TGC, user-visible): "Post winnings to Money" button in the Betting panel, shown only when the game has ended, the current user is organizer/admin, and a pot exists. Blocks with a message if any bettor isn't a TGC group member (guests included). Confirm screen lists each player's net (+/-), clean-sweep note, and a live zero-sum check; Confirm posts ONE 'Bet' expense (payer_user_id + expense_payers = net winners, expense_shares = net losers) linked via source_game_id/source_kind, and logs to group activity. Un-post deletes the linked expense and, if settlements were recorded since posting, writes a reversal log of those payments to group activity. Requires migration 0056. Score-edit detection / re-post approval is Phase 2.
- v1.84.1 - Betting→Money Phase 1 foundation (no UI yet): migration 0056 adds expenses.source_game_id + source_kind with a one-bet-per-game unique index; new pure lib/money.ts betResultToPost() maps a settled bet's per-player nets to a single balanced expense (net winners -> payers, net losers -> shares, kept zero-sum in cents via largest-remainder). +10 money tests. Locked plan decisions: reuse existing 'Bet' category with 'TGC bet — {game}' description; un-post allowed anytime but writes a reversal log of recorded payments to group activity. RUN migration 0056 before the UI ships.
- v1.84.0 - (1) Expandable per-player six-hole segment leaderboard under the SIX-HOLE SEGMENTS section, in the Group Results grid format (Player · Thru · 1-6 · 7-12 · 13-18 · Total net Stableford), sorted by total, segment leaders highlighted, your row shaded, collapsed by default. (2) Clean Sweep achieved celebration banner (gold with glow, brooms flanking a trophy, congratulates the player) shown at the top of the game view when the sweep is confirmed (all three sixes won outright by the same sole overall leader); TGC only. (3) Betting split now displays dollar amounts of the pot (Each six / 2nd / 1st) instead of percentages when a pot exists. (4) Added lib/golf.test.ts locking computeBetting: net = winnings - ante, tie splits a segment evenly, tie for 1st pays no separate 2nd, clean-sweep doubling, all zero-sum (21 tests).
- v1.83.8 - Clean Sweep Watch banner is now restricted to the TGC group only (added group_id === TGC_GROUP_ID to the render condition). Other groups never see it. Segment-leader display on the six-hole cards is unchanged (general).
- v1.83.7 - Six-hole segments now show the live LEADER while a segment is in progress (name + points/net + 'thru hole N', with leading/tied tag and a 'Not started' state) instead of 'Not complete yet'. New Clean Sweep Watch banner (gold, black hand-drawn brooms sweeping inward, 2 rows) shows at the top of the game view when one player has won the first two sixes outright and is the sole leader of the last six with < 4 holes to play.
- v1.83.6 - The home-screen owe banner now opens the Money tab directly on the Settle screen (was landing on Balances). Threaded an initialTab into MoneyTab; a one-shot flag in Home is cleared whenever you leave the money tab, so normal re-entry still opens on Balances. User can still tap Balances/Log to investigate.
- v1.83.5 - Readability: 10px minimum font floor across the whole app. Bumped all 15 sub-10 sizes (7.5/8.5/9/9.5) up to 10 - match-card stat labels, scorecard column + player-header lines, tee names, YOUR GROUP eyebrow, share-card yardage, roster/setup headers, stats table header, admin index. Rule recorded in README (never use fontSize below 10).
- v1.83.4 - Group scorecard cells + OUT/IN/TOT subtotals now show TWO net Stableford scores on relative games: orange box (top-right) = match handicap, blue box (bottom-right) = course handicap, matching the orange/blue dots on the left. Non-relative games keep the single green badge. Legend updated.
- v1.83.3 - Consistency: ALL Stableford on the group + individual scorecards now scores off the individual (full course handicap) strokes on relative games. Fixed the group OUT/IN/TOT subtotals and the individual ScoreEntryCard per-hole points + six/nine subtotals (new sfRecv helper) to match the per-hole badge and the side-game legs. Match/four-ball/trifecta MATCH scoring (relative) and pure Stableford/stroke leaderboards (own allowance) are unchanged. Read-only round card + solo rounds untouched.
- v1.83.2 - Lighter blue (C.indivDot #5AA9E6) for the individual/course-hcp dots so they read clearly on the dark-green header and cream cells (was C.bogey #2E5AB8, kept for over-par scores).
- v1.83.1 - Group scorecard: under each avatar now shows two handicap lines on relative games - 'match hcp N' (orange dot, relative) and 'course hcp N' (blue dot, full course handicap). The per-hole Stableford badge is now scored on the blue (individual / full course handicap) strokes, not the relative match strokes. fullStrokes() changed to use FULL course handicap (100%, no match allowance) - the blue-dot / side-game basis - so it no longer applies the game's allowance %. Match allowance still lives only in the relative dotStrokes path. Note: this shifts the low-net / Stableford side-game totals vs the earlier 90% basis (winners at Architects unchanged).
- v1.83.0 - Dual handicap dots on scorecards. On relative games (match / four-ball / trifecta) the cards now show BOTH stroke allocations: orange = match strokes (relative, existing) and blue = individual strokes (full playing handicap, the low-net / Stableford side game). Group entry card: orange top-left (unchanged), blue added bottom-left. Individual ScoreEntryCard: orange match dots over blue individual dots in the Str column; the dots column now also appears for the group's low player (0 match strokes but has individual strokes). Legends updated to name both colors. On stableford/stroke games nothing changes (the single orange set already is the full-handicap strokes). Uses fullStrokes() from v1.82.2.
- v1.82.2 - Fix: Group results side game (low net / Stableford) was scoring off the trifecta's RELATIVE match handicaps (group low plays scratch). It now uses each player's FULL playing handicap via new fullStrokes(), so the individual leaderboard is correct. Trifecta match scoring unchanged. +2 tests.
- v1.82.1 - Money/Add expense: "Paid by" no longer defaults to the current user. A new expense starts with no payer selected (dropdown shows "Select who paid"; multi-payer starts empty) and can't be saved until one is chosen. Editing still shows the real payer.
- v1.82.0 - Money: unmark payments. Settle screen now has a "Payments recorded" list; admins can unmark any recorded payment (and anyone can unmark ones they recorded), reversing it and recomputing balances. Uses the existing settlements delete policy (admin-or-creator) - no migration.
- v1.81.0 - Money: Zelle added as a third pay method. Profile has a Zelle contact field (phone/email); Settle screen shows a Zelle button that surfaces the recipient's contact + amount to copy (Zelle has no deep link), then mark settled. Migration 0055.
- v1.80.0 - Money: group-wide "Fewest payments / As entered" toggle on the Settle screen (admin-controlled, migration 0054). As-entered uses new tested pairwiseDebts() so each payment matches a real shared expense; admin can mark any of them paid. Fewest-payments (simplify) stays the default.
- v1.79.6 - Group results: points view shows raw Stableford totals again (net view stays over/under par); added a Thru column showing each player's holes played. Leg leader still chosen by pace vs par, so Thru gives the context.
- v1.79.5 - Group results now dynamic (score-to-par): the grid shows each player's score vs par from their own holes played (E / -1 / +2), and the leg leader is whoever is best per hole, so partial rounds compare fairly (e.g. 5 pts thru 2 beats 8 pts thru 4). Leg points chips reworded: in progress "leading, thru N holes" + "Team B +1/2"; complete "Team A wins 1/2".
- v1.79.4 - Group results: players now sorted alphabetically in the grid; the Leg points "leading" lines now show the leading team's name (outlined team-colored chip).
- v1.79.3 - Group results clarity: team colors now match the Trifecta/Four-Ball view (shared teamAccent palette); added an auto-generated scoring description (e.g. "half a pt each 9, 1 pt for the total"); added a "Side game" badge and a note that it's separate from the trifecta result.
- v1.79.2 - Group results legs: shortened Front 9/Back 9 columns to F9/B9 and widened the player-name column so names are fully visible.
- v1.79.1 - Group results legs: fixed mangled special characters (encoding), and points are now awarded only once a leg is complete (all its holes entered by everyone) - the current leader is shown until then.
- v1.79.0 — Group results: legs & team points. Organizer (setup tab, match/four-ball/trifecta) picks a leg scheme (three sixes+total, F9/B9+total, sixes-only, total-only), a metric (Stableford points or low net), and ½-step points per leg. Winning team of each leg takes its points; ties across teams both score, ties within a team score once. All-0 => live per-leg leaderboard. New: lib/legs.ts (+23 tests), migration 0053 (games.leg_config), rewritten GroupSegmentSummary display + LegConfigEditor setup UI.
- v1.78.1 — Group results now defaults to Stableford points (was Low net) in the formats that show it (Match, Four-Ball, Trifecta). The Low net toggle is still there. Other formats' primary standings unchanged (Stableford already points; Stroke is strokes by basis; Skins is net skins by definition).
- v1.78.0 — Money: read-only expense detail for all members (transparency). Tapping any expense (from the Balances list OR a create/edit entry in the Log) opens a full detail sheet — amount, category, date, who paid (with per-payer amounts), the full split, and history — visible to every member. Edit is offered only to the creator or a group admin; everyone else sees “View only”. No migration (existing RLS already lets members read shares/payers).
- v1.77.2 — Money pre-deploy hardening (audit pass). Save now fails safe: if the shares or payers insert errors, a brand-new expense is rolled back (no orphan with wrong balances) and edits surface a clear retry message — no more silent half-saves. Settlement, guest-add, and delete writes now surface errors instead of failing quietly. Confirmed via audit: money-table RLS lets ANY active member read the ledger and insert expenses/shares/payers/guests/activity (no admin gate); update/delete stay creator-or-admin, settlements payer-or-admin; roster loads via SECURITY DEFINER group_pay_roster so every member is visible; activity log is append-only and visible to all.
- v1.77.1 — Money fix: any member can now see ALL group members when allocating an expense. profiles RLS hid other members from non-admins (same issue 0025 fixed for game rosters), collapsing the split/payer lists to just yourself; now loads via a SECURITY DEFINER group_pay_roster() RPC returning every active member's name/avatar + venmo/paypal/phone (migration 0052), with a graceful fallback if the migration isn't run yet.
- v1.77.0 — Money: group activity log (“Log” tab). Immutable, group-wide, visible to ALL members for transparency; append-only (no one can edit/delete log entries — enforced by RLS). Records who did what + when: expense created/edited/deleted, payment marked paid, guest added — crucially group-scoped, so a deleted expense still leaves a trail. Actions stay permission-gated (expense edit/delete = creator or admin; settle = payer or admin). Per-expense History now reads from this log (migration 0051; expense_audit 0050 retired for logging).
- v1.76.2 — Money fix (Settle up permissions): you can now only act on your OWN payment — Venmo/PayPal buttons appear only on rows where you're the payer, and “Mark paid” is limited to your own payment or a group admin (labelled “Mark paid (admin)”). Other rows are read-only with “Only <name> can mark this paid.” Matches the 0048 RLS intent. (Note: settlements RLS still technically permits the payee to insert; tightening to payer-or-admin only would need a small migration — not bundled.)
- v1.76.1 — Money bugfix: per-person share and multi-payer amount inputs now accept decimals/cents. They were storing cents and rendering the value back as cents/100, which stripped the decimal point as you typed; now they hold the raw text and convert to integer cents only where the math needs it (main Amount field was already fine).
- v1.76.0 — Money Phase 2 + allocation UI. (1) Custom split & multi-payer rows now show a running “amount / $X left” beside each person, and the total-remaining moved to the TOP of each section. (2) Category spend summary on Balances — total + per-category bars/percentages (no migration). (3) Expense edit history — create/edit logged to expense_audit (migration 0050) and shown as a History list on the edit screen (who, when, amount). Recipient-confirm intentionally skipped.
- v1.75.0 — Money: multiple payers + allocation tracker. An expense can now be paid by several people (toggle “Multiple payers”, tick who paid and how much, or “Split evenly”) and still split across the group — backed by a new expense_payers table (migration 0049) and multi-payer balance logic (3 new tests). Both the custom split and the multi-payer amounts show a live remaining-to-allocate readout (green when balanced, red when over) and block saving unless they reconcile exactly to the total.
- v1.74.2 — Money: members and guests now sort alphabetically (A–Z, case-insensitive) everywhere they appear — payer/sponsor selects, the split checklist, and balances — so they're easy to find. Sort is preserved when a guest is added inline.
- v1.74.1 — Money refinements: the split section now shows a live “N of M selected” summary (with per-head amount in even mode) while choosing players; and the global “+ New round” button is hidden on the Money tab (not relevant there).
- v1.74.0 — Money: edit & delete expenses + split-selection improvements. Tap any expense you created (or any expense if you're a group admin) to edit every field or delete it (delete cascades its shares; balances recompute; recorded settlements are untouched — confirmed via a warning). The split checklist now starts with EVERYONE UNSELECTED and has a Select all / Deselect all toggle. Edit reuses the same form (update + share replace); permissions match 0048 RLS (creator or admin).
- v1.73.1 — Money Phase 1b complete: aggregated owe-banner in the app shell — sums the current member's owed amount across ALL their groups (computed per-group so a credit in one group can't mask a debt in another) and shows a persistent banner until squared, linking to the Money tab. Refreshes after any ledger change. Money feature Phase 1 is now fully shipped.
- v1.73.0 — Money feature Phase 1b (the Money tab): new top-level Money tab (in More) — Balances (member nets, owed/owes, guest “incl.” line, Nudge-by-text), Add/Edit expense (description, amount, category, member payer, member+guest split checklist, even/custom with live validation, inline add-guest with sponsor), Settle up (auto-simplified transfers, Venmo/PayPal pre-filled pay hand-off + confirm-on-return, Mark paid). Profile now has optional Venmo/PayPal/phone. Online-only writes. Wired to the 0048 tables + tested lib/money.ts.
- v1.72.0 — Money feature Phase 1a (foundation): migration 0048 (group_guests, expenses, expense_shares, settlements + profile venmo/paypal/phone, all RLS-gated), and lib/money.ts — pure, unit-tested logic for even/custom splits, guest→sponsor resolution, balances (sum-to-zero), min-cash-flow simplify, cross-group owe aggregate, and Venmo/PayPal/sms link builders (28 new tests). No UI yet.
- v1.71.1 — Audit fixes: (1) Stableford trend now estimates points (or skips a round) instead of plotting a false 0 for gross-only rounds, matching the tile; (2) Group results de-duplicates columns on sub-18-hole games (9-hole shows 1–6 / 7–9 / 1–9, no repeated column); (3) avatars added to Group results player rows; (4) removed the dead dashboard perRound string helper; (5) DEPLOY_NOTES backfilled to match BACKLOG.
- v1.71.0 — Dashboard stat buttons now show a TREND on click instead of a per-round list: tapping any stat opens a bars-per-round chart with a 5-round rolling average (gold); the 10-round average (green) is introduced only once there are 10+ rounds. Reuses the existing stat buttons; percentages/putts/penalties/scoring all supported, direction noted (lower/higher is better). Replaces the old “by round” list; the always-on scoring-form and hole-outcomes panels are unchanged.
- v1.70.1 — Moved the tee reminder: removed it from the strokes/matchups box (it was crowding the row and pushing the avatars out of place) and put it under each player's profile in the group scorecard instead (small line beneath avatar/name/hcp). Shows the player's tee, or nothing if none set.
- v1.70.0 — Team/match “Group results” summary: for match, four-ball, and trifecta, a card shows each player’s score across the three sixes (1–6 / 7–12 / 13–18), both nines, and the full round, with the leader highlighted per segment and a bottom line for the value to beat. Net/Points toggle (low net or most Stableford points); each computed independently (a blow-up hole, floored at 0 in Stableford, can split them). Fills in live; individual net, not team. Shows on the play tab.
- v1.69.2 — Course library shows total yardage per tee: when a course is opened in the shared library, each tee row now shows its total yards (sum of per-hole yardages) alongside the rating and slope, so you can compare tees at a glance. Shows — when a tee's per-hole yardages aren't populated (use the admin yardage backfill tool to fill them). The player-facing tee pickers already showed yardage.
- v1.69.1 — Tee reminder in the match/singles strokes panel: each player now shows their tee next to their playing handicap (e.g. “White · ph 7”) in singles matchups and team strips, so everyone can see which tee each player is off. StrokesSummary only.
- v1.69.0 — Avatars everywhere a player is shown: added photo-or-initials to the skins leaderboards, singles match header, match result cards, team strips, and the public live leaderboard (via migration 0047, which adds avatar_url to get_live_scorecard from the existing game_players.avatar_url). Main leaderboard, group card, group members, admin roster/directory, and own profile already had them. Native <select> pickers and dense per-hole scorecard columns left text-only by design.
- v1.68.0 — Profile photos in the group members list and the admin players directory: each row now shows the player's uploaded photo, or a coloured initials circle if they haven't added one (reuses the existing Avatar component, so behaviour matches the scorecards). No new data — group member queries now also fetch avatar_url; the directory already had it. (Own profile + admin roster already showed avatars.)
- v1.67.1 — “How you compare” readability fix: each stat now sits on a light cream panel (dark-on-light) instead of faint gray text on the dark green card; bands are solid (your range) / clearly dashed (goal range) instead of near-invisible washes; the gold “you” marker gets a white halo; labels are larger with bold range numbers. Card frame, header, chips, legend stay dark green to match the dashboard. Styling only — no logic change.
- v1.67.0 — Dashboard “How you compare” card: compares your Fairways / GIR / Putts-per-round against the typical range for your handicap, plus a selectable lower-handicap GOAL band (Aspire to: −3 / −6 / scratch). Reads from a new lib/benchmarks.ts (handicap bands 0/5/10/15/20 with avg + lo–hi range, blended from public amateur datasets — Break X Golf ranges, Arccos/Shot Scope averages — sources + caveats documented in-file; bands interpolated for the player’s exact index). Your own values come from your recorded rounds. Each stat shows a one-line takeaway. Penalties omitted (no clean public data). Bootstrap table; to be replaced/augmented with BNN’s own aggregates later.
- v1.66.2 — Individual share card redesigned to a compact horizontal layout (Option B). ShareRoundModal + ShareScorecardModal now render via a new SoloScoreGrid (front-9/back-9 as columns, yardage folded small under each hole number, Par + Score rows, OUT/IN totals) instead of the tall vertical ScoreViewCard — much shorter in a chat. Score cells use the real ScoreMark notation (birdie ring / eagle double-ring / bogey square / double+ filled / triple+ translucent fill, PNG-safe nested borders). Keeps the gross/net/pts summary + GIR/FW/putts/pen stats line. Card widened to 430px to fit nine columns. ScoreViewCard untouched (still used on-screen).
- v1.66.1 — Offline Phase 3 hardening: drain-before-finish (finish/end now upload all offline holes and block if any remain unsynced, so recorded rounds are complete) + reset/wipe coherence (reset clears stale watermarks; delete wipes all local game state + active pointer). No migration.
- v1.66.0 — Copy/Share GROUP scorecard to chat (backlog #3). New ShareGameModal on a game (“Share group card to chat” button under the scorecard): header + leaderboard + a compact horizontal scorecard split into FRONT 9 / BACK 9 grids (players as rows, holes as columns, par row, OUT/IN totals, scores colour-coded red=under / dark=par / blue=over), plus a per-player stats line (gross/net/pts/GIR/FW/putts). Exports one PNG to the share sheet with a Copy-as-text fallback (reuses a shared useCardExport hook). Leaderboard ranks by points for Stableford, else by net. ALSO: the individual share cards (solo round + your game card) now show the GIR/FW/putts/pen stat line, which they were missing. Layout chosen: Option A (two nine-hole cards) for legibility in a chat thumbnail.
- v1.65.1 — Rounds-tab round detail: all four actions (Post to GHIN / Share / Edit round / Delete) now sit on ONE row below the Back+title line, flexed (flex 1 1 auto, smaller font, nowrap, ellipsis) so they share the width and stay on a single line on any phone. Supersedes the v1.63.1 layout that split Delete onto the Back row. Delete keeps its confirm. (Gross-only rounds hide Share → three buttons.)
- v1.65.0 — Offline mode, Phase 2 (durable sync, no longer dependent on the browser online event). Each game-player row now carries a synced “watermark” (the arrays last confirmed on the server); a row is PENDING when its local backup differs. A drainOutbox() pushes every pending row authoritatively (full last-write-wins per row — safe under the single-writer model, which v1.64.1 freezes offline) and updates the watermark on success. It runs on reconnect (drain-first, THEN reload to pull others’ scores), on app foreground/focus, on a 20s poll, and via a new manual Sync now button — so a flaky online event can’t strand scores. The bottom status pill now persists a live count: “N holes not synced yet” with a Sync now button when online, or “N holes saved on this phone · will sync when you reconnect” when offline; pushScores and load() both keep the watermark current so normal online play shows 0 pending. Master reset clears watermarks too. With Phase 1 (cold-open) + the v1.64.2 fast-boot + this, the tee-off-to-clubhouse no-signal round is fully covered. On-device airplane-mode test still recommended.
- v1.64.2 — Offline cold-launch latency fix: the v1.64.0 fallbacks only ran AFTER a failed network call, so a killed/locked reopen offline sat on “Loading groups…” for several seconds before showing the scorecard. All boot loaders now check navigator.onLine FIRST and go straight to the cache/snapshot without ever awaiting a request that can’t complete — Home loadProfile/loadGroups/loadRounds, the game-room load() (snapshot boot factored into a helper), the resume group check, and the course-tees lookup. Online path unchanged. Confirmed working: individual scoring offline + banner clears on reconnect.
- v1.64.1 — Offline group-scoring safety: while offline, all ownership/finalize operations are now FROZEN — marker take-over, hand-off, “everyone scores their own”, the tee-group claim/release, finish-group, and end-game. Each is guarded at the handler (a hard backstop that blocks the action even if a control is tapped) AND the controls are replaced with an inline “Offline — you can’t change who’s scoring until you reconnect” notice. Rationale: those ops do an optimistic local state flip before a server RPC, so offline they’d desync who the scorer is across devices and break the single-writer-per-row invariant (two phones writing the same rows → last-write-wins clobbering on reconnect). Score ENTRY by the current holder is unaffected and continues to save locally. Pairs with v1.64.0 Phase 1.
- v1.64.0 — Offline mode, Phase 1 (cold-open + keep scoring with no signal). The assumption: you have signal at the first tee, none until the clubhouse. While online, the app now snapshots the full active-game payload (game row, all player rows, course tee yardages) to localStorage, and caches the boot context (profile, groups, active group) + last session identity. On a cold launch with no signal it boots from those: the entry gate falls back to the cached identity instead of the login screen (offline only), Home hydrates the active group from cache, the game-room resume no longer clears its pointer offline (resumes via the snapshot's group), and the game room loads from the snapshot merged with this device's per-hole backups. A global gold banner shows "Offline — scores are saved on this phone and will sync when you reconnect." Solo rounds already cold-resumed via the draft. Master reset now also clears the snapshot. All changes are additive/offline-gated; the online boot path is unchanged. NOT yet done (Phase 2): durable outbox + polling drain + "Sync now" + pending count (today still relies on the online-event reload to push offline holes). On-device airplane-mode test required — esp. expired-token cold launch on iOS.
- v1.63.1 — Rounds tab round-detail header: moved the red Delete button to the far right of the Back row (Back left, title between, Delete pinned right), with Post to GHIN / Share / Edit round on their own row beneath; Delete previously wrapped to its own line. Delete keeps its confirm ("Delete this round? This can't be undone.").
- v1.62.0 — Design-review #1: extracted shapeOf, dotStrokes, chBasis, pkey out of the 5k-line tournaments.tsx into a pure, importable lib/game-shape.ts (structural input types; imports golf.ts). tournaments.tsx now imports them. Added lib/game-shape.test.ts (full format matrix + adversarial stray-data + malformed + dotBasis<->scoring alignment, 83 assertions) and an `npm test` script that compiles + runs it and exits non-zero on failure. Pure code move — tsc proves equivalence; no behavior change. Also documented (in chat) the four-ball vs trifecta/skins team-setup UI inconsistency as organic growth to unify next via a write-side structureFor(mode).
- v1.61.5 — shapeOf refactor stage 4 of 4 (COMPLETE). The skins-style selector, match-players toggle, and skins tie-mode (split/halved) selector now read shapeOf.skinsStyle/usesTeams instead of re-deriving from teams/foursomes presence; the four-ball and trifecta view team-label checks route through shapeOf.usesTeams too. Final scan confirms every behavioral mode decision flows through shapeOf; remaining raw-array reads are safe data access, player-removal maintenance, or canSwitchTo target-readiness checks — not mode inference. Single source of truth achieved across all six formats + three skins styles.
- v1.61.4 — Fix the strokes-panel "Show all N groups" count in match play. It counted matchups (pairings) but the filter works by TEE GROUP, so a 2-tee-group / 4-matchup game read "4 groups". When tee groups are in use the label now counts tee groups; otherwise it counts units as before. Pre-existing labeling bug, fixed alongside the adjacent totalUnits code.
- v1.61.3 — Fix four-ball setup regression from stage 3. shapeOf.usesTeams was unconditionally true for four-ball/trifecta, forcing a global Teams step even for plain four-ball (which has no global teams — sides are pair A/B inside each foursome). usesTeams is now gated on two named teams actually existing (teams.length===2), matching the pre-refactor behavior: plain four-ball shows Players + Matchups(foursomes) only; team-mode four-ball, team match, team skins, and trifecta still get the Teams step. The signed-off contract truth table listed four-ball usesTeams as unconditional yes — that was the error.
- v1.61.2 — shapeOf refactor stage 3 of 4. Setup-missing banner, setup stepper, step hints, hasStructure, totalUnits/myUnits, and the summary unit-selection helper all now read shapeOf instead of raw teams/foursomes/pairings presence. The two drifting duplicate usesTeams/usesMatchups/usesFoursomes blocks are collapsed into one shapeOf read each. Pure refactor; also hardens these against stray structure (e.g. summary panel hidden + per-player units for individual skins regardless of leftover pairings).
- v1.61.1 — shapeOf refactor stage 2 of 4. SkinsView's isTeamSkins / isTeamBestBallSkins now derive from shapeOf.skinsStyle (drives all three view branches and the team labels inside the view); the group/entry card team-label colour is gated on shapeOf.usesTeams so stray teams can't colour an individual game. Pure refactor, no behavior change.
- v1.61.0 — Canonical game-shape refactor, stage 1 of 4. Added shapeOf(game) as the single source of truth for mode (type, skinsStyle, usesTeams/Matchups/Foursomes, dotBasis, view); dotBasis is defined to equal the scoring basis. Routed dotStrokes through shapeOf.dotBasis, which FIXES 1:1 team skins dots (now relative-to-opponent, matching computeHeadToHeadSkins, instead of absolute). Stages 2-4 (SkinsView branches, setup stepper/banner, summary helpers + selectors) to follow, replacing the remaining ad-hoc inferences.
- v1.60.3 — Individual skins no longer shows the 1:1 matchup view. That view was gated on game.pairings.length > 0 alone, so leftover/stashed pairings made individual skins render matchup cards; it now also requires team skins (isTeamSkins), so individual always uses the per-player view regardless of lingering pairing data.
- v1.60.2 — Preserve-and-hide for mid-round structure switches (migration 0046 adds games.structure_stash). Skins Individual/1:1/2v2 and match Individual/Team now stash the team structure instead of clearing it, so switching back restores matchups intact. Chose a stash/restore model over reworking the team-vs-individual determinant everywhere (lower risk; no scoring/share-page changes). Plain game_type switches already preserved structure.
- v1.60.1 — Fixes after mid-round switch to individual skins: (1)+(2) individual skins no longer asks for or honors matchups — usesMatchups now requires team skins (teams assigned), so individual skins shows only Players + Groups; (3) switching to individual with >4 players now flips split/halved to carry over (with a notice), and the Halved tie option is disabled for individual skins in a >4 field, matching the create-time guard.
- v1.60.0 — Mid-round structure switching in the Game setup tab: skins can move between Individual / 1:1 Teams / 2v2 Best-ball, and match between Individual / Team (4v4), live and score-preserving (Individual skins confirms before clearing the team setup). Closes the gap where a started team-skins game couldn't be converted to singles. Next: converge the New-game and setup pickers onto one shared component.
- v1.59.2 — Renumbered the group-finish migration to 0045 (0043/0044 already existed in Supabase) and aligned post_group_rounds with the 0044 post_game_rounds fix: match-date stamping + race-safe ON CONFLICT (game_id,user_id) upsert (important since concurrent group finishes are likely). Also restored recordMyGameRound to stamp the match date (game.played_at), which an earlier working copy had reverted to created_at.
- v1.59.1 — Round detail now opens with a “Round summary” block: differential + gross/vs-par, and an Out / In / Total table for Gross, Net (full course handicap by stroke index), and Stableford points. Differential shows “—” without rating/slope; a 9-hole round shows “—” for the unplayed nine.
- v1.59.0 — (1) Group finish now posts rounds for EVERY player in the tee group via new SECURITY DEFINER RPC post_group_rounds (0043), fixing partners' rounds not landing in their history after group scoring; recordMyGameRound still runs as a guaranteed fallback for the keeper. (2) Skins games can switch carry over / halved mid-round from the in-game Settings panel (new updateSkinsMode + onSetSkinsMode); team best-ball skins can also switch best ball / aggregate there.
- v1.58.7 — skins totals show halves as “3½” instead of “3.5”. Hoisted/updated fmtSkins so it covers every skins total (team best-ball team boxes + per-foursome, 1:1 team totals + per-match, individual player totals, and “skins still in play”).
- v1.58.6 — stroke dots for team best-ball skins: dotStrokes now allocates relative to the foursome's lowest playing handicap (low plays scratch) for team best-ball skins, matching its fourballNets scoring. Previously skins fell through to the absolute basis, so the scratch player still showed dots. Audit confirmed all other formats already agree: singles/team match = relative to opponent; four-ball/trifecta = relative to foursome low; stableford/stroke/plain skins/1:1 team skins = full playing handicap.
- v1.58.5 — team skins options: fixed a literal-escape bug in the create panel (showed “Two teams \\u00b7 best-ball skins”). Renamed the Match · Team button to just “Skins”, and the panel now offers Team score (Best ball / Aggregate) and When a hole ties (Carry over / Halved). Extended computeTeamBestBallSkins to honour aggregate scoring (sum of the side's nets) and halved ties (split ½ a skin each, no carry); the view reads team_score_mode + skins_mode and labels accordingly.
- v1.58.4 — best-ball skins moved to Match · Team (beside Four-ball and Trifecta), since it's a 2-v-2 better-ball format; individual and 1:1 team skins stay under Stroke · Skins. Purely a create-form relocation — the game is still stored as skins+foursomes, scoring unchanged. Also fixed the team best-ball skins scorecard to name the winning side by its players (e.g. “Amit & Dave wins”) instead of “Pair 1 wins”.
- v1.58.3 — consistent stroke dots in team match play: the orange strokes-received dots on the live cards now use the same handicap basis as the scoring. Added a dotStrokes() helper — match = relative to opponent, four-ball/trifecta = relative to the lowest playing handicap in the foursome (low plays scratch), stableford/stroke/1:1 skins = full playing handicap. Routed the group scorecard (recvFor) and the in-game entry/match card through it. Previously four-ball/trifecta cards showed full course-handicap strokes while the results were computed relative; now they agree. Posting/sharing an individual round still uses the full playing handicap (intentional, a different number from live match relativity).
- v1.58.2 — score box only when empty: a played hole now shows just the score mark (no surrounding box); empty holes keep the green “+” box as the cue. Restored whole-row tap on the entry grid and whole-card tap on the match card to open the hole editor.
- v1.58.1 — score is now a tappable box: on the entry grid and the match card the Score column renders as a bordered box (green “+” box when empty, the score mark inside when played) so it clearly invites a tap to open the hole editor. Removed the whole-row / whole-card tap target in favour of the box.
- v1.58.0 — unified hole editor across all scorecards: extracted the group scorecard's hole-editor popup into a shared HoleScoreModal and wired it into the in-game score-entry card, the per-player match card, and the solo round editor. Tapping any hole opens one popup to enter score, fairway, putts and sand/penalty; defaults to par on open; Save & next advances to the next hole on a personal card (next player on the group card). Inline NumPicker/FW/putt/sand controls on the entry cards retired in favour of a tappable read-only-style display.
- v1.57.1 — scorecard spacing redesign: replaced the lopsided fixed-pixel columns on the read-only card and the in-game score-entry grid (24px Par vs a giant 1fr Score) with evenly-balanced fractional columns under aligned headers, so the two-row cards read professionally. All fields preserved (Par/Hcp/Score/FW/Putt/Sand-Pen/Pts, plus Opp/Match on the entry grid for fourball/match). Match card and group card already had even columns + full fields, left intact.
- v1.57.0 — share a solo round from the round summary: added a Share button on RoundDetail (hole-by-hole rounds) that opens the same scorecard share card used for games (PNG to share sheet + copy-as-text). Refactored share-card into a shared inner renderer with ShareScorecardModal (games) and new ShareRoundModal (solo rounds).
- v1.56.2 — scorecard yardage audit + fix: solo rounds were not persisting per-hole yardage (the holes-table inserts in round-editor omitted the yardage column), so a saved/reopened round showed none even though the live round did. All three inserts now write yardage; load already reads it. Verified every surface shows yardage by the correct tee: read-only card (Option B), entry grid (Option B), match-play card, group card (refTee), share card, and the in-game read-only build.
- v1.56.1 — fix: individual (solo) round entry card showed no yardages. The round-editor entry map wasn't passing yards, and the course-template fallback build didn't read the selected tee's yardages. Now the solo entry card resolves yardage from the round's tee (round.tee_name -> favorite_courses tees[].yardages), matching the read-only card.
- v1.56.0 — yardage on in-game cards: score entry grid redesigned to two rows per hole (Option B) with Hole no. + this player's tee yardage + S.I. on the top line; entry card resolves yardage from the player's chosen tee (courseTees). Group card now resolves its per-hole yardage from the game's tee data (shows even for older games created before backfill); falls back to stored yardage if a group mixes tees. Round-save from a game also records the player's tee yardage. Completes "yardage on ALL scorecards by tee."
- v1.55.0 — yardage on scorecards + tee picker: read-only scorecard (Rounds tab, round detail, share image) redesigned to TWO ROWS per hole (Option B) — top line shows Hole no. + per-tee yardage + S.I., scoring row beneath (frees columns, less crowding on phones). Yardage resolves from each player's chosen tee (favorite_courses tees[].yardages); solo rounds use the round's tee, share card resolves the player's tee. Tee pickers in New Round and Create Game now show total yardage alongside CR/SL. (Still to do: entry grid + group card in-game surfaces.)
- v1.54.1 — Yardage Backfill tool: added a per-course editor for cases the bulk pass can't handle — (a) re-look-up on golfcourseapi by search + map tees (fixes stale/wrong external_id mapping errors, e.g. Fiddler's Elbow River), (b) manual per-tee/per-hole entry for custom courses. Course picker shows yardage status per course. All paths write ONLY tees[].yardages (external_id and everything else untouched). Bulk error/skip notes now point to the editor.
- v1.54.0 — admin Yardage Backfill tool (Courses screen, admin-only): pulls per-tee/per-hole yardages from golfcourseapi via the existing /api/courses?id= endpoint and fills favorite_courses.data.tees[].yardages. Two-step Preview —> Apply; writes ONLY missing yardages, never overwrites par/SI/ratings/names/corrections; matches tees by name, flags+skips unmatched tees and hole-count mismatches; skips custom courses. No migration, no new env var (reuses GOLF_API_KEY). Prereq for showing per-hole yardage on the scorecard by tee (display TBD).
- v1.53.1 — review fix-pack: stroke leaderboard columns Thru/Gross/Par(+/-)/Net (dropped redundant Tot, fixed eyebrow that read NET STABLEFORD); Score history moved to Setup tab; Share-my-scorecard button moved to bottom of screen; six-hole segments made stroke-aware (net score, lowest-net-total wins) + labels; round date now uses LOCAL calendar date (was UTC — showed tomorrow after ~8pm ET); ScoreMark double-ring rebuilt with real borders so it survives PNG export (html-to-image drops box-shadow).
- v1.53.0 — copy/share scorecard: a player can share THEIR OWN card from a game as the vertical Rounds-style ScoreViewCard, exported to PNG via html-to-image for the share sheet (download + Copy-as-text fallbacks). New dependency: html-to-image.
- v1.52.0 — scoring audit trail: migration 0042 logs every per-hole change (score/putts/penalties) with old—>new, who, and when, via an AFTER UPDATE trigger on game_players (captures all write paths). Organizer/admin can open a collapsible "Score history" panel in the game (admin_score_audit RPC).
- v1.51.0 — pre-conclusion completeness popup: ending a game / finishing a group now opens a modal listing per-player gaps (unentered scores; and missing putts/fairways for players who track stats, par-3s excluded). Warn-and-confirm, not a hard block; replaces the plain browser confirms on endGame + finishMyGroup.
- v1.50.2 — error-handling pass: admin/game mutations (setFormat, setTeamScoreMode, endGame, enter/exitSupportGroup) now surface errors and don't optimistically proceed; RoundEditor backgroundSave detects returned .error and shows a calm "saved on device, retrying" indicator instead of swallowing failures.

- Match-play layout DECISION (Jun 2026): keep per-hole CARD layout, not the grid (tap-target/readability on phone). Grid mockups were exploratory.
- [x] Super-admin Power Users analytics (composite ranking, sortable per-metric, friction/churn flags) — v1.136.0 / migration 0088.
- [x] Analytics name-level drill-down + new stats (STAGE 1 shipped v1.137.0: shared drawer + admin_stat_users engine + drill on all existing stats + install capture). STAGE 2 shipped v1.138.0: new summary tiles (platform, notifications on/off, failing subs, per-type mutes, sharing, guests) all drillable. STAGE 3 shipped v1.139.0: Daily report (date chips + calendar; active users + rounds breakdown, drillable). Analytics drill-down feature COMPLETE.
- [x] Friction review (v1.140.0): daily integrity sweep agent (0092) + admin push on new flags + review/resolve UI with keeper picker & soft-delete. Retired old 'friction' wording (Power Users -> 'restarts'; abandoned drill tag -> 'unfinished').
- [ ] Follow-up: once historical multi_draft/dup residue is cleared via the tool, add a DB-level partial unique index to make >1 in-progress draft per user structurally impossible.
- [x] Badge curation: selective profile/peer card + times-earned counts + bogey-free consistency funnel (v1.148.0)

## Admin roles
- [x] Multiple System Admins (owner model) — SHIPPED v1.152.0 (migration 0102). is_owner marker +
  is_owner() + admin_set_system_admin(owner-gated, owner can't be demoted, self-change blocked, audited)
  + owner-only Make/Remove admin controls in the Users tab. Original note: Today `profiles.is_admin` is the single system-admin flag.
  Allow more than one System Admin, but keep an OWNER (Amit) above them: only the owner can revoke
  system-admin access or demote another admin. Design: add an `is_owner` (or `admin_role` = owner|system)
  flag distinct from is_admin. DECIDED: ONLY the owner can ADD or REMOVE system admins — both promote and
  revoke/demote are owner-only. System admins keep full system powers but cannot change the admin roster.
  Guard so the owner cannot be demoted and there is always exactly one owner. Surface in the Users tab with
  add/remove controls visible ONLY to the owner; audit-log every change. RPCs that gate on is_admin() stay unchanged.

- **GHIN reconcile (manual import).** Let a golfer paste/upload their GHIN score history (date/course/score)
  and diff it against BNN's rounds to flag missing/unrecorded ones, feeding the Profile handicap summary's
  sync check. NOT via GHIN username/password — no official self-serve API (partnership-gated), and the
  unofficial credential-scraping route is against GHIN ToS + a security liability. Official USGA/state-assoc
  API access is the only clean auto-sync path, viable only if BNN formalizes.

## Team formats — Scramble & Shamble (+ team leaderboard) — REQUESTED Jul 2026
Amit wants two team formats built around a leaderboard that holds up at 20–30 teams (outing scale).
BNN today has stableford / stroke / singles match / four-ball / skins / trifecta — all individual or
small-team; there is no true team-vs-many-teams leaderboard yet. That leaderboard is the centerpiece.

- **[ ] Variant A — True Scramble** (one team ball, one gross per hole for the whole team).
  Everyone plays every shot from the best-selected ball; the team records ONE score per hole.
  Entry: NEW team-level score entry — one card scores the team per hole (not per player). No per-player
  putts/FW needed (optionally track which drive was used for a "drives used" rule; see modified scramble).
  Handicap (USGA Appendix C, applied to ranked Course Handicaps, then summed → one team handicap):
  4-player 25/20/15/10% · 3-player 30/20/10% · 2-player 35/15% (low→high). Organizer-adjustable.
  Leaderboard: net = team gross − team course handicap; stroke-play across teams.

- **[ ] Variant B — Shamble** (best tee shot, then play your own ball in, team takes the best score).
  Team picks the best drive; each player finishes the hole with their OWN ball; team hole score = best
  net of the members (design toggle: best-1, or "best 2 of 4" for a more stable number in big fields).
  Entry: REUSES per-player score entry (same as four-ball) + a team best-N rollup — no new entry card.
  Handicap: each player keeps their own strokes at a reduced allowance (USGA: 2-person ~40% combined,
  4-person ~25–30% combined; a per-player % is the simplest implementation). Organizer-adjustable.

- **[ ] Team leaderboard engine (the key deliverable, shared by every team format).**
  Sortable, live, built for 20–30 teams: Rank · Team · Thru · Gross · To-par · Net (default sort net),
  updating as each group posts holes. Frozen header + scroll (reuse HScroll). Tie-break: count-back
  (last 9 / 6 / 3 / 1 net), matching-card style. Must page/scroll cleanly at 30 rows on a phone.
  Design note: Scramble is the only format needing a NEW one-score-per-team entry card; Shamble,
  best-ball-stroke, 2-of-4, and team-Stableford all reuse per-player entry + a "team best-N" rollup, so
  building the rollup + leaderboard once unlocks all of them. Allowance % must be an organizer field with
  the USGA default pre-filled per format/size.
  Sources: USGA Rules of Handicapping Appendix C (handicap allowances); format definitions per USGA/SCGA.

- **[ ] Optional scramble add-on — "drives used" rule** (a.k.a. Texas/modified scramble): require each
  player's tee shot to be used a minimum number of times (e.g. ≥3 or ≥4 over 18). Track which member's
  drive was selected each hole; show a per-player "drives used" tally so the team can manage it. A toggle
  on Variant A, not a separate format.

### Candidate future team formats (recommendation — not yet approved)
- **[ ] Best-Ball Stroke / Four-Ball Stroke Play** — each plays own ball, team = best 1 net/hole summed
  (85% WHS). Stroke counterpart to the existing four-ball MATCH; THE staple big-field team format.
- **[ ] Aggregate "2 best balls of 4"** — sum of best 2 net/hole. Classic charity/corporate outing format.
- **[ ] Team Stableford (best-N points/hole)** — most forgiving for large mixed-ability fields; extends
  existing Stableford scoring; keeps everyone playing in.
- **[~] Alternate Shot / Foursomes** — match-play implementation built; v178.12 hardens the dedicated one-ball scoring path, conflict handling, and simulations; v178.13 records the expanded assertion baseline so CI can accept those tests. Pending full staging runtime acceptance before marking complete. Stroke-play variant is not built.
- **[ ] Greensomes / Chapman (Pinehurst)** — both drive, then select/alternate; step up from foursomes.
- **[ ] Team Nassau** — front / back / overall as three team matches.

## Side contests — closest-to-pin / longest drive / straightest (large events 80+) — REQUESTED Jul 2026
Track on-course side contests during big events (shotgun outings, 80+ players): closest-to-pin on par-3s,
longest drive on chosen hole(s), straightest drive / closest-to-line on chosen hole(s), plus room for more.
Sits alongside the team-formats work and shares the "big event, one live leaderboard" backbone. Most players
won't log, but a sparse log still yields a correct leader — that's the whole point of the design below.

### Core design — ONE generic "measured contest" primitive (build once, all three fall out)
**STATUS (Jul 2026): data layer + engine SHIPPED — migration 0122 (game_contests + append-only game_contest_entries + RLS + RPCs) and lib/contests.ts (reduction/format, 26 unit tests). UI next: Contests view (create/edit/void + leaderboard + self/scorer entry), then the contextual hole chip.**
CTP, longest drive, and straightest are the SAME thing: one measured number per player at a hole, reduced to
a winner by min or max. Don't build three features — build one primitive + config.
- **contest** (belongs to the EVENT, not the scoring format): kind (ctp | long_drive | straightest | custom),
  holes[] it applies to (CTP defaults to all par-3s; others pick hole(s)), unit (ft-in | yards | ft-from-center),
  direction better = low (CTP, straightest) | high (long drive), label. Independent of format — can ride with a
  scramble/Stableford/nothing, or run a contests-only event.
- **contest_entry (APPEND-ONLY log)**: contest_id, hole, player_id OR guest ref, value, recorded_by, created_at,
  optional photo_url, voided bool. NEVER store "current leader" as a mutable field.
- **Leaderboard is computed, never stored**: for each (contest, hole) take the best non-voided value by the
  contest's direction. CTP-all = one winner per par-3; long/straight = one winner on the chosen hole.

### Why append-only (this is the key call for on-the-fly at 80+)
The hard problem is concurrency: groups reach the same par-3 minutes apart, signal is spotty, no single
organizer can enter everything. An append-only log reduced by min/max is CONFLICT-FREE — order of arrival /
offline sync doesn't matter, the winner is deterministic (reduction is commutative). Entries queue offline in
the PWA and sync later with zero merge conflicts. A single mutable "leader" field would let two offline phones
clobber each other. So: everyone records their own attempt, app keeps the best, nothing conflicts.

### [ ] 1. Setup — where contests are created
In the game/event setup flow (same screen as format + 6-digit code), a new "Side contests" section: toggles
for Closest-to-pin (default all par-3s, narrow to specific holes), Longest drive (pick hole[s]), Straightest
(pick hole[s]). Attaches to the EVENT. MUST be editable after the event starts too (someone adds long-drive on
7 from the 3rd tee) — so "Side contests" also appears as an organizer-editable card inside the running event.

### [ ] 2. Recording — where + how a player knows to enter
Trigger is contextual (contest is pinned to its hole):
- **Hole chip (primary):** opening a hole that has a contest (group card OR own scorecard) shows a chip in that
  hole's entry sheet — "CTP — best 6'3\" (Priya) · Log yours >". Showing the current target answers "when do I
  know" and cuts noise, but anyone may still log an attempt.
- **Contests view (catch-all):** a view inside the event listing every contest with current leader + Enter, for
  logging after the fact or off-hole.
- **Par-3 nudge (optional):** when a par-3 is scored, a gentle chip "this hole has a CTP — log it" (warn, never
  block; same approach as the completeness popup).
Leaderboard display is TINY even at 80 players — it only shows winners (one row per par-3 for CTP-all; a single
winner for long/straight), tap to expand the full attempt list. Scale lives in the entry log, not the display.

### [ ] 3. Who can enter (two paths, both supported by the append-only log)
Contest entry is a LIGHTER, separate permission from score-keeping.
- **Group scorer** can log a contest result for anyone in their group from the hole chip (they're already there
  entering strokes).
- **Individual self-entry:** any participant who JOINED the event by code can log their OWN contest attempt from
  their scorecard hole or the Contests view — even if they keep no scores and never touch anyone's strokes.
  Self-entry is scoped to side contests ONLY (not actual scoring).
- Both logging the same attempt, or arriving out of order offline, is fine — reduction stays deterministic.
- **Guests** (entered by a scorer, no app of their own) can't self-enter; the scorer logs on their behalf and
  the entry records both the guest and recorded_by (consistent with how guests work for money).
- Organizer gets void/override on any entry (the digital replacement for the CTP stake); optional marker photo
  per entry for disputes — DEFER photos to v2 (the append-only log already gives an audit trail).

### Decisions locked (Jul 2026)
- Measurement is MANUAL entry (pace/eyeball + type). NOT GPS auto-measure: consumer phone GPS is ~±10-15 ft,
  worse than pacing for an inches contest, and would need stored pin + centerline geometry. GPS = far-later
  stretch, if ever.
- CTP scope = per-par-3 winners (each par-3 its own contest-hole); an "overall CTP champion" aggregation can
  come later.
- Entry open to all participants + organizer void (not organizer-only — doesn't scale to 80; not captain-only —
  avoids a new role).

### Build sequencing
Share the big-event backbone with the team-formats/leaderboard work. Build order: the contest primitive +
append-only entry log + min/max reduction first (data + engine), then the setup section, then the two entry
surfaces (hole chip + Contests view), then the par-3 nudge. Photos + overall-CTP aggregation are v2.

## Wishlist — tee-specific par & stroke index (women's / mixed tees)
From the external code review (finding 4). Course import (app/api/courses/route.ts normalizeCourse) stores
yardages per-tee but collapses PAR and STROKE INDEX into one course-wide array. Par is ~always identical
across tees; the real gap is stroke index, which can differ between men's and women's tees — so per-hole
stroke ALLOCATION (net-per-hole, Stableford distribution, match/skins outcomes) can be wrong for a player on
a tee whose SI differs from the captured one. Total strokes received is unaffected (that's rating/slope,
already per-tee). Deferred (Jul 2026) — only bites mixed men's/women's-tee play, which this group doesn't
currently do. Fix when needed: move par+SI into each tee (import + tee editor + scoring reads), key scoring
off the player's selected tee, not the course-level array. Add the "men's vs women's tee correctness" test.

## Refactor — break up the mega-components (modularity, in progress)
From the review (finding 5 + modularity section). Staged, behavior-preserving, verified at each step:
- STAGE 0 (DONE, v176.5): extract shared Game/Player types to lib/game-types.ts so components can leave
  tournaments.tsx without re-declaring types.
- STAGE 1: move self-contained leaf components out of tournaments.tsx into components/game/*.tsx (SkinsView,
  MatchView, FourballView + Sweep* banners, StrokesSummary, SegmentBoard, GroupSegmentSummary, LegConfigEditor,
  ScoreHistory, ShareControl, GameDatePicker, MyStatsLine). Mechanical; tsc/build verify each move.
- STAGE 2: extract pure scoring/leg/betting logic from GameRoom/CreateGame into lib modules with unit tests.
- STAGE 3: repository layer for the ~94 inline supabase calls → one place for error handling (also closes the
  silent-error finding for critical writes).
- STAGE 4 (last, careful): decompose GameRoom (~2,470 lines) and CreateGame (~1,057) into sub-views + hooks,
  with the stage-2/3 tests as the safety net.
Same approach applies to manage.tsx (3,812) split by admin capability.

## Security review follow-ups (Aug 2026 — batch 2/3)
- ~~Next.js upgrade~~ DONE in 177.0: went 14 → **16** (Active LTS) + **React 19** + recharts 2.15.4, in one pass. Async cookies()/params migrated; back on a supported track. (QA: TEST_PLAN_177.0_NEXT16.md.)
~~Content-Security-Policy (baseline headers shipped in 176.30; CSP needs its own tested pass given inline styles).~~ (see below)
~~Per-user daily quota on /api/courses (auth + validation + cache exist; quota like the AI endpoint's would complete it).~~ (see below)
~~AI endpoint: strict request schema + structured output validation (output-integrity, low urgency).~~ (see below)
- Consolidate migrations/ + supabase/migrations/ into one canonical dir + CI ledger check.
- [~] React hook dependency hygiene: 177.35 removes the 23 stale ESLint suppression comments that were incompatible with the zero-warning lint gate and permanently forbids new `react-hooks/exhaustive-deps` suppressions. The broader dependency-array audit remains intentionally deferred to Stage 3/4 because enabling `exhaustive-deps` can change effect timing/behavior; `any` API-boundary audit remains paired with that work.
- [ ] Advisory unused-symbol debt cleanup: 177.36 intentionally leaves the reported unused-symbol deltas visible/non-blocking. Clean them up only in behavior-aware refactor work; do not expand DR/security corrective releases to absorb unrelated hygiene debt.

## Security batch 3 — DONE in 177.6 (follow-up review #4/#5/#6/#8/#10)
- DONE: system-maintenance SECURITY DEFINER functions locked down (0127) — expire_support_sessions admin-gated + input-validated; cron reapers revoked from app roles; deny-by-default revokes.
- DONE: /api/courses per-user quota (0128) — generic bump_rate_limit RPC, 120/hr/user.
- DONE: AI endpoint input sanitizer (lib/ai-sanitize.ts, tested) — stats flattened/truncated so free-text can't act as prompt instructions.
- DONE: SCHEMA.md relabeled documentation-only (migration ledger is authoritative).
Still open (lower priority, honestly assessed):
- CSP (own tested pass; inline styles). AI output structured-schema (#9, UX/correctness — endpoint checks non-empty + requests labels; deferred as low-value/high-false-reject-risk). Migration deployment automation (#7, operational). Standardize revoke-from-public on ALL older privileged fns (broad hygiene sweep). Stage 3/4 component decomposition + exhaustive-deps/`any` audit.

## Game setup — per-player tee selection regression — FIXED in 177.17
- Organizer → Manage Game → Players always exposes a tee selector in individual and team formats.
- Tee selection is independent of yardage availability; rating/slope drive course handicap.
- Handicap overrides no longer borrow another player's rating/slope.
- Course lookup has a global-library fallback plus saved player-tee fallback when group linkage is stale.

## Refactor integrity follow-ups
- [x] Restore CoursesLibrary -> CourseEditor reachability (Add New Course, edit existing, resume interrupted edit).
- [x] Add permanent extraction reachability + orphan-state + import-debt CI guards.
- [ ] Incrementally reduce inherited unused-import debt in extracted modules; ratchet may decrease but never increase.
- [ ] Add deeper component-level characterization harness for side-effect-heavy OrganizerPanel, BettingPanel, GroupScorecard and GroupsBuilder when the test environment supports it.

## Environment clarity / course provenance
- [x] 177.21 candidate: staging-only persistent yellow safe-area-aware border + STAGING badge; pending full release gate/live validation.
- [x] 177.21 candidate: Add New Course identifies an existing canonical BNN course at provider selection time, shows stored BNN data as primary, and exposes fresh provider data separately for explicit review; pending Production validation.


## Game Control Center polish — completed in 177.46
- [x] Rename Danger Zone to **Destructive Actions** with explicit **These actions cannot be undone.** warning.
- [x] Correct Match overview structure summary so matched-player progress is not mislabeled as team assignments.

## Create Game convergence
- [x] **Stage 1 — canonical draft/state contract (177.47):** typed `GameSetupDraft`, backward-compatible legacy draft adapter, complete 35-state/3-ref inventory guard, and 2,004 differential/round-trip assertions. No UI or database behavior change.
- [x] **Stage 2 — pure structure mutations (177.48):** extracted format/skins/match structure patches, pairings, foursome mutations, and foursome-derived tee groups into `lib/game-structure.ts`; existing Manage Game Supabase writers remain in place and 40,000 randomized differential assertions preserve 177.47 behavior.
- [~] **Stage 3 — shared setup UI + tee inheritance:** 177.49 Stage 3A introduced the shared Game → Players → Format → Teams & Groups → Review workspace. 177.50 Stage 3B adds draft-time tee priority = individual override → flight tee → game default tee, persists those optional maps across Resume, and resolves them into explicit player snapshots at Create. Remaining before Stage 3 is complete: move existing teams/matchups/foursomes/tee-groups into pre-create draft state without discarding structure work.
- [ ] **Stage 4 — atomic core Create:** transactionally create game + players + structural setup after Review; keep notifications/activity/tee-time linkage as post-commit side effects where appropriate.
- [ ] Later draft-schema enhancement: persist committed flight handicap overrides across interrupted Create Game setup without breaking existing v1 local drafts.


### Create Game convergence — v177.58 audit-closeout staging checkpoint
- [x] Replace stale flat-format helper semantics with authoritative helpers matching the restored Production guided hierarchy; live Create Game selectors now delegate to the helpers and characterization tests cover key round trips.
- [x] Review uses the same post-create destination helper as runtime and tells the organizer the exact next step (Play / Manage Game → Teams / Matchups / Groups).
- [ ] Final cumulative Production release remains blocked on the full 177.46→final de novo audit closeout, dependency-backed CI/build, browser matrix, adjacent Manage Game testing, and Production release gate.
## v179.8 de novo security and mobile-fit review

- [x] Protect `profiles.is_owner` from self-promotion and enforce at most one owner.
- [x] Prevent arbitrary club-admin self-insertion and role escalation during email-invite acceptance.
- [x] Restore organizer ownership for game mutations; ordinary club membership remains read access.
- [x] Remove browser access to internal Money snapshots, anonymous maintenance sweeps, and DDL-like table privileges.
- [x] Keep Production service-role credentials out of pull-request-controlled workflow code.
- [x] Audit full-width padded containers, repair all confirmed instances, standardize Match progression on `HScroll`, and add a permanent fit guard.
- [ ] Privacy follow-up: replace broad co-member profile-row reads with a least-data member directory contract. This needs product/API design because current screens may rely on several profile fields.
- [ ] CSP follow-up: design and test a nonce/hash policy compatible with the app's existing inline-style architecture.
- [ ] Reliability follow-up: continue converting inherited silent Supabase reads/writes to checked repository helpers; this review found no direct authorization bypass from those calls.


## 212.77 candidate — agreed audit follow-up

212.77 is deployed per user confirmation on November 1, 2026: target-club settlement membership; ended-card clearing restriction; public manual-handicap source/notice; report identity/current readable profile names. Historical names and published reports are preserved. The user confirmed CI and staging tests, skipped manual name testing and deferred public-link testing. The original RELEASE_VERIFICATION_212.77.md records its earlier candidate evidence.


## 212.78 candidate — missing-handicap comparison

Manual course handicap is authoritative for differential comparisons via a game-specific equivalent index using the saved course par, tee rating and slope. Without an entered manual value, use a real recorded game-row index (including explicit0); missing is unavailable, never scratch. No profile writes, stored round changes or 9-hole comparison expansion. See RELEASE_VERIFICATION_212.78.md. Application deployment remains pending; this is a new fix beyond 212.77.


## Match presentation follow-up — 212.89 review (2026-11-02)
- Expanded hole-by-hole MATCH values currently use side A basis; make attribution explicit without changing score math.
- Personal running MATCH columns need a separate closeout audit so continued score entry after clinch cannot obscure the official match result.
- Assess consistent player-name emphasis on separate Ryder Cup/public/recap surfaces while preserving overall team totals and existing public presentation. No redesign of these surfaces is included in 212.89.


## Club hub follow-up — 212.90 (2026-11-06)
- Add member-since date only after confirming actual club-join semantics; membership creation can predate joining when invited.
- Add per-member last club round to the directory. The live aggregate 30-day participation summary is implemented in 212.90, separately from app-open activity.
- Add per-member activity sorting after the consolidated directory is validated. Activity now includes live engagement and top courses, plus a saved published report when available.

- Club report cadence: owner asked whether a monthly report exists (Nov 6). Existing schedule is July 1 / October 1; monthly generation is not implemented by 212.91. Confirm any desired cadence change before changing database jobs.

- Completed in 212.92: aggregate club period selector (30/90/YTD), repeat-player count, recorded holes, gross score categories and format mix; no personal rankings. Header invitation shortcut removed; real invite controls stay in Settings.
- Invitation result copy: after generating 24-hour/7-day links, GroupsPanel still says “Expires in 30 days and can only be used once.” Match that label to linkKind in a later focused change; actual generator already uses the selected expiry/use limit.

- Completed in 212.94: aggregate club Gross/Net comparison, separate eligible-hole denominators, missing-handicap/allocation exclusions and Eagles+ label.
- Separate statistics audit: older club-report/game-highlights code still uses non-null chBasis for some legacy comparisons; review its missing-handicap treatment separately. 212.94's new net aggregates use the null-aware statistical accessor without changing those other reports.
