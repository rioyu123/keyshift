"""Run locally with python -B -m unittest discover -s proof."""
from base64 import b64decode, b64encode
from pathlib import Path
import unittest

from verify import load, verify, verify_signatures, NETWORK
from stellar_sdk import TransactionEnvelope


class ReceiptTests(unittest.TestCase):
    def setUp(self):
        self.report, self.envelopes, self.outcomes = load(Path(__file__).resolve().parent)
        self.steps = self.report["steps"]

    def verify(self):
        return verify(self.report, self.envelopes, self.outcomes)

    def test_archive(self):
        self.assertEqual(self.verify(), 4)

    def test_forged_hash(self):
        self.steps[1]["hash"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "wrong transaction hash"):
            self.verify()

    def test_mistaken_signers(self):
        self.steps[4]["signedBy"] = ["Owner", "Finance", "Backup"]
        with self.assertRaisesRegex(ValueError, "wrong signer list"):
            self.verify()

    def test_wrong_signer_set_with_real_signatures(self):
        envelope = TransactionEnvelope.from_xdr(self.envelopes["payment"], NETWORK)
        with self.assertRaisesRegex(ValueError, "unexpected signature set"):
            verify_signatures(envelope, self.report["signerKeys"], ["Finance", "Owner"])

    def test_signature_bytes(self):
        # Changing a signature does not change the Stellar transaction hash.
        data = bytearray(b64decode(self.envelopes["payment"]))
        data[-1] ^= 1
        self.envelopes["payment"] = b64encode(data).decode()
        with self.assertRaisesRegex(ValueError, "invalid signature"):
            self.verify()

    def test_wrong_intent(self):
        self.report["recipientId"] = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
        with self.assertRaisesRegex(ValueError, "wrong operation intent"):
            self.verify()

    def test_false_inclusion_of_rejection(self):
        self.steps[2]["ledger"] = self.steps[1]["ledger"]
        with self.assertRaisesRegex(ValueError, "rejection cannot have"):
            self.verify()

    def test_wrong_result(self):
        self.outcomes["payment"] = self.outcomes["replace"]
        with self.assertRaisesRegex(ValueError, "wrong operation result"):
            self.verify()

    def test_network_mismatch(self):
        self.report["network"] = "unrecognized"
        with self.assertRaisesRegex(ValueError, "wrong network"):
            self.verify()


if __name__ == "__main__":
    unittest.main()
