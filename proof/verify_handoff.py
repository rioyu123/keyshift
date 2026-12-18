"""Validate the included synthetic Testnet handover. Never submits or signs."""
import argparse
import base64
import json
from pathlib import Path

import requests
from stellar_sdk import Keypair, TransactionEnvelope

from team_demo import NETWORK, challenge, expected_swap, setup
from run import read, require


def verify(data, online=False):
    keys = data["keys"]
    require(len(keys) == len(set(keys)) == 5, "Expected five distinct public keys")
    keys_as_public = [Keypair.from_public_key(k) for k in keys]
    message = data["message"]
    issued = challenge(keys, message)
    require(len(data["signatures"]) == 3, "Expected three check-ins")
    for key, proof in zip(keys_as_public, data["signatures"]):
        key.verify_message(message, base64.b64decode(proof, validate=True))

    def verify_tx(row, count):
        tx = TransactionEnvelope.from_xdr(row["envelope"], NETWORK)
        require(tx.to_xdr() == row["envelope"] and tx.hash_hex() == row["hash"], "Transaction mismatch")
        require(len(tx.signatures) == count, "Unexpected signer count")
        for i, item in enumerate(tx.signatures):
            require(item.signature_hint == keys_as_public[i].signature_hint(), "Unexpected hint")
            keys_as_public[i].verify(tx.hash(), item.signature)
        return tx

    first = verify_tx(data["setup"], 1)
    expiry = first.transaction.preconditions.time_bounds.max_time
    seq = first.transaction.sequence
    require(first.hash() == setup(keys, seq-1, expiry).hash(), "Different initial policy")
    second = verify_tx(data["swap"], 3)
    require(second.hash_hex() == expected_swap(data["draft"], keys, seq), "Swap differs from draft")
    require(issued < data["draft"]["maxTime"], "Check-in message issued too late")
    require(data["swap"]["ledger"] > data["setup"]["ledger"] > 0, "Invalid ledger order")
    if online:
        session = requests.Session()
        session.trust_env = False
        require(read(session, "/")["network_passphrase"] == NETWORK, "Wrong network")
        for row in (data["setup"], data["swap"]):
            remote = read(session, "/transactions/" + row["hash"])
            require(remote["successful"] is True and remote["hash"] == row["hash"]
                    and remote["envelope_xdr"] == row["envelope"]
                    and remote["ledger"] == row["ledger"], "Horizon mismatch")
    return second.hash_hex()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", nargs="?", type=Path, default=Path(__file__).with_name("handoff.json"))
    parser.add_argument("--online", action="store_true")
    args = parser.parse_args()
    try:
        digest = verify(json.loads(args.file.read_text(encoding="utf-8")), args.online)
    except Exception as exc:
        parser.exit(1, f"Verification failed ({type(exc).__name__}). Check the recording"
                    + (" and Horizon connectivity" if args.online else "") + ".\n")
    print("Verified three archived messages, setup, and exact two-operation swap", digest)
    print("Horizon confirmed both receipts." if args.online else "Offline only. No current access or inclusion claim.")
