import json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import domain_policy as dp

EV = {'domains': [
    {'domain': 'bad.example', 'status': 'hold', 'reasons': ['x']},
    {'domain': 'ok.example', 'status': 'approved', 'reasons': ['x']},
]}


class DomainPolicy(unittest.TestCase):
    def test_label_boundary(self):
        self.assertTrue(dp.matches('bad.example', 'bad.example'))
        self.assertTrue(dp.matches('A.Bad.Example', 'bad.example'))
        self.assertFalse(dp.matches('notbad.example', 'bad.example'))
        self.assertFalse(dp.matches('bad.example.evil.test', 'bad.example'))

    def test_only_blocking_statuses(self):
        self.assertEqual(dp.blocked_domains(EV), {'bad.example'})

    def test_suffix_permission_covering_blocked_host(self):
        v = dp.permission_violations({'hostSuffixes': ['example']}, {'bad.example'})
        self.assertEqual(len(v), 1)
        self.assertEqual(dp.permission_violations({'hosts': ['ok.example']}, {'bad.example'}), [])

    def test_tree_scan_ignores_plain_code_strings_but_flags_permissions(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / 'providers').mkdir()
            spec = json.dumps({'id': 'p', 'hosts': ['ok.example', 'x.bad.example']})
            (root / 'providers' / 'a.js').write_text('const entries=[{spec:' + spec + ',factory:1}]; var s="bad.example";')
            problems = dp.validate_release_tree(root, EV)
            self.assertEqual(len(problems), 1)
            self.assertIn('hosts', problems[0])
            spec2 = json.dumps({'id': 'q', 'hosts': ['ok.example']})
            (root / 'providers' / 'a.js').write_text('const entries=[{spec:' + spec2 + ',factory:1}]; var s="bad.example";')
            self.assertEqual(dp.validate_release_tree(root, EV), [])

    def test_relays_are_denied(self):
        blocked = dp.blocked_domains()
        for relay in ('r.jina.ai', 'api.allorigins.win', 'corsproxy.io'):
            self.assertIn(relay, blocked)

    def test_real_evidence_file_valid(self):
        data = dp.load_evidence()
        self.assertTrue(dp.blocked_domains(data))


if __name__ == '__main__':
    unittest.main()
