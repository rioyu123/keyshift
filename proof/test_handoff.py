from copy import deepcopy
import json
from pathlib import Path
from unittest import TestCase

from stellar_sdk.exceptions import BadSignatureError
from verify_handoff import verify

SAMPLE = json.loads(Path(__file__).with_name("handoff.json").read_text())


class HandoffTest(TestCase):
    def test_fixed_envelopes(self):
        self.assertEqual(verify(SAMPLE), SAMPLE["draft"]["hash"])

    def test_wrong_key_challenge_or_draft(self):
        for scenario in ("message", "signature", "key", "swap", "draft", "ledger"):
            sample = deepcopy(SAMPLE)
            if scenario == "message":
                sample["message"] += "\n"
            if scenario == "signature":
                sample["signatures"][0] = sample["signatures"][1]
            if scenario == "key":
                sample["keys"].reverse()
            if scenario == "swap":
                sample["swap"]["envelope"] = sample["setup"]["envelope"]
            if scenario == "draft":
                sample["draft"]["removeSigner"] = sample["keys"][1]
            if scenario == "ledger":
                sample["swap"]["ledger"] = sample["setup"]["ledger"]
            with self.subTest(scenario=scenario), self.assertRaises((RuntimeError, ValueError, BadSignatureError)):
                verify(sample)
