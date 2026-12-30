## 212.168 — the club's year as a story (0256)
- `save_club_report` — a `<year>-YEAR` period notifies with the story text and `/?clubstory=<year>&club=<id>`; other periods unchanged.
- `due_club_report_emails` — skips `<year>-YEAR` reports: the year edition is in-app only.
- pg_cron `club-year-story`, `0 17 31 12 *` → `queue_club_reports('<year>-YEAR', '<year>', Jan 1, Dec 31)`.
- Snapshot shape: `ClubReport.year` (lib/club-report `ClubYearExtras`) present only for year periods. Test: ci/assert-club-reports.sql.

## 212.167 — the system's health in the app, and a push when a nightly job fails (0252–0255)
- `ops_runs` — one row per recorded workflow run (`job` backup|mirror, `ran_at`, `ok`, `detail`, `db_bytes`, 0253: `cron_failed`, `cron_failures`). RLS on, no policies, no browser grants: written only through `ops_record()` (postgres — the backup workflow's single production write), read only through `get_system_health()`.
- `ops.record(job, ran_at, ok, detail, db_bytes, cron_failed, cron_failures)` (0255; in the server-only `ops` schema — app roles have no usage; earlier `public.ops_record` signatures dropped) — inserts (a repeat of the same job+ran_at is ignored); when `ok` is false, or the row carries failed scheduled jobs, one `ops_alert` notification per ACTIVE system admin (pushed by /api/push). Revoked from anon/authenticated.
- `get_system_health()` — plain SQL definer (0253, 0254), admins only (`{}` otherwise), reads ONLY `ops_runs` and `now()` (0254: `pg_database_size` gone too; the size is the backup job's last measurement, `db_bytes_as_of` says when): last backup and last good backup, last mirror, the scheduled-job figures as of the last backup that carried them, size now and the backup row ≥ 30 days old. 0252's version read `cron.job_run_details` live and segfaulted the fresh-Supabase CI server on the first admin call; the backup job reads that log instead (it always did) and passes the figures in. Rendered by Admin → Operations → System health.
- Test: ci/assert-ops-health.sql. Contract: two privileged functions, one signature changed.

## 212.157 — a test club never produces a row in rounds (0251)
- `post_game_rounds_internal` and `post_group_rounds` recreated from 0161 with the 0106 test-club guard restored (lost in 0109/0110/0139/0161).
- New trigger `rounds_refuse_test_club` (before insert or update of group_id, game_id on `rounds`): refuses a row whose group, or whose game's group, is a test club. The table is the one rule.
- No columns changed. Repair of rows already posted: `docs/sql/repair_test_club_rounds_212157.sql` (soft delete).

## 212.152 — team scores' first entry; scramble / alternate-shot start holes (0250)

game_alt_shot_scores.first_scored_at timestamptz NULL — when the server first received a score for that team on that hole (BEFORE trigger stamp_side_score_first: server clock on first score, kept on correction, a client value ignored; NULL on rows from before 0250, whose updated_at stands in). recompute_side_start_holes(game) — per foursome, the start hole from the lower median of its teams' first-entry times (compute_start_hole, 0247); fewer than 3 timed holes → the start most clear groups share; written to the group's players' game_players.start_hole. Statement triggers track_side_start_holes_ins / _upd. Internal (revoked from every role).

## 212.151 — held groups guarded (0249)

games.organizer_scoring_groups is now guarded like organizer_scoring_holders: guard_scoring_holders keeps it unchanged unless set_config('bnn.scoring_holder', <game id>) — only organizer_take_group_scoring / organizer_release_group_scoring set it; an insert starts with '{}'. claim_group_marker locks the game row before reading it. team_rounds_in_year skips games in test clubs (groups.is_test).

## 212.150 — scoring take-over by organizer or admin (0248)

games.organizer_scoring_holders jsonb NOT NULL default '{}' — who holds each tee group's scoring after a take-over, `{"<tee_group>": "<user id>"}`. Written only by organizer_take_group_scoring / organizer_release_group_scoring (BEFORE trigger guard_scoring_holders keeps the stored value unless set_config('bnn.scoring_holder', <game id>)). Take-over: the organizer or is_admin(); hand-back: the organizer, the holder or an admin. While a group is held only the holder writes its rows: guard_score_owner reads the holder (fallback the creator), RLS policy scoring_holder_can_update (game_players, UPDATE, authenticated) admits the holder for that tee group only, claim_group_marker refuses a held group. Assertion: ci/assert-scoring-takeover.sql.

## 212.149 — start hole / play order (0247)

game_players.start_hole int NULL — the tee group's start hole, server-written only (BEFORE trigger keep_start_hole keeps the stored value unless set_config('bnn.start_hole','on') — only recompute_start_holes sets it). compute_start_hole(int[], double precision[]) IMMUTABLE (internal, revoked) = lib/start-hole.ts. recompute_start_holes(uuid, int), track_start_holes() and track_start_hole_group_move() SECURITY DEFINER, revoked from every role; triggers track_start_holes AFTER INSERT ON score_audit FOR EACH STATEMENT and track_start_hole_group_move AFTER UPDATE OF tee_group ON game_players. The group update uses FOR UPDATE SKIP LOCKED. get_live_scorecard / get_live_competition send start_hole per player.

## 212.148 — the hole-stats rule (0246); 212.108's penalty confirmation retired

holes.penalties int NULL (no default) and holes.sand boolean NULL (no default). null = not recorded. BEFORE INSERT/UPDATE trigger normalize_hole_stats (INVOKER, no grants): a hole with putts, a fairway, a penalty (>0) or a bunker gets penalties coalesce→0 and sand coalesce→false; any other hole gets both null. Mirrored client-side by lib/golf.ts holeStatsRecorded/holePenalties. Dropped: rounds.penalties_tracked, set_round_penalties_tracked(uuid,boolean,jsonb), invalidate_penalty_confirmation() and its holes trigger, guard_penalty_confirmation() and its rounds trigger. game_players.penalties/sand arrays unchanged (normalized when posted to holes). Penalty stats (per-hole rate per 18, par-3 rule, complete-card badge) live in lib/round-penalties.ts.

## 212.108 — explicit penalty confirmation (0236)

rounds.penalties_tracked boolean NOT NULL DEFAULT false. set_round_penalties_tracked(uuid,boolean,jsonb) is an authenticated security-invoker own-round write: complete scored 9/18 card, current displayed snapshot, existing RLS/active-account/primary-device rules. Private invalidate_penalty_confirmation trigger clears confirmation after actual hole score/penalty/membership changes. No new table, grant to anon, or scheduled job. Existing metadata-only/putt/fairway corrections preserve confirmation. See ANALYTICS_212.108.md.

## 212.107 — analytics quality (0235)

Private analytics_game_lifecycle retains aggregate provenance after empty-game deletion, with RLS admin SELECT and no member writes. activity_log and archive.activity_log add bounded details JSON. record_feature_use derives the caller and accepts four allowlisted observations; private eligible-account/qualifying-participation helpers back existing admin readers. Existing retention preserves details; no new job. Account-reference registry covers organizer_id. See ANALYTICS_212.107.md and migration 0235 for exact definitions and ACLs.

<!-- 212.104: 0234 daily 4 a.m. Eastern maintenance; server-only, Test clubs excluded; see release verification. -->
<!-- 212.103: consolidate round recovery into the existing yellow panel; no database/global-rule changes. -->
<!-- 212.102: shared validated Organizer tee options; no database/schema/global-rule changes. -->
<!-- 212.95: responsive chart axes and tested cross-axis label separation; display-only, no database migration. See RELEASE_VERIFICATION_212.95.md. -->
## 212.18 — course_field_averages (0215)

course_field_averages(p_group uuid, p_course text) → jsonb {enough, rounds, players, holes[{hole, par, avg_to_par, n}]} — averages only; ≥5 rounds by ≥3 members, ≥3 per hole; last 2 years; the club's active members only.

## 212.8 — security_contract_state (0214)

security_contract_state() — server only: rls_off, policies, table_grants, definer_execute, definer_no_search_path, writable_without_guard, storage_policies, buckets.

## 212.7 — Team rounds (0213)

team_rounds_in_year(p_year) (internal); send_season_wrapped / season_wrapped_preview / season_club_stats count personal + team rounds; team_round_email_log (server only, merge rule move); due_team_round_emails / record_team_round_email (server only).

## 212.3 — Cup scramble (0212)

competition_sessions.format + 'scramble'; competition_sessions.scramble_team_size 2–4; guard_competition_game_structure checks Cup scramble (match mode, team ≤ size), trigger fires on scramble_mode too; get_live_competition game block carries scramble_mode/handicap/allowance/team_size, foursomes carry a_hcp/b_hcp.

## 212.1 — Scramble on the line-up and live feeds (0211)

get_live_lineup adds scramble_mode, scramble_handicap, scramble_allowance, scramble_team_size; get_live_scorecard adds scramble_team_size.

## 211.9 — Scramble handicap methods (0210)

games.scramble_handicap: usga | agreed (gross legacy); games.scramble_allowance jsonb {"<size>": [pct…]} lowest first, absent = USGA; team size 1 = captains only (always agreed); get_live_scorecard game block carries scramble_allowance.

## 211.8 — Scramble team handicaps (0209)

games.scramble_team_size 1–4 (1 = one app player per team); games.foursomes[].a_hcp / b_hcp — entered team handicap (null = calculated); save_scramble_side_score accepts one-player teams only when scramble_team_size = 1; get_live_scorecard foursomes carry a_hcp / b_hcp.

## 211.6 — Player cards server-only (0208)

player_cards: player_cards_read_own (select own); member writes revoked; written by /api/member-stats (service role).

## 211.5 — Policy review fixes (0207)

game_players guests_added_by_players / guests_removed_by_players (plays_with_guest, not after end); member_badges read-only (member_badges_read_own); activity_log_insert_by_meaning; log_club_deleted trigger on groups (action club_deleted).

## 211.4 — Member privileges (0206)

Non-core tables: authenticated privileges only where a permissive rule for that command exists (SELECT also where any write rule exists); guard_active_account on every member-writable table except profiles, notifications, push_subscriptions, daily_active, feedback; default privileges revoke tables from authenticated; can_decide_signup not callable by members.

## 211.3 — anon boundary (0205)

anon: no privileges on public tables; EXECUTE only on get_live_scorecard / get_live_competition / get_live_lineup among SECURITY DEFINER functions; default privileges revoke anon.

## 211.1 — Live scramble (0204)

get_live_scorecard's game block adds scramble_mode and scramble_handicap.

## 211.0 — Scramble (0203)

games.scramble_team_size (2–4), scramble_mode (field | match), scramble_handicap (usga | gross), scramble_min_drives. game_alt_shot_scores.drive_key. save_scramble_score_fenced(game, version, foursome, side, hole, strokes, drive) — authenticated; save_scramble_side_score not callable directly.

## 210.12 — System admins read every club (0202)

groups_select_member / group_members_select_visible gain OR is_admin().

## 210.9 — Support visits (0200)

notify_group_member: is_support rows notify the club's admins (support_visit), never 'joined'; support rows excluded from join counts and recipients.

## 210.8 — Club requests (0199)

admin_club_requests() / decide_club_request(group, approve) — system admins. guard_group_status (new clubs pending unless system admin; status changes system-admin only). guard_invite_active_club (no invites for a club that isn't active).

## 210.7 — Email and announcement hardening (0198)

round_email_log.status adds 'skipped'; due_round_emails excludes rounds with no holes and skipped rounds. announce_game_recap(game, signature, final_rows, updated_rows) — claim + notifications in one transaction (service role).

## 210.3 — Approved accounts; provider baseline (0197)

guard_active_account trigger on 14 directly-writable tables. course_freshness.provider_baseline (saved on apply); course_review_detail compares against it.

## 210.1 — Club reports (0195)

profiles.club_report_emails (default true). club_reports (frozen snapshot per club per period; members read their own club's). club_report_email_log. queue_club_reports / save_club_report / due_club_report_emails / record_club_report_email (service role). pg_cron club-report-h1 (Jul 1), club-report-q3 (Oct 1).

## 209.4 — Guest scoring (0194)

game_players UPDATE policy guests_scored_by_their_group (replaces members_update_guests); plays_with_guest(game, tee_group).

## 209.3 — Round-summary email (0193)

profiles.round_emails (default true). app_settings(key, value). round_email_log. email_ticks (+ pg_cron 'round-email-tick', every 10 min). due_round_emails / record_round_email (service role).

## 209.1 — Course selective apply (0192)

course_freshness.declined (jsonb). apply_course_freshness_selected_as / remember_course_declines_as (service role). course_review_detail, course_tee_usage (club admin). games.teams[].color (optional palette key).

## 209.0 — Season Wrapped (0191)

send_season_wrapped: active members only. season_wrapped_preview(integer): read-only dry run (system admin / direct session).

## 208.0 — Accounts (0189, 0190)

`profiles`: `account_status` (new|pending|active|suspended|merged|removed; default active for trusted creation — every app sign-up is forced to new), `status_reason`, `status_at`, `status_by`, `merged_into`, `pending_kind`, `pending_group`, `possible_duplicate_of`, `duplicate_acknowledged`, `pending_since`, `pending_reminded_at`; guarded by trigger. `account_reference_columns` (registry). Functions: begin_account, acknowledge_not_duplicate, admit_signup, reject_signup, admin_pending_signups, club_pending_signups, account_merge_preview, merge_accounts_as (service role), set_account_suspended, restore_account, remove_account, account_activity; admin_list_users extended; join_default_group retired; admin_merge_users / admin_wipe_user retired.

## 207.2 — Completion announcements (0188)

Dropped trigger `trg_notify_game_finished`. `games.recap_signature`, `games.recap_announced_at`. `claim_game_recap(uuid, text) returns text` (service_role).

## 207.1 — Course status view (0187)

`course_freshness`: `last_compared_at`, `decision_reason`, `decided_by`, `decided_at` (+ trigger). Attempt status `incomplete`. `dismiss_course_freshness(uuid, bigint, text)` replaces `set_course_freshness_status(uuid, text)`. `admin_course_status()` extended.

## 207.0 — Course versions (0186)

`course_versions` (RLS; read where the course is readable; no app writes) + trigger `record_course_version` on favorite_courses. `restore_course_version(uuid, integer, text) returns integer` (site admin). review_course_correction / apply_course_freshness tag their changes.

## 206.2 — Course freshness follow-ups (0185)

`record_course_freshness_system(text,jsonb,jsonb,boolean,jsonb,text)` replaces the 4-arg form (base data + check state). `record_course_freshness_checked(...,text,jsonb)` adds `p_base_data`.

## 206.1 — Atomic game structure (0184)

`apply_game_structure(uuid, jsonb, jsonb, jsonb) returns jsonb` (authenticated; organizer or club admin).

## 206.0 — Course freshness integrity (0183)

`course_freshness`: `revision bigint`, `base_hash text`, `check_state text` (+ trigger). Dropped `record_course_freshness(uuid,jsonb,jsonb,boolean)`. New `record_course_freshness_checked(uuid,uuid,jsonb,jsonb,boolean,text)` (service_role). `apply_course_freshness(uuid,bigint)` replaces `(uuid)`. `pending_course_reviews()` adds revision, check_state.

## 205.3 — Security posture (0182)

Dropped `course_id_pre_reconciliation_snapshot`, `course_id_reconciliation_tmp` (hand-made, RLS off). `security_posture() returns jsonb` (service_role only).

## 205.2 — Season Wrapped follow-ups (0181)

`profiles.season_wrapped_seen integer[]`; `mark_season_wrapped_seen(integer)` (authenticated, caller only). `season_club_stats` counts rounds by `rounds.group_id`. `send_season_wrapped` wording.

## 205.0 — Season Wrapped (0180)

`season_club_stats(integer) returns jsonb` (authenticated; caller's active clubs; aggregates only). `send_season_wrapped(integer) returns integer` (no app grants; idempotent per user+year). pg_cron `season-wrapped` '0 14 31 12 *'. Notification type `season_wrapped`.

## 204.2 — finish_game sets the score context (0179)

`finish_game_and_post_rounds` redefined: sets `bnn.game_score_context` at the game's scoring_version before closing clocks. No schema change.

## 202.1 — readable live links (0178)

`competitions.share_slug text` (partial unique index); `make_competition_slug(uuid)`; `set_competition_share` mints/clears it; `get_live_scorecard` matches games.lineup_slug, `get_live_competition` matches competitions.share_slug, both alongside the token. `make_lineup_slug` redefined with a 16-character minimum.

## 202.0 — readable line-up slug (0177)

`games.lineup_slug text` (partial unique index). `make_lineup_slug(uuid)` (no app grants). `set_game_share` mints/clears it with the token. `get_live_lineup` matches `share_token = p_token or lineup_slug = p_token`.

## 201.8 — live line-up match date (0176)

`get_live_lineup` returns `played_on` (date) from games.played_at (fallback created_at in Eastern); `played_at` kept as the pre-formatted string.

## 201.2 — organizer notified (0175)

`notify_game_added` redefined: organizer included, worded "You set up …".

## 201.1 — game_added deep link (0174)

`notify_game_added` redefined: link `/?game=<code>`, message ends "Tap to open the game." Recipients unchanged.

## 201.0 — live line-up (0173)

New `get_live_lineup(text) returns jsonb` (anon, authenticated; token-gated; no scores). Uses games.share_token (0018).

## 199.1 — push delivery log (0172)

New table `push_delivery_log` (RLS, service_role only); readers `my_push_delivery_log(integer)` (own rows) and `admin_push_delivery_log(uuid, integer)` (is_admin); `prune_push_subscriptions()` also trims the log to 90 days.

## 199.0 — course API attempt log (0171)

New table `course_api_check_log` (RLS, service_role only), appended by `record_course_api_check` (gains `source`) and `release_course_api_claims`; 90-day retention per provider. New `admin_course_check_log(text, integer)` (is_admin).

## 198.1 — push device health (0170)

New `admin_push_device_stats()` and `admin_push_devices(text)` (is_admin), `prune_push_subscriptions()` (no app grants; pg_cron job `push-subscription-prune` daily 08:41 UTC, deletes push_subscriptions with last_seen older than 60 days).

## 198.0 — admin course status (0169)

New `admin_course_status()` (is_admin only): one row per non-deleted favorite_courses row joining course_owner_groups, course_api_checks, course_freshness and pending course_change_requests.

## 197.1 — course owner groups (0168)

New `course_owner_groups(uuid) returns setof uuid` (authenticated): group_courses links ∪ legacy favorite_courses.group_id. record_course_freshness, record_course_freshness_internal, pending_course_reviews, apply_course_freshness and set_course_freshness_status derive club membership/admin rights from it; none fails on a null group_id.

## 197.0 — course review queue (0167)

`record_course_freshness_internal` reopens on a changed diff. New `pending_course_reviews()` (authenticated; scoped by is_admin / is_group_admin) and `apply_course_freshness(uuid)` (authenticated; app admin or owning-club admin; writes course_freshness.api_data into favorite_courses.data, status applied).

## 196.0 — heartbeat and scheduled freshness (0166)

`scoring_devices.last_seen_at timestamptz not null default now()`. `claim_scoring_device` refreshes it on the holder's check-in and supersedes a holder silent for 6 hours (result adds `superseded: true`). `record_course_freshness_internal(uuid,jsonb,jsonb,boolean)` (no grants) is the single body; `record_course_freshness` delegates after its member gate; new `record_course_freshness_system(text,jsonb,jsonb,boolean) returns integer` is service_role only.

## 195.0 — notifications detail (0165)

`notifications.detail text` added. New helpers `person_label(uuid)` (authenticated) and `usd(integer)`; `enrich_friction_notification()` BEFORE INSERT trigger on notifications. `create_notification(uuid,text,uuid,text,text,text)` replaces the 5-argument form. `trg_notify_bet_posted` is now a deferrable, initially deferred constraint trigger. New `admin_member_signups()` (is_admin-gated, reads auth.users). Trigger functions notify_group_member, notify_game_added, notify_game_finished, notify_bet_posted, notify_money_owed, notify_money_paid, notify_tee_new, and functions send_tee_reminders, record_course_freshness redefined; recipients unchanged.

## 194.0 — course_api_checks outcomes (0164)

`course_api_checks` gains `last_success_at timestamptz` (set when status is ok or drift; freshness and the course view read it) and `last_http_status integer`. `last_status` check widened to ok | drift | error | claimed. New service-role function `release_course_api_claims(text[], text) returns integer`; new authenticated read function `course_api_status(text[])`. `record_course_api_check` gains `p_http_status integer default null`; the 6-argument overload is dropped.

## 193.2 — CI-only correction

No database schema or migration changes from 193.1. The handicap-posting fixture establishes the required new-game version-0 context before scored inserts.

## 193.1 reset fencing — UNVERIFIED candidate

Per-game scoring_version and versioned player/stat/Alternate Shot RPCs fence pre-reset writes. Reset locks serialize writes and resets. Testing requirement copied into APP_RULES.md. Required automated release gates have not yet completed; do not deploy.

## 193.0 — Primary scoring device

0162 adds private RLS-enabled scoring_devices(user_id, token, claimed_at), authenticated account-scoped claim_scoring_device(uuid,uuid,boolean), and write triggers on rounds, holes, game_players, game_alt_shot_scores and games (scoring control/status fields). No direct app grants on the token table. Existing authorization still applies. x-bnn-scoring-device matches the requesting account token; advisory transaction lock namespace 162 serializes transfer/write. Trusted jobs with no end-user auth.uid retain their existing permissions. End-user round/holes mutations and game scoring/status/reset/marker changes are guarded.

## 192.20.260930 — No database contract change

No schema, RPC, RLS, grant or migration changes. CI checks the authenticated caller's lack of internal-posting EXECUTE via has_function_privilege and retains the outsider/posting behavior assertions. Migration 0161 remains unchanged.

## 192.19.260930 — Game posting contract (0161)

Replaces post_game_rounds_internal(uuid,boolean) and post_group_rounds(uuid,integer). Manual course_handicap is copied as entered for both nine and eighteen holes; derived nine-hole handicaps retain existing scaling. Both paths copy course_handicap_source/course_handicap_set_by/course_handicap_set_at on insert/update/conflict. Existing authorization and format exclusion remain; internal execution stays revoked from browser roles. No columns, backfill, or existing records change merely by applying the migration.

## 192.18.260930 — Personal round JSON input contract (0160)

Replaces only save_personal_round(uuid,jsonb,boolean,boolean). Its SECURITY INVOKER authorization, grants, transaction locks and persistence semantics are unchanged. jsonb_populate_record now receives explicit maps of consumed fields, so unused JSON row identities are not coerced to database UUIDs. p_round_id and authenticated identity remain authoritative. No schema columns or stored records are changed; discard_personal_round is unchanged.

## 192.17.260930 — Personal round persistence (0159)

`save_personal_round(uuid,jsonb,boolean,boolean)` atomically writes a personal round and its holes. SECURITY INVOKER preserves RLS; identity/club/game fields on existing rows remain unchanged. Background requests cannot alter final rounds. Stable client UUIDs and a transaction advisory lock serialize requests/retries for a round. Total-only historical corrections preserve the server gross total without creating holes. `discard_personal_round(uuid)` atomically deletes only the caller's in-progress personal round and its holes. Execute is granted only to authenticated, with public/anon revoked. No schema columns or existing records are changed.

## 192.16.260929 — Profile privilege boundaries (0158)

trg_guard_profile_privileged now runs BEFORE INSERT OR UPDATE. Browser profile inserts cannot grant admin/owner. Only the owner can change another non-owner admin flag; browser owner and profile-identity changes are forbidden. Admin changes produce an atomic activity_log entry through the trigger; admin_set_system_admin retains its interface and delegates audit to that trigger. Trusted service_role/direct database maintenance retain provisioning. Ban checks and blocklist insert trigger remain in place. No column or existing-data changes.

## 183.0.260906 — Trifecta single rule (migration 0150)
`games.trifecta_scoring`: default 'match' (was 'per_hole'); CHECK `games_trifecta_scoring_single_rule` (null or 'match'). No other change.

## 182.0.260903 — Editable unscored match length (migration 0149)

`change_game_match_length_before_scoring(uuid,jsonb)` lets the game organizer atomically change an active, unscored game's hole snapshot among a validated 9- or 18-hole selection. It locks the game and player rows, rejects individual or canonical Alternate Shot scoring, replaces `games.holes_meta`, and resizes positional player scoring/stat arrays. Player identities, tee/rating/slope/handicap snapshots, teams, groups, foursomes, pairings and contests are preserved. Execute is restricted to authenticated callers and authorization is rechecked inside the SECURITY DEFINER function.

## 179.3.260902 — Authoritative Cup schedule (migration 0143)

`competitions.schedule_status` (`draft`/`locked`), lock metadata, revision, and `tie_rule` define whether a Cup has a final scoring contract. `competition_sessions.planned_match_count × points_per_match` is the authoritative denominator even before a child game exists; a halved match splits that value equally. `lock_competition_schedule(...)` validates and freezes the schedule. `reopen_competition_schedule(..., reason)` is organizer/admin-only, requires an explanation, increments the revision, and writes `competition_schedule_events`. While locked, session scoring fields and the tie rule are trigger-protected; linking an already-planned session to its ordinary BNN game remains allowed.

## 180.0.260902 — Ryder Cup lifecycle and System Admin Game oversight (migration 0145)

`rename_team_competition(uuid,text)` allows the Ryder Cup organizer, a current club admin, or a System Admin to change display metadata without reopening the scoring schedule. `delete_team_competition(uuid)` atomically removes the event and linked Games; if the event is complete, a linked Game is ended, or a posted round exists, only a System Admin may proceed. `delete_game(uuid,boolean)` applies the same completed boundary to ordinary organizer deletion. `admin_delete_game(uuid)` is System Admin-only and records its audit entry in the same database transaction. Both deletion paths preserve own-ball rounds and holes; Alternate Shot shared-ball rounds and holes are removed. `admin_game_oversight(text,text,integer)` is a bounded, read-only System Admin directory. The additional `game_players` RLS policy grants System Admins SELECT only, allowing inspection without club or Game membership; no direct write permission is added.

## 179.0.260901 — Team competitions (migration 0142)

`competitions` is the parent Cup/event record: club, name/location/date, two distinct team names, lifecycle status, and creator. `competition_players` snapshots the event roster and stable A/B team membership. `competition_sessions` orders Four-Ball, Alternate Shot, or Team Singles sessions and links each session to one existing `games` row. The linked game remains the authoritative score/pairing/group record; the Cup layer only aggregates its match states. All three tables use RLS: active club members can read; system admins retain oversight outside membership; non-system structural writers must remain active club members. `create_team_competition(...)` atomically creates the parent plus its full roster after validating active membership and both sides. Session-link triggers preserve the same club, supported format, canonical A/B team identities, and Cup-roster/team contract.

## 178.26.260830 — no schema change

CI/integration-harness-only correction. Migrations 0140 and 0141 are unchanged.

## 178.25.260830 — no schema change
CI-only migration-parity URL hardening. Migrations 0140 and 0141 are unchanged.

> 178.24: No schema change. Team Individual Match results presentation only; migrations 0140–0141 remain the latest schema prerequisites.

> 178.23: No schema change. Match progression display only; migrations 0140–0141 remain the latest schema prerequisites.

<!-- 178.22: no schema change; relies on 0140-0141 already staged. -->
> **178.21.260829:** Migrations `0140_alt_shot_side_scores.sql` + `0141_alt_shot_clear_tombstones.sql` add canonical Alternate Shot side-owned scoring. `game_alt_shot_scores` owns one side/hole value; nullable `strokes` is an explicit clear tombstone that masks legacy duplicated player scores. `games.alt_shot_scoring_started_at` locks structural setup once canonical scoring begins.

> **178.18.260829:** No schema change. Environment-contract documentation only.

> **178.17.260829:** No schema change. React hook-order correction and source guard only.
> **178.16.260829:** No schema change. TypeScript-only correction to the Alternate Shot team-card release.

> **178.15.260829:** No schema change. CI now verifies live `schema_migrations` parity for staging and Production against the committed migration chain.
> **178.14.260829:** No schema change. Alternate Shot continues to persist one side score by fan-out to both partner rows.
> **178.13.260829:** No schema change.

# Birdie Num Num — Database Schema & Conventions

**Documentation only — NOT the authoritative schema.** The authoritative, canonical schema is the
migration ledger on disk: `supabase/migrations/0001–0013` are the historical baseline, and
`migrations/0014+` are the forward migration ledger (run in order). This file is a human-readable
summary that can lag the latest migrations; when they disagree, the migration files win. Do not try to
reconstruct the database from this document or from either directory alone.

---

## Migration convention
- Historical baseline: `supabase/migrations/0001_baseline.sql … 0013`. Forward ledger: `migrations/0014+`.
- Files are idempotent (`if not exists`) so re-running is safe.
- Each DB change ships as a new numbered file committed with the code; run it in Supabase, then commit. Never edit a committed migration.

---

## Schema status
Verified against a live `information_schema` export at app v1.0.18. The three
columns previously flagged as missing (`rounds.status`, `rounds.gross_score`,
`profiles.deactivated`) **now all exist** in the live DB, so those features no
longer silently no-op.

---

## Tables (verified)

**profiles** (`id` = auth.users.id): `display_name`, `email`, `handicap_index`, `ghin_number`, `phone`, `is_admin`, `active_group_id`, `last_active`, `updated_at`, `deactivated` (bool, default false), `dashboard_ai` (jsonb — saved dashboard AI summary), `show_card` (bool, default true — opt-out of the peer-visible player card; 0079).

**groups**: `id`, `name`, `created_by`, `status` (active/pending/declined), `request_note`, `created_at`.

**group_members**: `id`, `group_id`, `user_id`, `email` (**citext** — case-insensitive), `role` (member/admin), `status` (active/removed), `created_at`. Unique on (`group_id`, `email`).

**group_invites** (powers invite links): `id`, `group_id`, `invite_code`, `role`, `status`, `created_by`, `used_by`, `used_at`, `expires_at` (default now + 30 days), `created_at`.

**favorite_courses** (canonical, community-shared): `id`, `user_id` (default auth.uid()), `name`, `location`, **`data` (jsonb — holds tees + holes + meta, one column)**, `group_id`, `vetted`, `external_id` (text — golfcourseapi id), `facility` (text), `corrected` (bool, default false), `deleted`/`deleted_by`/`deleted_at`, `created_at`. Unique on (`group_id`, `name`) — per-group, not global. *(Note: `external_id`/`facility`/`corrected` exist both as columns and inside `data` — keep them in sync.)*

**group_courses** (link table): `id`, `group_id`, `course_id`, `added_by`, `created_at`. Unique on (`group_id`, `course_id`).

**group_course_overrides** (per-group course corrections that override the global record inside one group only): `id`, `group_id`, `course_id`, `name`, `location`, `data` (jsonb), `updated_by`, `updated_at`, `created_at`.

**course_change_requests** (admin approval queue for proposed global course edits): `id`, `course_id`, `group_id`, `submitted_by`, `proposed_name`, `proposed_location`, `proposed_data` (jsonb), `status` (default 'pending'), `reviewed_by`, `reviewed_at`, `reason`, `change_summary`, `created_at`.

**rounds**: `id`, `user_id`, `course`, `tee_name`, `rating`, `slope`, `course_par`, `handicap_index`, `course_handicap`, `group_id`, `played_at` (**date**, not null, default current_date), `created_at`, `gross_score` (int), `status` (text, default 'final'), `ai_analysis` (text), `game_id` (uuid — set when recorded from a finished game), `finished_by` (text — member uuid or 'system:auto'; 0083), `finished_at` (timestamptz; 0083).

**holes**: `id`, `round_id`, `hole_number`, `par`, `stroke_index`, `strokes`, `putts`, `fairway`, `penalties`, `sand` (penalties/sand null until the hole has a stat — 0246).

**member_badges** (0079): one row per (`user_id`, `badge_key`) — PK is the pair. `count` (int, times earned; 1 for once/milestone), `best_value` (numeric — current record for "best" badges), `best_round_id` (uuid → rounds, on delete set null), `first_earned_at`, `last_earned_at`. Badge catalog + the pure per-round evaluator live in `lib/badges.ts` (`BADGES`, `evaluateRound`).

**player_cards** (0080): one row per `user_id` (PK) — peer-visible card summary. `idx` (running WHS index), `idx_trend` (index now minus index before the last 5 rounds; neg = improving), `form` (jsonb — last-5 rolling-average differential series), `rounds` (int), `updated_at`. Computed client-side (`lib/card.ts` `computeCardStats`) and written by `lib/card-sync.ts`.

**games**: `id`, `code`, `name`, `course`, `course_par`, `played_at` (**date**, not null, default current_date — the match date), `allowance_pct` (numeric, not null, default 100 — handicap allowance for match/four-ball), `holes_meta` (jsonb), `group_id`, `game_type` (stableford/match/fourball/skins), `status` (active/ended), `pairings` (jsonb), `teams` (jsonb), `foursomes` (jsonb), `created_by`, `created_at`, `alt_shot_scoring_started_at` (timestamptz, 0140). Unique on `code`.

**game_players**: `id`, `game_id`, `user_id` (default auth.uid()), `display_name`, `handicap_index`, `rating`, `slope`, `tee_name`, `course_handicap`, `scores`/`putts`/`fairways` (jsonb), `team`, `no_show` (bool, default false), `created_at`. Unique on (`game_id`, `user_id`).

**game_alt_shot_scores** (0140; nullable-clear refinement 0141): canonical one-ball Alternate Shot score store. Primary key (`game_id`, `foursome_id`, `side`, `hole_index`); `side` is `a`/`b`; `strokes` is 1–30 or NULL, where NULL is an intentional clear tombstone. Writes go only through `save_alt_shot_side_score(...)`; authenticated direct INSERT/UPDATE/DELETE is revoked; SELECT is RLS-limited to legitimate game viewers. Historical duplicated player scores are retained only as a backward-compatible read fallback and are masked by any canonical row, including NULL.

**activity_log**: `id`, `actor_id`, `actor_name`, `action`, `summary`, `group_id`, `target_user_id`, `created_at`.

**notifications**: `id`, `user_id`, `message`, `read`, `group_id`, `created_at` (+ `type`, `link`).

**nudges** (0081): `id`, `sender_id`, `recipient_id`, `group_id`, `message`, `created_at`. Backs member-to-member contact + per-pair 6h dedup. Inserts only via `send_nudge`; RLS read = sender or recipient.

---

## Helper functions (exist in live DB)
- `is_admin()` → bool (caller is an app-admin)
- `is_group_member(group_id, user_id)` → bool
- `is_group_admin(group_id, user_id)` → bool
- `is_game_member(game_id)` → bool

## RPCs
- `create_group_invite(...)` → text (6-digit code)
- `redeem_group_invite(code text)` → uuid (group joined)

---

## RLS policies (VERIFIED from the live DB — these are real, not assumed)

**profiles**: read own or admin-all; update own or admin-all; insert own. ✓
**groups**: members/creator can select; authenticated can insert (creator = self); group-admins (and app-admins) can update. ✓
**group_members**: select if member/self/your-email; insert if group-admin or self-as-admin; update if group-admin or matching email (invite acceptance). ✓
**group_invites**: group-admins select/update/delete. ✓
**rounds**: own rounds full access; group members can select group rounds; group owner/admin can update/delete; admins read/update all. ✓
**holes**: own holes (via round ownership) full access; admins read/update all. ✓
**games**: anyone authenticated can select; creator inserts/updates/deletes; group members full access. ✓
**game_players**: edit own scores; join as self; organizer adds/updates/removes players; co-players can see each other. ✓
**favorite_courses**: read vetted or authenticated; anyone authenticated adds/edits; creator-or-admin deletes; group-member access by group_id. ✓
**group_courses**: authenticated read; active group members add/remove. ✓
**activity_log**: insert own; admins read. ✓
**notifications**: insert if signed in; read/update own. ✓

**Takeaway:** RLS is solid and consistent. Past "silent failures" were app-side
(localStorage/display), not permissions — except the missing-column gaps above,
which are the real cause of any deactivate/in-progress writes going nowhere.

---

## Exporting the authoritative schema (to refresh this doc)
**Supabase CLI (best — includes RLS + function bodies):**
```
supabase login
supabase link --project-ref epmbsmykyrnoiccwnoxq
supabase db dump --schema public > supabase/migrations/0001_baseline.sql
```
**Browser (no install):** run read-only queries against `information_schema.columns`,
`pg_policies`, `information_schema.routines`, `pg_indexes` in the SQL editor and
compare to this file.

---

## Additions since the v1.0.18 live export (migrations 0014-0041)

The verified section above reflects an old live export. The items below are drawn
from the committed migration files (not a fresh live re-export), and bring this doc
current through migration 0041. Treat the migration files as authoritative if they
ever disagree with this summary.

### New / changed columns
- **profiles**: `banned` (bool, default false; 0032). A profile is set banned by
  `admin_set_banned` or born banned via the `banned_emails` trigger (0038).
- **groups**: `is_default` (bool; 0030) - only one group may be the default
  (partial unique index). Stranded users land in the default group.
- **group_members**: `is_support` (bool; 0028) - a temporary master-admin support
  membership; `support_started_at` (timestamptz; 0039) - when that session began
  (reaped after 12h by `expire_support_sessions`).
- **games**: `game_type` now also includes `trifecta` (0016) and `stroke` (0035).
  Added columns: `marker_user_id` (0006), `share_token` (0018, powers the live link),
  `ended_at` (finish timestamp), `scores_reset_at` (0023), `team_score_mode`
  (best_ball/aggregate; trifecta + four-ball), `trifecta_scoring` (per_hole/match;
  0024), `stroke_basis` (gross/net; 0035), `skins_mode` (carryover/split; 0036),
  `tee_groups`-related fields per 0009.
- **game_players**: beyond `scores`/`putts`/`fairways`, also `penalties` and `sand`
  (jsonb; 0004/0008), `is_marker` + `tee_group` + `group_locked` (0009), `scored_by`
  (0022), `clock_start`/`clock_end` (0014), `avatar_url` (0019), `is_guest` (0007).

### New tables
- **banned_emails** (0038): `email` (citext PK), `reason`, `created_at`. Written only
  by SECURITY DEFINER functions (ban/wipe sync); admin-only read via RLS.
- **feedback** (0037): `id`, `user_id`, `user_name`, `kind` (bug/wish/question),
  `message`, `app_version`, `group_id`, `context`, `status` (new/triaged/done),
  `created_at`. RLS: insert own; select own-or-admin; update/delete admin-only.

### New / notable functions
- **Live**: `get_live_scorecard(token)` (0018, re-created 0021 + 0041) - public,
  alias-keyed read; now returns `trifecta_scoring` and `stroke_basis`.
- **Scoring**: `set_game_scores` / scorecard-ownership RPCs (0022), `reset_game_scores`
  (0023), `finish_game` + `post_game_rounds` (0011/0026), `post_group_rounds` (0045, posts every player in a tee group when the group finishes), `validate_game_player_scores`
  trigger + `_valid_num_array` (0040, optional).
- **Default group**: `join_default_group(email)` (0030; refuses blocklisted emails per 0038),
  `admin_set_default_group`.
- **Master-admin** (all SECURITY DEFINER, gated by `is_admin()`): `admin_group_overview`,
  `admin_set_group_status`, `admin_delete_group`, `admin_merge_group`, `admin_list_users`,
  `admin_set_banned`, `admin_wipe_user`, `admin_merge_users(_preview)`,
  `admin_unblock_email` (0038), `admin_enter_group`/`admin_exit_group` (0028),
  `expire_support_sessions` (0039), `admin_revoke_group_invites`, game-repair RPCs (0031).
- **Guards/triggers**: `guard_profile_privileged_cols` (0033, blocks self-grant of
  is_admin/banned), `guard_new_profile_banned` (0038, born-banned), `is_admin`/
  `is_group_member`/`is_group_admin` fold in "not banned" (0034).

- games.structure_stash (jsonb, 0046): last team structure {teams,foursomes,pairings} kept when a mid-round format switch hides it, so switching back restores it. Player team assignments live on game_players.

- 0047_live_avatar.sql: get_live_scorecard now returns players[].avatar_url (from game_players.avatar_url) so the public live leaderboard can show photos/initials. No schema/column change.


## Money feature (migration 0048)
- group_guests: id, group_id, name, sponsor_user_id (member responsible), created_by, created_at. A non-app player; balances resolve to the sponsor.
- expenses: id, group_id, created_by, payer_user_id (member), description, category (bet|tee|food|other), amount_cents (int), currency ('USD'), split_type (even|custom), created_at, updated_at.
- expense_shares: id, expense_id (cascade), user_id XOR guest_id, share_cents. Sum of shares == expense amount_cents.
- expense_payers (migration 0049): id, expense_id (cascade), user_id, paid_cents (int). Multiple payers per expense; balances use these when present, else fall back to expenses.payer_user_id (which holds the primary payer). RLS via parent expense's group.
- expense_audit (migration 0050): id, expense_id (cascade), action ('created'|'edited'), actor_user_id, snapshot jsonb, created_at. Per-expense edit history; RLS via parent expense's group.
- group_activity (migration 0051): id, group_id (cascade), actor_user_id, action, summary, meta jsonb, created_at. Immutable group-wide log (visible to all members; append-only — no update/delete policies). Supersedes expense_audit (0050) for logging; per-expense edit history now reads from this. RLS: select for all active members, insert attributed to self. **Also carries Tee Times audit events (v1.89.0)** under `tt_`-prefixed actions (`tt_posted`, `tt_cancelled`, `tt_rsvp`, `tt_rsvp_org`, `tt_promote`, `tt_captain`, `tt_game_linked`, `tt_guest_removed`), with `meta.{tee_time_id, seq, ...}`. The Money log reads with `.not("action","like","tt%")` so tee-time rows stay out of it; the Tee Times detail Activity sub-tab reads `tt%` rows filtered by `meta.tee_time_id`. The P4 handoff (v1.90.0) writes the created game's id to `tee_times.game_id` (column already present from 0057) and logs `tt_game_linked` with `meta.game_id`.
- settlements: id, group_id, from_user_id, to_user_id, amount_cents, method, created_by, created_at. Member-to-member only.
- profiles: + venmo_handle, paypal_handle, phone (optional, member-entered).
All money tables are RLS-gated by active group_members; integer cents; no money moves through the app (deep-link hand-off only). Logic lives in lib/money.ts (unit-tested in lib/money.test.ts).

- **money_audit** (0111): `id`, `group_id`, `expense_id` (both plain uuids, NO fk cascade — survive the expense's deletion), `actor_id`, `action` (`created`|`edited`|`deleted`), `snapshot` jsonb (frozen full expense: description/category/amount/split/source + resolved-name payers + resolved-name shares), `created_at`. **Immutable audit trail for the Money ledger.** RLS: SELECT for active members of `group_id`; **NO insert/update/delete policy** — rows are written ONLY by the SECURITY DEFINER triggers below and can never be edited/removed by a client (append-only). Written by triggers `trg_money_audit_expense` (AFTER insert/update on `expenses`), `trg_money_audit_expense_del` (BEFORE delete on `expenses` — captures the allocation before the cascade), and `trg_money_audit_shares` / `trg_money_audit_payers` (AFTER insert/update/delete on the child tables). All snapshot writes are exception-guarded so auditing can never block the underlying write. Snapshot builder: `_money_snapshot(uuid)`. Because the app writes an expense + its children in separate requests, one logical edit yields a burst of rows; `collapseAuditBursts` (lib/money.ts) folds a burst into one clean version for display.
- **expense_shares / expense_payers write lock** (0111): previously `money_shares_rw` / `money_payers_rw` allowed ANY active group member to write child rows (looser than the parent `expenses`, which is creator/admin-locked). Replaced with `money_{shares,payers}_select` (read = active member of the parent group) + `money_{shares,payers}_write` (`for all` = parent expense's `created_by` OR group admin/owner). Now matches the parent's update policy and the app UI gate.
- **expenses amount ceiling** (0111): CHECK `amount_cents <= 10000000` ($100k) — `expenses_amount_max`.
- **settlement_allocations** (0118): expense-level sub-ledger tying each payment to the expenses it clears (`settlement_id`, `expense_id` nullable=general, `amount_cents`; sum per settlement = payment). Written only via the `record_settlement` RPC (atomic header+lines). Overall balances never read it; it powers exact per-event coverage (coverage follows a moved expense) and dispute tracing.
- **settlements freeze in closed events** (0115): `_guard_settlement_frozen_event` (BEFORE INSERT/DELETE on `settlements`) blocks unmarking (delete) a payment tied to a closed event and blocks adding a new payment to one — reopen first. UPDATE allowed (pending→confirmed). Mirrors the 0112 expense freeze.
- **settlements event-attribution** (0114): `settlements.event_id` (nullable → group_events, `on delete set null`; null = Ungrouped bucket or legacy global) + `settlements.status` ('pending'|'confirmed', default 'confirmed', CHECK `settlements_status_chk`). Pending = armed-but-unconfirmed (confirm-on-return); ignored by `computeBalances` and by `eventSettlement` until confirmed. Per-event settled-state is COMPUTED (confirmed event-tagged coverage vs current within-event owed) so expense edits re-open events automatically — no trigger. Helpers `eventSettlement`, `withinEventDebts` in lib/money.ts.
- **group_events** (0112): `id`, `group_id` (fk cascade), `name`, `event_date` (nullable; free-form for manual, the game's date for game-linked), `event_type` (`manual`|`game`), `source_game_id` (nullable; unique when set — one event per game), `status` (`open`|`closed`), `closed_by`, `closed_at`, `created_by`, `created_at`. Groups expenses into event "islands" (reporting lens; settlement stays group-wide). `expenses.event_id` (0112) is nullable → `group_events(id)` `on delete set null` (deleting an event never deletes its expenses; they fall back to Ungrouped). RLS: read = active members; create = active member (created_by self); update/delete = creator or admin/owner **and only while `open`** (status/closed_* protected by the `_guard_group_events` trigger and changed only via `set_event_closed`; a game event's name/date protected too). **Freeze is DB-enforced**: `_guard_expense_frozen_event` (BEFORE INSERT/UPDATE/DELETE on `expenses`) blocks editing/deleting an expense in a closed event and blocks adding/moving one into a closed or cross-group event. RPCs: `set_event_closed(uuid,bool)` (admin close/reopen, logged), `move_expense_event(uuid,uuid)` (creator/admin move to an open event or ungroup, logged), `ensure_game_event(uuid)` (create-or-return a game's event on bet-post). Per-event math is pure in `lib/money.ts` (`eventNet`, `expensesByEvent`); `computeBalances`/`simplify` are unchanged.
- **Buckets / money clean slate** (0121): the money model is now per-**Bucket** (the renamed "event"; table stays `group_events`). One-time clean-slate wipe of all money data (guarded by the migration ledger) + `group_events.is_general` (bool, default false) with one **General** Bucket auto-created per club (the default home for expenses/payments with no chosen Bucket). `settlements.event_id` is now **NOT NULL** — every payment lives in a Bucket; settlement is scoped to a single Bucket (no cross-Bucket rerouting). "Settled" = net-square WITHIN a Bucket (`bucketSettled`); the Club is a read-only rollup where a member's net = the sum of their Bucket balances (`clubRollup`, == `computeBalances`). Engine: `bucketBalances`, `bucketTransfers`, `bucketSettled`, `clubRollup` in lib/money.ts (existing functions unchanged).


### games.leg_config (jsonb, added v1.79.0 / migration 0053)
Organizer config for the "Group results: legs & team points" layer on team formats (match / four-ball / trifecta). Shape: `{ scheme: "sixes"|"nines"|"sixesNoTot"|"total", metric: "pts"|"net", points: { <legKey>: number } }`. legKey is the leg label (e.g. "1–6", "Total"). Points in ½ steps; all 0 => leaderboard-only display. Null/absent => defaults (three sixes + total, points, all legs 0).

### groups.money_simplify (boolean, added v1.80.0 / migration 0054)
Group-wide Money setting. true (default) = Settle screen shows fewest-payments netting (simplify); false = shows debts "as entered" (pairwiseDebts: one payment per real shared expense). Only admins/owners can change it.

### profiles.zelle_handle (text, added v1.81.0 / migration 0055)
Optional Zelle contact (phone or email). Zelle has no payment deep link, so Money shows this contact to copy and the payer completes it in their bank app. group_pay_roster returns it alongside venmo/paypal/phone.

- expenses.source_game_id (uuid, nullable, FK games) + expenses.source_kind (text): set to the game id and 'tgc_bet' when an expense was posted from a TGC bet. Unique index expenses_one_bet_per_game enforces one posted bet per game. Normal expenses leave both null. (migration 0056)

- game_players.bets (migration 0059): boolean, default true — whether the player is in the TGC money game. Guests inserted false; members default true. Toggled by organizer via set_player_bets (SECURITY DEFINER, creator/admin only). Excluded players still score; pot/payouts and clean-sweep banners are computed over bettors only.

- tee_times seq (migration 0060): assigned by the assign_tee_seq() BEFORE INSERT trigger (2-digit year * 100 + Nth of year, max()+1 under a per-group advisory lock). Unique index tee_times_group_seq_uidx on (group_id, seq). Client no longer computes seq (display preview only).

- game_players.guest_of (migration 0061): uuid, nullable — the sponsoring member's user id for a guest row (null for members / unattributed). Drives 'keep guests with their sponsor' when randomizing tee groups; also shown as 'guest of X'. Populated on all guest-add paths; new guests are also mirrored into group_guests.
- set_tee_groups(p_game uuid, p_assignments jsonb) (migration 0061): SECURITY DEFINER batch tee-group setter, gated to the game creator OR an active group admin. p_assignments = [{player, group}]; group null = unassigned (overflow guests). Touches only tee_group/is_marker, scoped to p_game. Used by 'Randomize groups' to write all foursomes in one transaction.

### Migration 0063 — per-expense guest sponsor + retire (Money)
- `expense_shares.sponsor_user_id uuid null` → references auth.users(id) on delete set null. For a guest share, the member covering that guest FOR THIS EXPENSE. Null for member shares and for legacy guest shares (which fall back to the guest's `sponsor_user_id`).
- `group_guests.sponsor_user_id` → now NULLABLE (was NOT NULL). Retained only as the fallback for pre-0063 guest shares; new guests are created without one.
- `group_guests.archived boolean not null default false` → retired guests are hidden from the add-a-guest picker on new expenses; history preserved.
- `group_guests.became_member_id uuid null` → references auth.users(id) on delete set null. Optional "now a member" label shown on retired guests; does not move any balances.

### Migration 0065 — guest support on expense_payers (bet winnings)
- `expense_payers.guest_id uuid null` → references group_guests(id) on delete cascade. For a bet, a guest winner's credit line; resolves to `sponsor_user_id`.
- `expense_payers.sponsor_user_id uuid null` → references auth.users(id) on delete set null. The member covering that guest for this expense.
- `expense_payers.user_id` → now NULLABLE (member xor guest). Old member-only unique constraint replaced with a party-based unique index; `expense_payers_one_party` check enforces exactly one party.
- Betting guests are materialized as `group_guests` rows at post time (dedup by name); they appear in the Money guest list and are retireable.

### Migration 0066 — bet-guest source game
- `group_guests.source_game_id uuid null` → references games(id) on delete set null. Non-null = a throwaway guest auto-created for that game's posted bet (keyed per game; hidden from the add-a-guest picker and Retire list). Null = a deliberate, reusable Money guest.

### Migration 0067 — save_hole_stats chokepoint (group scoring)
- `save_hole_stats(p_player, p_putts, p_fairways, p_penalties, p_sand)` SECURITY DEFINER. Lets a signed-in player update ONLY their own game_players row's peripheral stats (putts/fairways/penalties/sand); never scores/clock. Enforces `game_players.user_id = auth.uid()`. Powers "players keep their own stats while the marker owns the score." Client sends only changed stat columns (others null → coalesce keeps them); last-write-wins per column.

### Migration 0068 — analytics v2
- `daily_active.opens int default 1` — raw app-open counter (mark_active increments on conflict) so analytics can report TOTAL views alongside UNIQUE users.
- `profiles.is_test boolean default false` — test/QA accounts, fully functional but excluded from every analytics figure. Set via `admin_set_test(p_user, p_is_test)` (is_admin-gated).
- `get_admin_analytics()` rewritten: rounds counted only when status='final' and deleted_at is null (started tracked separately); abandoned% spans games+rounds; opens total + unique for today/7d/30d; stickiness on unique DAU/MAU; new engagement stats; test users excluded throughout.

### Migration 0069 — push subscriptions (phase 1)
- `push_subscriptions(user_id, endpoint unique, p256dh, auth, platform, user_agent, disabled, fail_count, created_at, last_seen)` — one row per device push endpoint; RLS = owner-only (sender uses service role).
- `profiles.push_prefs jsonb` — per-type push toggles (absent key = on; "_master"=false mutes all).
- `notifications.type`, `notifications.link` — notification category + deep link for push routing.
- `create_notification(p_recipient, p_message, p_group_id, p_type, p_link)` — extended (old 2/3-arg calls still resolve via defaults).

### Migration 0070 — push event triggers (phase 2)
- `notify_game_added()` on game_players INSERT → notifies the added user (skips the game creator + guests); type game_added, link /?tab=games.
- `notify_money_owed()` on expense_shares INSERT → notifies the debtor (skips the payer, guests, zero shares); de-duped to one per user+group per 6h; type money_owed, link /?tab=money.
- `notify_money_paid()` on settlements INSERT → notifies the payee; type money_paid, link /?tab=money.
- Sender: app/api/push/route.ts (Supabase webhook → web-push), gated by push_prefs; delivery default map matches the client.

### Migration 0071 — title-case name backfill (data only)
One-time UPDATE of profiles.display_name via a temp function mirroring lib/golf.ts titleCaseName (uppercases word-initial lowercase letters; no down-casing). Function is dropped at the end. No schema change.

### Naming note
Product term **Club** = internal **group** everywhere in the DB and code (tables groups/group_members/group_invites/group_guests, columns group_id, functions create_group_invite_multi/is_group_admin/etc., tab key "groups"). The separate in-game **group** (tee groups, group scoring/scorecard/scorer) is a different concept and keeps the word "group" in the UI too.

### Migration 0072 — profiles readable by co-members
profiles SELECT policy is now `id = auth.uid() OR is_admin() OR shares_active_club(id)`. `shares_active_club(other uuid)` is a SECURITY DEFINER helper: true when the caller and `other` are both active members of the same group/club. Lets members see co-members' names/avatars across the app; email is exposed at the API level to co-members (UI does not show it).

### Migration 0073 — four more push event triggers
notify_tee_new (tee_times insert -> active club members except creator), notify_bet_posted (expenses insert source_kind=tgc_bet -> game players except poster, 6h dedup per user+club), notify_game_finished (games update -> players when status->ended, once), notify_group_member (group_members insert/update to active -> other active members). All default in-app.

### Migration 0074 — tee-time reminders (pg_cron)
Enables `pg_cron` and schedules `public.send_tee_reminders()` every 15 minutes (cron job name `tee-reminders`). The SECURITY DEFINER function inserts `tee_reminder` notifications (which flow through the notifications Database Webhook -> /api/push), so no pg_net / Edge Function is needed:
- (A) Deadline nudge: within 24h of `tee_times.signup_deadline`, to active `group_members` with NO `tee_time_rsvps` row for that tee time. Link `/?tt=<id>&r=deadline`.
- (B) Morning-of: 06:00–11:59 `America/New_York` on `play_date`, to `tee_time_rsvps` with `choice='in'`. Link `/?tt=<id>&r=day`.
De-duped per (user, tee time, kind) by matching the exact link marker — no new table. pg_cron runs UTC; windows compare against stored timestamps (signup_deadline is timestamptz; play_date compared in Eastern). tee_reminder default delivery = push (flipped live in the prefs menu, v1.110.0).

### Migration 0075 — tee-time roles (member-created, creator-organized, captain-runs-game)
RLS changes on tee_times / tee_time_rsvps:
- `tt_insert`: any **active group member** may create a tee time (was `role in ('admin','owner')`). `created_by` must equal `auth.uid()` (no spoofing).
- `ttr_insert` / `ttr_update` / `ttr_delete`: the tee time's **creator** joins admins/owners as an organizer who can write anyone's RSVP (members still write only their own). Used for mark-in/out, waitlist promote, guest removal.
- `tt_update` / `tt_delete` unchanged (creator or admin).

Two SECURITY DEFINER RPCs (grant execute to authenticated):
- `set_tee_time_captain(p_tee_time_id, p_new_captain)` — authorized for group admin, tee-time creator, or current captain. A non-null new captain must have an `in` RSVP for the round. NULL clears. Grants no other tee_time edit rights.
- `link_tee_time_game(p_tee_time_id, p_game_id)` — sets `tee_times.game_id`. Caller must have **created** the game (`games.created_by = auth.uid()`), the game and tee time must share a group, and the caller must be the tee time's captain (or its creator/admin).

Product model: any member creates a tee time; the creator organizes it; a captain (admin/creator/current-captain can assign, incl. self if In) sets up the game. Game management stays organizer-based (`games.created_by === user.id`).

### Migrations 0076 + 0077 — one hole row per (round_id, hole_number)
- 0076: `create unique index holes_round_hole_uk on public.holes (round_id, hole_number)`.
  Enforces the intended invariant; without it, concurrent posts could duplicate hole rows.
- 0077: post_game_rounds / post_group_rounds now insert holes with
  `on conflict (round_id, hole_number) do update`, so a racing/duplicate post updates the
  row in place instead of inserting a second copy. Relies on the 0076 index.
- Client guard: `dedupeHoles()` (lib/golf.ts) collapses duplicate hole rows on load
  (home.tsx, manage.tsx), preferring the copy that has a score.

### Migration 0079 — achievements / badges
- `member_badges` table (see above) with RLS: `member_badges_own` (for all, `user_id = auth.uid()`)
  and `member_badges_admin` (select, `is_admin()`).
- `profiles.show_card` (bool, default true) — per-player opt-out of the public player card.
- `group_badges(p_group uuid)` — SECURITY DEFINER RPC returning every badge for members of a
  group the caller belongs to (gated by `is_group_member(p_group, auth.uid())`, honors `show_card`).
  Mirrors the `group_roster` peer-read pattern. Granted to `authenticated`.
- Phase 1 (data foundation) only: table + RPC + `lib/badges.ts` evaluator shipped; compute-on-finish,
  backfill, and the UI surfaces (player card, badge wall, post-round strip) are Phase 2.

### Migration 0080 — peer player card
- `player_cards` table (see above) with RLS: own all + admin select.
- `group_cards(p_group uuid)` SECURITY DEFINER RPC — card summaries for members of a group the
  caller belongs to (gated by `is_group_member`, honors `show_card`). Mirrors `group_badges`.
- Powers the peer card opened from a tappable roster row (Players tab). The self card computes the
  same stats live from the player's own rounds; peers read them here since rounds are own/admin-only.

### Migration 0081 — member-to-member nudge
- `nudges` table (per-pair audit + 6h dedup) with RLS: read own (sender/recipient); inserts via RPC only.
- `send_nudge(p_recipient, p_group, p_message)` SECURITY DEFINER — gates on shared-club membership,
  dedupes per (sender,recipient) over 6h, writes an in-app notification (type `nudge`, link `/?tab=players`).
  Returns 'sent' | 'too_soon'. Exists because `create_notification` blocks regular member->member pings.
- `profiles.show_card` (0079) now drives a UI toggle: hides only badges/bests/form/trend from peers;
  name, handicap, and contact remain the always-visible floor.

### Migration 0083 — auto-finish + ops metrics
- `rounds.finished_by` / `rounds.finished_at` — who/when a round was finalized (manual = member uuid, auto = 'system:auto').
- `system_jobs(job, last_run)` — throttle registry (SECURITY DEFINER functions only; no client RLS policies).
- `finish_stale_rounds()` — finalizes stale (24h+), COMPLETE (18+ holes) in-progress rounds; skips partials;
  self-throttled hourly; attributes 'system:auto'. Called best-effort on app open. Returns count finalized.
- `get_ops_metrics()` (is_admin) — jsonb: profile-nudge funnel (shown/clicked 7d & 28d), profiles_incomplete,
  stale_ready / stale_partial, auto_finished_7d.
- New activity_log actions: `profile_nudge_shown`, `profile_nudge_clicked` (logged client-side; accumulate forward).

- `get_power_users(p_days int default null)` (0088, is_admin): top 25 users by composite score (completed*4 + games*2 + active_days*1 + opens*0.1); returns each metric individually (client sorts) plus completion_pct, unfinished/deleted rounds, days_since_active, churned (30d+), friction (>=3 abandoned/deleted & completion<60%). Window param: null=all-time, 90=last 90d. Real rounds only; test/deactivated excluded.
- `profiles.last_standalone bool` (0089) — latest open mode: true=installed PWA, false=browser, null=unknown. Set by mark_active(p_standalone). Forward-only.
- `admin_stat_users(p_stat text, p_arg text default null, p_date date default null)` (0090, is_admin) — drill-down engine: returns (name, detail, tag) for the users behind a stat. Keys: users_total, users_new_30d, active_dau/wau/mau, lapsed, never_joined_group, rounds_done, rounds_started, abandoned/unfinished, rounds_day(date), active_day(date), installed, browser, notif_on, notif_off, failing_subs, mute(arg=type), share_on, share_off, guests, avatars_set, ai_summaries.
- `mark_active(p_standalone boolean default null)` (0089) — open-logger now also records install mode; old no-arg overload dropped.
- `get_admin_extra_stats()` (0091, is_admin) — counts for stage-2 tiles: installed/browser/platform_unknown, notif_on/off, failing_subs, share_on/off, guests + guest_hosts, and mutes {type: count} (push_prefs value 'off'). Drill lists come from admin_stat_users.

## Friction ledger (0092)
- `friction_items` (id, signature UNIQUE, kind [dup_day|dup_game|multi_draft|integrity], subject_user, round_ids uuid[], detail, status [open|cleared|needs_action|auto_resolved], reason, reviewed_by, reviewed_at, first_seen, last_seen). RLS on, no policy — definer-only.
- `sweep_friction(p_force bool)` — daily pg_cron agent (08:17 UTC) + admin force. Detects the four anomaly classes, upserts by signature, auto-resolves items no longer detected, and inserts ONE 'friction' notification per run with new items (push webhook delivers to admins). Throttled 20h via system_jobs('friction_sweep').
- `get_friction_items(p_status)` / `get_friction_rounds(p_id)` / `resolve_friction(p_id,p_status,p_reason,p_keep,p_soft_delete)` — is_admin. resolve soft-deletes all cluster rounds except p_keep when p_soft_delete.
- Detection: dup_day = same user+course+date with identical gross OR a stray in-progress partial beside a completed round; dup_game = >1 round per (user,game); multi_draft = >=2 in-progress drafts per user; integrity = final round where Σ hole strokes <> gross (>=18 holes).
- Push: app/api/push DEFAULT_DELIVERY.friction='push', titleFor 'Data integrity flag'.

## Flights (0093, Stage 1 one-off)
- `games.flight_mode` text ('off'|'oneoff'|'league'); `games.flights` jsonb ([{key,name,hi}] — hi = inclusive upper index bound, null = open top); `game_players.flight` text (assigned band key, null = unassigned). One-off flights computed client-side via lib/flights.ts (autoSplitFlights = even split by index; flightForIndex). Only offered for stroke/stableford. 'league' (season flights) is Stage 2. Segmented leaderboard display is Stage 1b.

- `admin_stat_users(p_stat,p_arg,p_date)` returns `(name, detail, tag, avatar_url)` as of 0108 (avatar_url added for the analytics drill sheet). America/New_York timezone set on the function.

### Migration 0122 — side contests (closest-to-pin / longest drive / straightest)
- **game_contests**: `id`, `game_id` (fk games cascade), `kind` (ctp|long_drive|straightest|custom), `label`, `holes` (int[] — hole numbers it applies to; CTP-all = every par-3), `unit` (ft_in|yards|ft_center), `better` (low=min wins | high=max wins), `created_by` (default auth.uid()), `created_at`.
- **game_contest_entries** (APPEND-ONLY log): `id`, `contest_id` (fk cascade), `hole`, `player_id` (uuid, null for guest), `guest_id` (fk group_guests cascade, null for member), `player_name` (denormalized), `value` (numeric canonical: ft_in→inches, yards→yards, ft_center→feet), `recorded_by` (default auth.uid()), `created_at`, `voided` (bool). Index (contest_id, hole). Never updated except `voided`; the leaderboard is computed (per-hole min/max over non-voided) in lib/contests.ts — order-independent so offline/out-of-order sync is conflict-free.
- RLS: SELECT for anyone who can see the game (`can_see_game(game_id)` = player in it, its creator, or an admin of its club). NO direct insert/update/delete — all writes via SECURITY DEFINER RPCs.
- RPCs (all `security definer`, `grant execute ... to authenticated`): `can_see_game(uuid)`, `is_game_organizer(uuid)` (game creator or active club admin); `create_game_contest(game,kind,label,holes,unit,better)→uuid` (organizer), `update_game_contest(contest,label,holes,unit,better)` (organizer), `delete_game_contest(contest)` (organizer, cascades entries); `log_contest_entry(contest,hole,player,guest,player_name,value)→uuid` (self-entry = any game member; for-others/guest = organizer or a scorer/marker in the game); `void_contest_entry(entry,bool)` (organizer or the entry's recorder).

### Migration 0123 — API hardening
- **ai_usage_daily** (`user_id`, `usage_date`, `operation_type`, `count`; pk all three) + **ai_usage_global** (`usage_date` pk, `count`). RLS on, no policies — written only by the SECURITY DEFINER `bump_ai_usage`.
- **bump_ai_usage(op, user_limit, global_limit) → jsonb** — atomic check-and-increment against `auth.uid()`; returns `{allowed, reason, used, limit}`. Replaces the old in-memory serverless counter for `/api/analyze-round`.
- **record_migration(text)** — execute REVOKED from public/anon/authenticated (owner/service role only); members can no longer falsify the migration ledger.

### Migration 0124 — course freshness cache
- **course_freshness** (course_id pk → favorite_courses; group_id, checked_at, api_data jsonb, diff jsonb, has_changes, status none|pending|dismissed|applied). RLS: authenticated read; writes via RPC only.
- **record_course_freshness(course_id, group_id, api_data, diff, has_changes)** — upserts the daily check; preserves an admin's dismissed/applied decision; notifies group admins when a change is newly detected.
- lib/course-diff.ts: **buildFreshnessDiff(stored, api)** (per-tee rating/slope + per-hole yardage diff) and **applyFreshness(stored, api, includeRatingSlope)** (fresh course to play the round with).

### Migration 0125 — course-freshness authorization (security review fixes)
- `course_freshness.status` now has a CHECK (none|pending|dismissed|applied).
- **record_course_freshness(course_id, api_data, diff, has_changes)** — p_group_id REMOVED; owning
  group derived server-side from favorite_courses; caller must be a member of that group.
- **set_course_freshness_status(course_id, status)** — now requires ADMIN of the owning group;
  status value validated. Old signatures dropped.

## Reproducible core RLS baseline (177.25+)

The 12 legacy core tables (`profiles`, `rounds`, `holes`, `games`, `game_players`, `groups`, `group_members`, `group_invites`, `group_courses`, `favorite_courses`, `notifications`, `activity_log`) are no longer documented-only security state. The authoritative 2026-08-14 Production export is source-controlled and reconstructed by:

- `0136_core_rls_helpers.sql` — exact Production definitions for the six SECURITY DEFINER helper predicates used by core policies.
- `0137_core_rls_baseline.sql` — RLS enabled/NO FORCE state, 60 Production policy definitions, and the exported `anon`/`authenticated` table grant set.
- `ci/core_rls_helpers_production_baseline.json` / `ci/core_rls_production_baseline.json` — machine-readable evidence baselines.
- `ci/test_fresh_db_rebuild.sh` — disposable fresh-Supabase migration-chain reconstruction used by required CI.

The baseline intentionally reproduces current Production behavior. Any later privilege minimization (for example changing broad table grants) is a separate security behavior change and must be tested independently rather than hidden inside the reconstruction migration.


## 212.77 candidate — agreed audit follow-up

212.77 is deployed per user confirmation on November 1, 2026: target-club settlement membership; ended-card clearing restriction; public manual-handicap source/notice; report identity/current readable profile names. Historical names and published reports are preserved. The user confirmed CI and staging tests, skipped manual name testing and deferred public-link testing. The original RELEASE_VERIFICATION_212.77.md records its earlier candidate evidence.


## 212.78 candidate — missing-handicap comparison

Manual course handicap is authoritative for differential comparisons via a game-specific equivalent index using the saved course par, tee rating and slope. Without an entered manual value, use a real recorded game-row index (including explicit0); missing is unavailable, never scratch. No profile writes, stored round changes or 9-hole comparison expansion. See RELEASE_VERIFICATION_212.78.md. Application deployment remains pending; this is a new fix beyond 212.77.

## 212.104 / 0234 — daily stale maintenance

- `games.last_score_change_at`, `games.stale_review_notified_at`, `rounds.last_score_change_at`: server-owned timestamps; triggers observe actual scoring and eligibility changes. Browser writes cannot spoof maintenance timing or backdate game creation.
- `stale_game_job_runs`: RLS enabled, system-admin SELECT only for authenticated clients; records daily outcome counts, bounded game-ID/SQLSTATE details and 90-day history.
- `run_daily_stale_games(timestamptz)`: server-only daily runner, game lock 163 and global job lock; legacy sweep helpers lose browser execution grants. Existing posting, primary-device, reset and RLS rules remain in force.
- One named pg_cron job (`bnn-daily-stale-games`) computes its next 4 a.m. Eastern schedule across DST without changing global cron timezone.
- `get_ops_metrics` and `admin_stale_games` reuse the same card classification used by the worker. Test clubs and future games are excluded; financial, contest and posted-history dependencies block automatic deletion.

## 0264 — tee time changes (212.198)
`tee_times_label(text[])`, `tee_time_group_of(tee, user)` (internal helpers), `notify_tee_change()` + trigger `trg_notify_tee_change` (AFTER UPDATE OF play_date, tee_off_times, course, status on `tee_times`) → notification type `tee_change`. `tee_new_message` and `send_tee_reminders` read times in the order entered; the day-of reminder gives the player's own group and time. No table, policy or grant changes.

## 0265 — a Ryder Cup ends, and replace a player (212.199)
`competitions.final_signature` (the result last told to the players; `past` = it had already ended when 0265 ran) and `final_announced_at`. `refresh_cup_status(cup)` (internal) sets `competitions.status` to complete when the schedule is locked and every session's game has ended, and back to active when that stops being true; `cup_status_follows()` + triggers `cup_status_follows_game` (games.status), `cup_status_follows_session` (competition_sessions), `cup_status_follows_schedule` (competitions.schedule_status) call it. `announce_cup_final(cup, signature, final, updated)` (service role only) claims a result once and inserts the `cup_final` notifications. `replace_game_player(game, player_row, member)` (authenticated; the game's organizer only, before the first score, a member of the same Cup team or club) changes the row in place, its pairings and foursomes, and both answers on the tee time. No table, policy or grant changes on existing objects.

## 0266 — the matchups decide a Cup session's matches (212.200)
`competition_session_pairings.row_count` (how many matchups the captains keep; null = as many as the field makes) and `competition_sessions.matches_before_game` (the count before its game changed it; put back when the game is removed from the session). `remove_session_match(session, n, rows)` and `set_session_match_rows(session, rows)` (authenticated; organizer or captain, before the session has a game). Internal: `apply_session_matches` (the one writer of a changed count, always logged in `competition_schedule_events`), triggers `session_matches_follow_pairings`, `a0_session_count_after_game_deleted`, `z9_session_count_adjusted_off`. `guard_locked_competition_schedule` lets a count change through only from those functions, in either direction; `set_session_actual_matches` refuses to raise a locked session's count once its game has a score.

## 0267 — the waitlist, and details on the public pages (212.206)
`tee_time_field(tee)` (internal, no grants) → user_id, place, waitlisted, wait_no: the one answer to who is playing and who waits (In, by signup_order, 1 spot + 1 per guest, up to `tee_times.max_spots`). Used by `set_session_pairings`, `set_session_play_along`, `confirm_session_pairings`, `set_tee_time_captain`, `send_tee_reminders`, `get_live_competition` (`field` = playing only, `waitlisted` = a count). `get_live_scorecard` adds `as_of` and `groups` [{tee_group, last_score_at}]; `get_live_lineup` adds `tee_off_times`, `team_score_mode`, `skins_mode`, `stroke_basis`, `lowdown_*`. No table changes. The same rule for the screens: lib/tee-field.ts.
