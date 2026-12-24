"""212.161 — the staging mirror's safety contract (structural; the behaviour is rehearsed by
ci/test_mirror_staging_local.sh). Fails if any of the things that keep production out of the mirror's reach,
or the mirror out of the staging-integration job's way, is edited out."""
from pathlib import Path
import re, sys
ROOT = Path(__file__).resolve().parent.parent
wf = (ROOT / '.github/workflows/mirror-staging.yml').read_text(encoding='utf-8')
bk = (ROOT / '.github/workflows/backup-production.yml').read_text(encoding='utf-8')
ci = (ROOT / '.github/workflows/ci.yml').read_text(encoding='utf-8')
sh = (ROOT / 'ci/mirror_staging.sh').read_text(encoding='utf-8')
si = (ROOT / '.github/workflows/staging-integration.yml').read_text(encoding='utf-8')

def _no_dup_keys(path):
    import yaml
    class Strict(yaml.SafeLoader):
        pass
    def construct_mapping(loader, node):
        seen = {}
        for k, v in node.value:
            key = loader.construct_object(k)
            if key in seen:
                raise ValueError(f'{path.name}: duplicate key {key!r} at line {k.start_mark.line + 1}')
            seen[key] = loader.construct_object(v, deep=True)
        return seen
    Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, construct_mapping)
    try:
        yaml.load(path.read_text(encoding='utf-8'), Loader=Strict)
        return True
    except ValueError as e:
        print(f'  {e}')
        return False
