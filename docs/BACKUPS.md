# Backups (212.156)

Supabase's free plan takes no backups of the production database (owner confirmed, Dec 23 2026). Since 212.156
the repository takes its own: the `backup-production` GitHub workflow, every night at 3:13 a.m. Eastern in winter / 4:13 in summer (08:13 UTC)
and on demand.

## What one run does
1. `pg_dump` of the `public` schema from production, through Supabase's session pooler (GitHub's runners have no
   IPv6; the direct database address is IPv6-only; the pooler is Supabase's free IPv4 route). Production is only
   ever **read**. Nothing in the workflow writes to it.
2. Encrypts the dump with AES-256 (`gpg --symmetric`) using the `BNN_BACKUP_PASSPHRASE` secret, then stores only the
   encrypted file as a workflow artifact, `bnn-production-backup-YYYY-MM-DD` (a `.dump.gpg`), kept **90 days**. Under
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
button. 212.157 mirrors each night's backup into **staging**, so "what did the data look like last night?" is
answered by opening the staging app; a production restore is done with the developer on the line, from a backup
that has been looked at on staging first, after taking a fresh backup of what is about to be overwritten.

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

## Who can read the backups
A backup holds every member's profile: name, email, GHIN number, phone. Workflow artifacts can be downloaded by
anyone with read access to the repository (and by any token with `actions:read`); since 212.159 they are encrypted,
so downloading one reveals nothing without the passphrase. The one plain artifact (the first backup, Dec 23 2026, taken
before 212.159) is to be deleted by the owner from its run page once the first encrypted run is green. The passphrase itself is readable only by a workflow
run on the `production` environment — i.e. by whoever can change the workflow file and merge it to `main`.

## Known limits
- Nightly, not point-in-time: at most one day of games can be lost. Take an on-demand backup before anything risky.
- The dump restores *data and definitions*, not Supabase's surroundings: scheduled jobs (`cron.job`) are not in it
  and would need re-creating from the migrations on a new project; grants come from Supabase's defaults, not the
  dump (`--no-privileges`); `storage` (no files are stored today) is not covered.
- Restoring into the same project is the only rehearsed path; a brand-new project also needs the pre-0001
  prerequisite (`citext` in `public`) and the auth re-mapping noted below.
- `public` schema only. Supabase's `auth` schema (sign-ins) is not in the dump. Restoring into the *same* project
  is fine: its `auth.users` rows are untouched and every profile still matches its sign-in. If the whole project
  were lost, a new project's sign-ins would get new ids and the profiles would need re-mapping by email — a
  developer job of an hour or two, not a data loss. 212.157 adds the `auth` schema to the dump for the staging mirror.
- The invariants say whether the data is coherent, not whether a 5 should have been a 4.
