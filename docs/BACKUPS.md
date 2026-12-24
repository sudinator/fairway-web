# Backups (212.156) and the staging mirror (212.161)

Supabase's free plan takes no backups of the production database (owner confirmed, Dec 23 2026). Since 212.156
the repository takes its own: the `backup-production` GitHub workflow, every night at 3:13 a.m. Eastern in winter / 4:13 in summer (08:13 UTC)
and on demand.

## What one run does
1. `pg_dump` of the `public` schema from production, through Supabase's session pooler (GitHub's runners have no
   IPv6; the direct database address is IPv6-only; the pooler is Supabase's free IPv4 route). Production is only
   ever **read**. Nothing in the workflow writes to it.
2. Encrypts the dump with AES-256 (`gpg --symmetric`) using the `BNN_BACKUP_PASSPHRASE` secret, then stores only the
   encrypted file as a workflow artifact, `bnn-production-backup-YYYY-MM-DD` (a `.dump.gpg`, and since 212.161 a
   `.auth.tar.gpg` holding `auth.users` and `auth.identities` for the staging mirror), kept **90 days**. Under
   a megabyte. Without the passphrase the artifact is noise — so anyone who can download it (see below) still cannot
   read members' data. (212.159)
3. Decrypts the artifact copy with the same secret, restores it into a throwaway Postgres 17 on the runner and runs
   `ci/backup_invariants.sql` on the copy — a backup that has never been restored is a hope, not a backup, and a
   passphrase that has never opened one is the same. Every night proves both. FAIL-level checks (orphan holes, duplicate holes,
   impossible strokes, unknown statuses…) turn the run red; WARN-level checks are listed only.
4. Reads the last 24 hours of `cron.job_run_details` on production (`ci/backup_cron_health.sql`) and lists any
   failed scheduled job — Season Wrapped, club reports, reminders, purges — in the run summary. Until this, a
   failed job's only symptom was its absence.

A red run is emailed by GitHub to the person who last changed the workflow's schedule line (that is the owner, who commits every drop), provided their GitHub notification settings include failed Actions runs — worth checking once in GitHub → Settings → Notifications → Actions.

## Where to look
GitHub → the repo → **Actions** → **backup-production**. Each run's page has a summary (dump size, restore result,
the invariant table, the scheduled-job table) and, at the bottom, the artifact to download.

## Taking a backup now
Actions → backup-production → **Run workflow** → type a reason (e.g. "before migration 0251") → Run. Do this before
any deploy that carries a migration or a data-repair script: that is the most likely way data gets damaged, and a
five-minute-old backup makes it a five-minute recovery.

## Opening a backup by hand
Download the artifact from the run's page (a zip holding `bnn-production-YYYY-MM-DD.dump.gpg`). On any computer with
GnuPG (`gpg` — on a Mac `brew install gnupg`, on Windows Gpg4win): `gpg --decrypt --output bnn.dump bnn-production-YYYY-MM-DD.dump.gpg`
and type the passphrase from the password manager. `bnn.dump` is then a normal `pg_restore` file.

## Restoring
A restore replaces the whole database with the state at the time of the backup — anything scored after that
moment is gone — so it is a disaster-recovery act, not an undo. Rule (owner, Dec 23 2026): no production-restore
button. 212.161 mirrors each night's backup into **staging**, so "what did the data look like last night?" is
answered by opening the staging app; a production restore is done with the developer on the line, from a backup
that has been looked at on staging first, after taking a fresh backup of what is about to be overwritten.

## The staging mirror (212.161)
Every night, right after a successful backup, the `mirror-staging` workflow makes the **staging** database a copy
of production (owner's design, Dec 23 2026: "staging gets overwritten nightly with production data"). Also on demand:
Actions → mirror-staging → Run workflow. One run:
1. downloads that backup's artifact and decrypts it with the same passphrase;
2. empties staging's `public` schema (its own tables, functions and types; extensions and every other schema stay);
3. merges production's `auth.users` / `auth.identities` into staging's — upsert by id, users production no longer
   has are removed — so every member's Google login maps to the **same user id** on both projects (the first
   time, anyone whose staging id differed is signed out of staging once; their Google identity signs them back in);
4. restores the dump with production's exact grants (Supabase's default privileges are taken away for the restore
   and put back after, so a function production revoked stays revoked on staging) — **without** the Database
   Webhook triggers the dump carries: they are filtered out of the restore list, never created on staging, because
   one would call production's `/api/push` with production's secret (staging's own scheduled jobs insert into the
   tables they watch). If the run dies part-way an exit handler drops any such trigger and puts the default
   privileges back, and says so in the summary;
5. proves no webhook trigger and no HTTP-calling function exists, re-adds the realtime tables, empties
   `push_subscriptions`, stamps the schema comment with the backup date;
6. applies the migrations the **staging branch** has that production does not, in order, each inside its own
   transaction, and checks each recorded itself in `schema_migrations` — the nightly rehearsal of the next
   production deploy, on real data. A migration that fails here fails the run, before it can fail on production;
