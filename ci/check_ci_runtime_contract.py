from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
workflows=ROOT/'.github/workflows'
node_workflows=['ci.yml','staging-integration.yml','external-api-contracts.yml']
errors=[]
for name in node_workflows:
    text=(workflows/name).read_text(encoding='utf-8')
    if "node-version-file: '.nvmrc'" not in text:
        errors.append(f'{name}: setup-node must use .nvmrc')
    if 'node-version:' in text:
        errors.append(f'{name}: hard-coded node-version remains')
rob=(workflows/'robustness.yml').read_text(encoding='utf-8')
if 'Types, tests, build' in rob or 'npm test' in rob or 'npm run build' in rob:
    errors.append('robustness.yml: duplicate full app CI still present; CI / verify is the single app build gate')
ci=(workflows/'ci.yml').read_text(encoding='utf-8')
production_job=ci.split('production-migration-parity:',1)[-1]
if "if: github.event_name == 'push' && github.ref == 'refs/heads/main'" not in production_job:
    errors.append('ci.yml: Production migration parity must run only on trusted push-to-main code')
if "github.event_name == 'pull_request'" in production_job.split('runs-on:',1)[0]:
    errors.append('ci.yml: Production credentials are reachable from pull-request-controlled code')
rob_text=(workflows/'robustness.yml').read_text(encoding='utf-8')
if 'SUPABASE_DB_URL' in rob_text or 'schema-check.sh' in rob_text:
    errors.append('robustness.yml: all-branch workflow must not receive Production database credentials')
prod_schema=(workflows/'production-schema-guard.yml').read_text(encoding='utf-8')
if 'branches: [main]' not in prod_schema or 'pull_request:' in prod_schema or 'workflow_dispatch:' in prod_schema:
    errors.append('production-schema-guard.yml: live Production schema checks must be trusted main push/schedule only')
if 'environment: production' not in prod_schema or 'secrets.BNN_PRODUCTION_DB_URL' not in prod_schema or 'SUPABASE_DB_URL' in prod_schema:
    errors.append('production-schema-guard.yml: expected protected Production environment and database URL')
if (ROOT/'.nvmrc').read_text().strip() != '26':
    errors.append('.nvmrc: expected pinned major 26')
import json
pkg=json.loads((ROOT/'package.json').read_text(encoding='utf-8'))
if pkg.get('engines',{}).get('node') != '26.x':
    errors.append('package.json: engines.node must be exactly 26.x so Vercel and CI use the same major')
lock=json.loads((ROOT/'package-lock.json').read_text(encoding='utf-8'))
if lock.get('packages',{}).get('',{}).get('engines',{}).get('node') != '26.x':
    errors.append('package-lock.json: root engines.node must match package.json (26.x)')
if errors:
    print('CI runtime contract: FAIL')
    for e in errors: print(' -',e)
    raise SystemExit(1)
print('CI runtime contract: PASS (Node 26 pinned in .nvmrc + package engines; duplicate app build removed)')
