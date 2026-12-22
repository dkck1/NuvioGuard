#!/usr/bin/env python3
"""Domain evidence policy. Offline. Used by build.py (filter) and check_release.py (gate).

Hosts whose status is hold, deny or trial must never be a network permission in any
shipped file. Plain strings inside upstream provider code are not permissions (the
guard still rejects requests to unapproved hosts); they are reported, not failed.
"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BLOCKING = ('hold', 'deny', 'trial')
PERMISSION_KEYS = ('hosts', 'postHosts', 'playbackHosts', 'playbackHostSuffixes', 'hostSuffixes')


def load_evidence(path=None):
    p = Path(path) if path else ROOT / 'data' / 'domain-evidence.json'
    data = json.loads(p.read_text(encoding='utf-8'))
    seen = set()
    for row in data['domains']:
        d = row['domain'].lower()
        if d in seen:
            raise ValueError('duplicate domain in evidence file: ' + d)
        seen.add(d)
        if row['status'] not in ('approved',) + BLOCKING:
            raise ValueError('bad status for ' + d)
        if not row.get('reasons'):
            raise ValueError('missing reasons for ' + d)
    return data


def blocked_domains(data=None):
    data = data or load_evidence()
    return {r['domain'].lower() for r in data['domains'] if r['status'] in BLOCKING}


def matches(host, bad):
    """True when host is bad itself or a subdomain of bad (label boundary, not substring)."""
    host = host.lower().rstrip('.')
    return host == bad or host.endswith('.' + bad)


def is_blocked(host, blocked):
    return any(matches(host, b) for b in blocked)


def permission_violations(spec, blocked):
    """Return (key, host, domain) triples for permissions that grant a blocked domain.
    A suffix permission also violates when it would cover a blocked subdomain."""
    out = []
    for key in PERMISSION_KEYS:
        for h in spec.get(key, []) or []:
            h = str(h).lower().lstrip('.')
            for b in blocked:
                if matches(h, b) or (key.endswith('Suffixes') and matches(b, h)):
                    out.append((key, h, b))
    return out


def iter_specs(text):
    """Yield every embedded spec object from a generated provider file."""
    dec = json.JSONDecoder()
    for m in re.finditer(r'\{spec:', text):
        try:
            obj, _ = dec.raw_decode(text, m.end())
            yield obj
        except ValueError:
            continue


def validate_release_tree(root=ROOT, data=None):
    """Return a list of problem strings; empty means the tree grants no blocked domain."""
    root = Path(root)
    blocked = blocked_domains(data)
    problems = []
    for sub in ('providers', 'individual', 'experimental'):
        d = root / sub
        if not d.is_dir():
            continue
        for p in sorted(d.rglob('*.js')):
            for spec in iter_specs(p.read_text(encoding='utf-8', errors='ignore')):
                for key, host, bad in permission_violations(spec, blocked):
                    problems.append(f'{p.relative_to(root)}: {spec.get("id")} {key} grants blocked domain {bad}')
    cat = root / 'docs' / 'source-catalog.json'
    if cat.is_file():
        for item in json.loads(cat.read_text(encoding='utf-8')):
            for key, host, bad in permission_violations(item['spec'], blocked):
                problems.append(f'docs/source-catalog.json: {item["spec"]["id"]} {key} grants blocked domain {bad}')
    return problems


def code_mentions(root=ROOT, data=None):
    """Informational: count of blocked domains appearing as plain strings in shipped JS."""
    root = Path(root)
    blocked = blocked_domains(data)
    n = {}
    for p in (root / 'providers').glob('*.js'):
        t = p.read_text(encoding='utf-8', errors='ignore').lower()
        for b in blocked:
            if b in t:
                n[b] = n.get(b, 0) + 1
    return n


if __name__ == '__main__':
    probs = validate_release_tree()
    for x in probs:
        print(x)
    print('FAIL' if probs else 'PASS', len(probs), 'violations')
    raise SystemExit(1 if probs else 0)