7. runs `ci/backup_invariants.sql` on the result.
The summary lists row counts before and after, what was merged and dropped, which pending migrations ran, and the
invariant table. The workflow never holds a production URL; a staging URL carrying the production project ref is
refused before anything runs (`ci/check_mirror_contract.py` keeps those lines in place).

What this means day to day:
- **Staging holds real member data** from the first run on. It always had the same access rules; the staging
  Vercel preview is the only app that talks to it. Staging is not a place to keep anything: whatever is created
  there is gone at the next mirror (about 3:45 a.m. Eastern).
- **The App Testing club is on staging** (it is production's), with the owner's account in it.
- **Migrations on staging:** the mirror applies the staging branch's pending migrations itself. After pushing a
  migration to `staging`, either run it by hand in the SQL editor as before (the next mirror will find it in the
  ledger and skip it) or wait for the next mirror and read the run summary. Either way the ledger is the truth.
- **A failed mirror** (red run, email from GitHub) leaves staging empty or half-built until the next successful one:
  Actions → mirror-staging → Run workflow to retry once the cause is fixed. Production is never touched.
- The `staging-integration` CI job, the manual integration workflow and the mirror share one lock
  (`bnn-staging-integration`), so none of them overlaps another; one waits. GitHub keeps one waiting run per lock,
  so two pull-request runs queued behind a mirror show one as "cancelled" — re-run it.
- The mirror follows the **scheduled** backup only. An on-demand backup ("before migration 0251", mid-afternoon)
  does not wipe staging while someone may be using it; Run workflow on mirror-staging does, deliberately.
- A backup taken before 212.161 has no auth export and is refused before staging is touched (every table that
  points at `auth.users` needs production's user ids).
- Rehearsal: `ci/test_mirror_staging_local.sh` runs the real script against two local databases and checks row
  counts, grants, the webhook drop, the auth merge and the pending-migration path (positive and negative).

## Secrets
`BNN_BACKUP_PASSPHRASE`, on the repository's `production` environment: a long random passphrase generated in and kept by
the owner's password manager (added Dec 23 2026). **Losing it makes every backup unreadable** — a worse disaster than the
ones backups protect against — so it lives in the password manager first and GitHub second. The workflow refuses to run
without it rather than ever uploading an unencrypted dump. Changing it only affects backups taken after the change;
older artifacts need the passphrase they were made with.

`BNN_PRODUCTION_DB_URL`, on the repository's `production` environment: the **Session pooler** connection string
from Supabase → Connect (host `*.pooler.supabase.com`, port 5432, user `postgres.<project ref>`) with the database
password in place of `[YOUR-DATABASE-PASSWORD]`. A password containing `@ # / % :` or spaces must be percent-encoded.
Resetting the database password does not affect the app (it uses the service-role key); it only invalidates
this secret, which then needs updating.

`BNN_STAGING_DB_URL`, on the same `production` environment (one job can use one environment, and the mirror needs
the passphrase too): the **staging** project's Session pooler string with the staging database password in it
(owner added it Dec 24 2026). Its user is `postgres.<staging ref>`; the mirror refuses to run if the string carries
the production ref. Worth setting once: Settings → Environments → production → Deployment branches → **Selected
branches: main** — then a changed workflow file on any other branch cannot read these secrets.

## Who can read the backups
A backup holds every member's profile: name, email, GHIN number, phone; since 212.161 also `auth.users` and
`auth.identities` (Google profile details), and the trigger definitions carry the push webhook's secret. Workflow artifacts can be downloaded by
anyone with read access to the repository (and by any token with `actions:read`); since 212.159 they are encrypted,
so downloading one reveals nothing without the passphrase. The one plain artifact (the first backup, Dec 23 2026, taken
before 212.159) is to be deleted by the owner from its run page once the first encrypted run is green. The passphrase itself is readable only by a workflow
run on the `production` environment — i.e. by whoever can change the workflow file and merge it to `main`.

## Known limits
- Nightly, not point-in-time: at most one day of games can be lost. Take an on-demand backup before anything risky.
- The dump restores *data and definitions*, not Supabase's surroundings: scheduled jobs (`cron.job`) are not in it
  and would need re-creating from the migrations on a new project; `storage` (no files are stored today) is not
  covered. Since 212.161 the dump carries production's grants (the staging mirror restores them; the nightly
  scratch restore ignores them).
- Restoring into the same project is the only rehearsed path; a brand-new project also needs the pre-0001
  prerequisite (`citext` in `public`) and the auth re-mapping noted below.
- `public` schema in the dump; `auth.users` and `auth.identities` as a separate export in the same artifact
  (212.161), so user ids can be put back. Restoring into the *same* project
  is fine: its `auth.users` rows are untouched and every profile still matches its sign-in. If the whole project
  were lost, the auth export puts the same user ids into a new project the way the staging mirror does.
- The invariants say whether the data is coherent, not whether a 5 should have been a 4.
