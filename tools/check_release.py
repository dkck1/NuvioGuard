#!/usr/bin/env python3
"""Offline release structure/provenance checks; no provider code execution."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))

def check(condition, msg):
    if not condition:
        raise SystemExit('FAILED: ' + msg)

catalog = read('docs/source-catalog.json')
q = read('src/quarantine.json')
ids = [x['spec']['id'] for x in catalog]
check(len(ids) == len(set(ids)), 'duplicate source IDs')
check(set(q).issubset(ids), 'quarantine references unknown sources')
for x in catalog:
    p = (ROOT / x['source']).resolve()
    check(p.is_file() and (ROOT / 'upstream').resolve() in p.parents, 'invalid source path')
    check(hashlib.sha256(p.read_text(encoding='utf-8').encode()).hexdigest() == x['sha256'], 'source hash mismatch: ' + str(p.relative_to(ROOT)))
    check(bool(x['license'] and x['commit'] and x['upstream']), 'missing provenance')

manifests = ['manifest.json', 'manifest-coverage.json', 'manifest-individual.json', 'manifest-experimental.json']
files = set()
for name in manifests:
    m = read(name)
    people = m['scrapers']
    check(len({x['id'] for x in people}) == len(people), 'duplicate manifest id: ' + name)
    enabled = [x for x in people if x['enabled']]
    grouped = name in manifests[:2]
    check(len(enabled) == (1 if grouped else 0), 'unexpected enabled entries: ' + name)
    if grouped:
        check(enabled[0]['id'].endswith('-core'), 'wrong default provider: ' + name)
    for x in people:
        p = (ROOT / x['filename']).resolve()
        check(p.is_file() and (ROOT / 'providers').resolve() in p.parents, 'missing or unsafe provider path')
        check(x['version'] == m['version'], 'version mismatch')
        files.add(p)
individual_items = read(manifests[2])['scrapers']
mixed_items = [x for x in individual_items if x['id'] == 'ng-mixed-best']
check(len(mixed_items) <= 1 and all(not x['enabled'] for x in mixed_items), 'mixed pack must be unique and disabled')
regular = {x['id'].removeprefix('ng-individual-') for x in individual_items if x['id'] != 'ng-mixed-best'}
experimental = {x['id'].removeprefix('ng-individual-') for x in read(manifests[3])['scrapers']}
public = {x['spec']['id'] for x in catalog if x['spec']['repo'] != 'aio-local'}
check(regular.isdisjoint(experimental), 'regular and experimental overlap')
check(regular | experimental == public, 'manifest membership differs from public catalog')
check(experimental == set(q) & public, 'quarantine mismatch')
check(not any(p.name.startswith('local-only-') for p in files), 'local-only import included in public manifest')
for directory, legacy in zip(('individual', 'experimental'), manifests[2:]):
    alias = read(f'{directory}/manifest.json')
    original = read(legacy)
    original['scrapers'] = [dict(item, filename='../' + item['filename']) for item in original['scrapers']]
    check(alias == original, f'{directory} manifest differs from {legacy}')
import sys
sys.path.insert(0, str(ROOT / 'tools'))
import domain_policy
domain_problems = domain_policy.validate_release_tree(ROOT)
check(not domain_problems, 'blocked domain granted as a permission: ' + '; '.join(domain_problems[:5]))
print(f'PASS: {len(catalog)} sources, {len(regular)} regular, {len(experimental)} experimental, {len(files)} public generated files, {len(manifests) + 2} manifests; provenance and membership verified.')
