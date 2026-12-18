"""Exercise the independent device checker and its CI exit codes."""
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from itertools import combinations
import json
from pathlib import Path
import random
from tempfile import TemporaryDirectory
import unittest

from device_gate import check, main

EXAMPLE = Path(__file__).with_name("policy-example.json")


class PolicyGateTests(unittest.TestCase):
    def run_gate(self, *args):
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            return main(list(map(str, args)))

    def test_exit_codes_and_target_pin(self):
        self.assertEqual(self.run_gate(EXAMPLE, "--require", 2, 3, 1), 0)
        self.assertEqual(self.run_gate(EXAMPLE, "--view", "current", "--require", 2, 3, 1), 1)
        self.assertEqual(self.run_gate(EXAMPLE, "--require", 2, 3, 2), 2)
        self.assertEqual(self.run_gate(EXAMPLE), 2)
        with TemporaryDirectory() as directory:
            path = Path(directory) / "test.json"
            text = EXAMPLE.read_text()
            for raw in (text.replace('"pay": 2', '"pay": 1, "pay": 2'),
                        text.replace('"pay": 2', '"pay": true'), "{}",
                        text.replace("[2]", "[0]"), "[" * 2000, " " * 17000):
                path.write_text(raw)
                self.assertEqual(self.run_gate(path, "--require", 2, 3, 1), 2)

    def test_explicit_assumptions_and_legacy_format(self):
        legacy = EXAMPLE.with_name("three-keys.json")
        self.assertEqual(self.run_gate(legacy, "--require", 2, 2, 1), 0)
        with TemporaryDirectory() as directory:
            path = Path(directory) / "changed.json"
            path.write_text(EXAMPLE.read_text().replace("unverified", "verified"))
            self.assertEqual(self.run_gate(path, "--require", 2, 3, 1), 2)

    def test_no_active_keys_is_a_policy_conflict(self):
        doc = json.loads(EXAMPLE.read_text())
        doc["proposed"]["devices"] = []
        with TemporaryDirectory() as directory:
            path = Path(directory) / "disabled.json"
            path.write_text(json.dumps(doc))
            self.assertEqual(self.run_gate(path, "--require", 2, 3, 1), 1)
            doc["proposed"]["devices"] = [[]]
            path.write_text(json.dumps(doc))
            self.assertEqual(self.run_gate(path, "--require", 2, 3, 1), 2)

    def test_against_every_device_subset(self):
        rng = random.Random(20261217)
        for _ in range(300):
            groups = [[rng.randint(1, 12) for _ in range(rng.randint(1, 3))]
                      for _ in range(rng.randint(0, 7))]
            row = dict(low=rng.randrange(9), medium=rng.randrange(40),
                       high=rng.randrange(40), devices=groups)
            goals = dict(pay=rng.randint(1, 8), change=rng.randint(1, 8), losses=rng.randrange(8))
            result = check(row, goals)
            for action, target, threshold in (("payment", "pay", "medium"), ("change", "change", "high")):
                eligible = max(1, row["low"], row[threshold])
                ok = True
                for k in range(len(groups) + 1):
                    for chosen in combinations(groups, k):
                        reachable = sum(sorted((w for g in chosen for w in g), reverse=True)[:20]) >= eligible
                        if (k < goals[target] and reachable) or (len(groups) - k <= goals["losses"] and not reachable):
                            ok = False
                self.assertEqual(result[action]["meets"], ok)

    def test_cap_and_shared_device(self):
        goals = dict(pay=1, change=1, losses=0)
        row = dict(low=0, medium=20, high=21, devices=[[1] * 21])
        out = check(row, goals)
        self.assertTrue(out["payment"]["meets"])
        self.assertFalse(out["change"]["meets"])
        self.assertFalse(check(row, dict(goals, losses=1))["payment"]["meets"])
