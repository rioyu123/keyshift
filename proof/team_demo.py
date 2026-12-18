"""Testnet-only companion for browser_handoff.cjs. No input keys, wallets or URLs."""
import argparse
import base64
from datetime import datetime, timezone, timedelta
import hashlib
import json
import re
import sys
import time

import requests
from stellar_sdk import Account, Keypair, Network, Signer, TransactionBuilder, TransactionEnvelope

from review_draft import review
from run import read, require, submit, FRIENDBOT, NETWORK


def emit(**row):
    print(json.dumps(row), flush=True)


def take():
    data = sys.stdin.buffer.readline(8193)
    require(0 < len(data) <= 8192, "Missing or excessive input")
    return json.loads(data)


def binding(keys):
    canonical = dict(network="Stellar Testnet", accountId=keys[0], low=1, medium=2, high=3,
                     signers=sorted([[key, 1] for key in keys[:4]]))
    return hashlib.sha256(json.dumps(canonical, separators=(",", ":")).encode()).hexdigest()


def challenge(keys, message):
    parts = message.split("\n")
    require(len(parts) == 9 and parts[:6] == [
        "Keyshift signer check-in v1",
        "I confirm access to this signer key now, for this drill only.",
        "This off-chain message authorizes no transaction, payment or account change.",
        "Network = Stellar Testnet", "Account = " + keys[0],
        "Policy SHA-256 = " + binding(keys),
    ], "Unexpected challenge")
    require(re.fullmatch("Nonce = [0-9a-f]{32}", parts[6]), "Invalid nonce")
    issued = datetime.strptime(parts[7], "Issued = %Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)
    for kind, stamp, line in (("Issued", issued, parts[7]), ("Expires", issued + timedelta(minutes=15), parts[8])):
        require(line == kind + " = " + stamp.isoformat(timespec="milliseconds").replace("+00:00", "Z"), "Invalid time")
    return issued.timestamp()


def setup(keys, sequence, expiry):
    tx = TransactionBuilder(Account(keys[0], sequence), network_passphrase=NETWORK, base_fee=100)
    tx.add_time_bounds(0, expiry)
    for i in range(1, 4):
        thresholds = dict(master_weight=1, low_threshold=1, med_threshold=2, high_threshold=3) if i == 1 else {}
        tx.append_set_options_op(signer=Signer.ed25519_public_key(keys[i], 1), **thresholds)
    return tx.build()


def submit_fixed(session, envelope):
    receipt, _, _ = submit(session, envelope)
    require(receipt and receipt["successful"] and receipt["hash"] == envelope.hash_hex()
            and receipt["envelope_xdr"] == envelope.to_xdr(), "Testnet receipt mismatch")
    return dict(hash=receipt["hash"], ledger=receipt["ledger"], envelope=receipt["envelope_xdr"])


def expected_swap(draft, keys, seq):
    digest = review(draft)
    require(draft["historical"] is False and draft["source"] == keys[0]
            and draft["sequence"] == str(seq + 1) and draft["fee"] == "200"
            and draft["options"] == {"signer": {"ed25519PublicKey": keys[4], "weight": 1}}
            and draft["removeSigner"] == keys[3], "Only the fixed add-first test replacement is allowed")
    return digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--submit-testnet", action="store_true")
    if not parser.parse_args().submit_testnet:
        parser.error("No action taken. Pass --submit-testnet only through the rehearsal harness.")
    session = requests.Session()
    session.trust_env = False
    require(read(session, "/")["network_passphrase"] == NETWORK == Network.TESTNET_NETWORK_PASSPHRASE,
            "Unexpected network")
    pairs = [Keypair.random() for _ in range(5)]
    keys = [pair.public_key for pair in pairs]
    path = "/accounts/" + keys[0]
    response = session.get(FRIENDBOT, params={"addr": keys[0]}, timeout=55, allow_redirects=False)
    require(response.status_code == 200, "Testnet funding unavailable")
    for _ in range(10):
        account = read(session, path, allow_missing=True)
        if account:
            break
        time.sleep(2)
    require(account and len(account["signers"]) == 1, "Fresh account unavailable")
    initial = setup(keys, int(account["sequence"]), int(time.time()) + 180)
    initial.sign(pairs[0])
    receipt = submit_fixed(session, initial)
    seq = initial.transaction.sequence
    emit(keys=keys, setup=receipt)
    message = None
    for i in range(3):
        request = take()
        require(request["account"] == keys[0] and request["signer"] == keys[i]
                and request["format"] == "keyshift-invite/1", "Unexpected signer request")
        require(message is None or request["message"] == message, "Session changed")
        message = request["message"]
        require(0 <= time.time() - challenge(keys, message) < 900, "Unexpected timestamp")
        emit(signature=base64.b64encode(pairs[i].sign_message(message)).decode())
    require(read(session, path)["sequence"] == str(seq), "Check-in changed the sequence")
    draft = take()
    expected_swap(draft, keys, seq)
    require(0 < draft["maxTime"] - time.time() <= 930, "Unexpected expiry")
    tx = TransactionEnvelope.from_xdr(draft["unsigned"], NETWORK)
    for i in range(3):
        tx.sign(pairs[i])
        if i >= 1:
            emit(envelope=tx.to_xdr())
    require(take() == {"checked": draft["hash"]}, "Missing local review")
    swapped = submit_fixed(session, tx)
    after = read(session, path)
    require(int(after["sequence"]) == seq+1 and
            {s["key"]: s["weight"] for s in after["signers"]} == {k: 1 for k in keys[:3]+keys[4:]},
            "Final Testnet policy did not match the expected swap")
    emit(swap=swapped)


if __name__ == "__main__":
    main()
