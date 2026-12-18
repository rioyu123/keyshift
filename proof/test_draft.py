import json
from pathlib import Path
import unittest

from review_draft import review


class DraftTests(unittest.TestCase):
    def setUp(self):
        path = Path(__file__).with_name("draft-example.json")
        self.data = json.loads(path.read_text(encoding="utf8"))

    def test_browser_export(self):
        self.assertEqual(review(self.data), self.data["hash"])

    def test_browser_swap(self):
        draft = json.loads(Path(__file__).with_name("swap-example.json").read_text(encoding="utf8"))
        self.assertEqual(review(draft), draft["hash"])
        self.assertEqual(draft["fee"], "200")
        draft["removeSigner"] = draft["source"]
        with self.assertRaisesRegex(ValueError, "non-master"):
            review(draft)

    def test_swap_order_is_bound(self):
        draft = json.loads(Path(__file__).with_name("swap-example.json").read_text(encoding="utf8"))
        signer = draft["options"]["signer"]
        signer["ed25519PublicKey"], draft["removeSigner"] = draft["removeSigner"], signer["ed25519PublicKey"]
        with self.assertRaisesRegex(ValueError, "Unsigned XDR"):
            review(draft)

    def test_wrong_network(self):
        self.data["network"] = "unexpected network"
        with self.assertRaisesRegex(ValueError, "Testnet draft"):
            review(self.data)

    def test_changed_weight_rejected(self):
        self.data["options"]["signer"]["weight"] += 1
        with self.assertRaisesRegex(ValueError, "Unsigned XDR"):
            review(self.data)

    def test_fee_or_sequence_change(self):
        for field in ("fee", "sequence", "maxTime"):
            original = self.data[field]
            self.data[field] = type(original)(int(original) + 1)
            with self.assertRaisesRegex(ValueError, "Unsigned XDR"):
                review(self.data)
            self.data[field] = original

    def test_only_documented_fields(self):
        self.data["options"]["unexpected"] = 1
        with self.assertRaisesRegex(ValueError, "Unexpected"):
            review(self.data)

    def test_hash_mismatch(self):
        self.data["hash"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "hash"):
            review(self.data)