PROD_REF = 'epmbsmykyrnoiccwnoxq'
checks = [
    ('mirror never receives the production database URL', 'BNN_PRODUCTION_DB_URL' not in wf),
    ('mirror refuses a staging URL carrying the production project ref', f'*{PROD_REF}*' in wf and '*"$PRODUCTION_REF"*)' in sh and f':-{PROD_REF}' in sh),
    ('mirror insists on a session-pooler URL', '*pooler.supabase.com:5432/*' in wf and '*pooler.supabase.com:5432/*' in sh),
    ('mirror runs on the production environment (where the secrets are)', 'environment: production' in wf),
    ('mirror is triggered by a successful backup, and by hand', 'workflows: [backup-production]' in wf and "workflow_run.conclusion == 'success'" in wf and 'workflow_dispatch' in wf),
    ('mirror, CI staging-integration and the manual integration workflow share ONE concurrency group', wf.count('group: bnn-staging-integration') == 1 and ci.count('group: bnn-staging-integration') == 1 and 'group: bnn-staging-integration' in si),
    ('no workflow declares concurrency twice in one mapping (GitHub rejects the file; PyYAML keeps the last)', all(_no_dup_keys(ROOT / '.github/workflows' / f) for f in ['ci.yml', 'mirror-staging.yml', 'backup-production.yml', 'staging-integration.yml'])),
    ('mirror follows only the SCHEDULED backup, or a manual run', "github.event.workflow_run.event == 'schedule'" in wf),
    ('mirror uses the Postgres 17 client (a 16 pg_restore cannot read a 17 dump)', '/usr/lib/postgresql/17/bin" >> "$GITHUB_PATH"' in wf and "grep ' 17\\.'" in wf),
    ('mirror refuses a backup without the auth export before touching staging', 'has no auth export' in wf and 'auth export not found' in sh and sh.index('auth export not found') < sh.index('# ---------------------------------------------------------------- 2.')),
    ('mirror validates the dump and the auth tar before touching staging', sh.index('pg_restore --list "$DUMP" > "$WORK/toc.full"') < sh.index('# ---------------------------------------------------------------- 2.')),
    ('webhook triggers are kept OUT of the restore list, not merely dropped after', "supabase_functions\\.http_request\\(" in sh and 'grep -v -F -f "$WORK/hooks.txt"' in sh),
    ('filtered webhook names are unquoted and their removal from the list is verified before the restore', "s/\"//g' > \"$WORK/hooks.txt\"" in sh and 'left the restore list' in sh and 'still references supabase_functions' in sh),
    ('the hook gate runs first thing after the restore', sh.index('webhook trigger(s) present on staging after the restore') < sh.index('\nsql -f "$WORK/defaults-grant.sql"')),
    ('an exit handler drops leftover hooks and replays the default privileges', 'trap on_exit EXIT' in sh and 'drop_hooks' in sh and 'DEFAULTS_REVOKED' in sh),
    ('no restored public function may make HTTP calls', "p.prosrc ilike '%net.http%'" in sh),
    ('restore failures print error lines only (no "Command was:" with a secret or a member row)', "grep '^pg_restore: error' \"$WORK/restore.log\"" in sh and 'cat "$WORK/restore.log"' not in sh),
    ('mirror empties push_subscriptions', 'truncate table public.push_subscriptions' in sh),
    ('mirror applies only the migrations above the ledger, each must record itself', 'did not record itself' in sh and '-gt "$ledger_max"' in sh),
    ('mirror runs the invariants and fails on FAIL', 'backup_invariants.sql' in sh and 'invariants FAIL on the mirrored data' in sh),
    ('mirror restores the dump with its grants, minus DEFAULT ACL and the schema itself', "' DEFAULT ACL '" in sh and "' SCHEMA - public '" in sh and '--no-privileges' not in sh.split('# ---------------------------------------------------------------- 4. restore')[1].split('# ---------------------------------------------------------------- 5.')[0]),
    ('mirror takes the default privileges away for the restore and puts them back', 'defaults-revoke.sql' in sh and 'defaults-grant.sql' in sh and 'default privileges did not come back as noted' in sh),
    ('backup dumps grants (the mirror needs them) and the scratch restore skips them', re.search(r'pg_dump "\$DB_URL" --format=custom --no-owner --schema=public', bk) is not None and '--no-privileges' not in bk.split('pg_dump "$DB_URL"')[1].split('\n')[0] and re.search(r'pg_restore --dbname "\$SCRATCH_URL" --no-owner --no-privileges', bk) is not None),
    ('backup exports auth users after the dump and uploads every .gpg', bk.index('name: Dump the public schema') < bk.index('name: Export auth users') < bk.index('name: Encrypt the dump') and 'path: upload/*.gpg' in bk),
    ('the workflow only reads what mirror_staging.sh needs (secrets stay out of the script args)', 'bash ci/mirror_staging.sh' in wf and 'STAGING_DB_URL: ${{ secrets.BNN_STAGING_DB_URL }}' in wf),
]
rp = (ROOT / '.github/workflows/restore-production.yml').read_text(encoding='utf-8')
rr = (ROOT / '.github/workflows/restore-rows.yml').read_text(encoding='utf-8')
rs = (ROOT / 'ci/restore_rows.sh').read_text(encoding='utf-8')
checks += [
    ('restore workflows exist only as manual runs from main', all('workflow_dispatch' in w and "github.ref == 'refs/heads/main'" in w and 'schedule:' not in w and 'workflow_run:' not in w for w in (rp, rr))),
    ('restore-production demands the typed phrase with the date, twice-typed', '[ "$CONFIRM" = "RESTORE PRODUCTION $WANT" ]' in rp and 'RESTORE_CONFIRM: ${{ github.event.inputs.confirm }}' in rp),
    ('restore-production takes a pre-restore backup and uploads it before touching production', rp.index('name: Fresh backup of what is about to be replaced') < rp.index('name: Restore production from the backup') and 'bnn-production-prerestore-' in rp),
    ('the script in production mode needs the phrase, keeps the hooks, never deletes auth users', '[ "${RESTORE_CONFIRM:-}" = "RESTORE PRODUCTION $BACKUP_DATE" ]' in sh and 'restored as production\'s own' in sh and 'users who joined after the backup are kept' in sh),
    ('the script in staging mode still refuses the production ref', 'STAGING_DB_URL contains the PRODUCTION project ref' in sh),
    ('restore-rows: production needs the phrase, the id is validated, triggers are re-enabled and checked', '[ "$CONFIRM" = "RESTORE PRODUCTION $WANT" ]' in rr and "grep -Eq '^[A-Za-z0-9-]{1,36}$'" in rs and 'enable trigger user' in rs and 'still has disabled triggers' in rs),
    ('restore-rows writes nothing on a dry run', '[ "$APPLY" = 1 ] || { say "dry run — nothing written"; exit 0; }' in rs),
    ('every workflow parses without duplicate keys', all(_no_dup_keys(ROOT / '.github/workflows' / f) for f in ['restore-production.yml', 'restore-rows.yml'])),
]
bad = [name for name, ok in checks if not ok]
if bad:
    print('mirror contract: FAIL\n  ' + '\n  '.join(bad)); sys.exit(1)
print(f'mirror contract: PASS ({len(checks)} checks)')
