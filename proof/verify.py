"""Verify Keyshift's recorded drill offline. Optional --online makes read-only GETs."""
import argparse
import json
from pathlib import Path
import re

import requests
from stellar_sdk import Asset, Keypair, Network, Signer, TransactionEnvelope, xdr
from stellar_sdk.exceptions import BadSignatureError
from stellar_sdk.operation import CreateAccount, Payment, SetOptions


NETWORK = "Test SDF Network ; September 2015"
HORIZON = "https://horizon-testnet.stellar.org"
ROLES = ("Owner", "Finance", "Backup", "Reserve", "Replacement")
# Expected signers, required pre-operation weight, post-operation signer weights.
EXPECT = {
    "setup": (["Owner"], 1, [2, 1, 1, 0, 0]),
    "payment": (["Finance", "Backup"], 2, [2, 1, 1, 0, 0]),
    "add-denied": (["Finance", "Backup"], 3, [2, 1, 1, 0, 0]),
    "rebalance": (["Owner", "Finance"], 3, [1, 1, 1, 1, 0]),
    "replace": (["Finance", "Backup", "Reserve"], 3, [0, 1, 1, 1, 1]),
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def load(directory):
    return tuple(json.loads((directory / name).read_text(encoding="utf8"))
                 for name in ("results.json", "envelopes.json", "outcomes.json"))


def expected_ops(report):
    def extra(name):
        return Signer.ed25519_public_key(report["signerKeys"][name], 1)

    return {
        "setup": [
            CreateAccount(report["recipientId"], "2"),
            SetOptions(master_weight=2, low_threshold=1, med_threshold=2,
                       high_threshold=3, signer=extra("Finance")),
            SetOptions(signer=extra("Backup")),
        ],
        "payment": [Payment(report["recipientId"], Asset.native(), "0.0000001")],
        "add-denied": [SetOptions(signer=extra("Reserve"))],
        "rebalance": [SetOptions(master_weight=1, signer=extra("Reserve"))],
        "replace": [SetOptions(master_weight=0, signer=extra("Replacement"))],
    }


def verify_signatures(envelope, public_keys, names):
    check(len(envelope.signatures) == len(names), "wrong signature count")
    signed = set()
    for sig in envelope.signatures:
        matches = []
        for name, pub in public_keys.items():
            key = Keypair.from_public_key(pub)
            if sig.signature_hint != key.signature_hint():
                continue
            try:
                key.verify(envelope.hash(), sig.signature)
            except BadSignatureError:
                continue
            matches.append(name)
        check(len(matches) == 1, "unrecognized or invalid signature")
        signed.add(matches[0])
    check(signed == set(names), "unexpected signature set")


def verify_result(encoded, step, expected):
    result = xdr.TransactionResult.from_xdr(encoded)
    check(result.fee_charged.int64 == step["feeChargedStroops"], "charged fee mismatch")
    ops = result.result.results
    check(ops is not None and len(ops) == len(expected), "operation count in result")
    if step["status"] == "failed_in_ledger":
        check(result.result.code == xdr.TransactionResultCode.txFAILED and
              ops[0].code == xdr.OperationResultCode.opBAD_AUTH, "wrong failure result")
        return
    check(result.result.code == xdr.TransactionResultCode.txSUCCESS, "wrong transaction result")
    for outcome, op in zip(ops, expected):
        check(outcome.code == xdr.OperationResultCode.opINNER and
              outcome.tr.type == op.to_xdr_object().body.type, "wrong operation result")
        field = outcome.tr.type.name.lower() + "_result"
        check(getattr(outcome.tr, field).code.name == outcome.tr.type.name + "_SUCCESS",
              "operation was not successful")


def verify(report, envelopes, outcomes):
    check(report["network"] == NETWORK == Network.TESTNET_NETWORK_PASSPHRASE and
          report["horizon"] == HORIZON, "wrong network")
    keys = report["signerKeys"]
    check(set(keys) == set(ROLES) and keys["Owner"] == report["accountId"], "role map mismatch")
    check(len(set(keys.values()) | {report["recipientId"]}) == 6, "expected distinct accounts")
    check(report["thresholds"] == dict(low=1, medium=2, high=3) and
          report["paymentStroops"] == 1, "wrong scenario")
    check([step["id"] for step in report["steps"]] == list(EXPECT), "unexpected steps")
    expected = expected_ops(report)
    weights = dict.fromkeys(ROLES, 0)
    weights["Owner"] = 1
    sequence = int(report["steps"][0]["sequence"])
    ledger = 0
    included = set()
    for step in report["steps"]:
        name = step["id"]
        signers, threshold, final = EXPECT[name]
        check(step["signedBy"] == signers, "wrong signer list for " + name)
        check(int(step["sequence"]) == sequence, "sequence mismatch")
        check(step["operationCount"] == len(expected[name]), "unexpected operation count")
        check(step["weights"] == dict(zip(ROLES, final)), "unexpected weights")
        check(re.fullmatch(r"[0-9a-f]{64}", step["hash"]), "invalid hash format")
        ok = name != "add-denied"
        check((sum(weights[who] for who in signers) >= threshold) == ok, "weight check differs")
        weights = step["weights"]
        if ok:
            check(step["status"] == "success" and step["httpStatus"] == 200 and
                  step["transactionCode"] == "tx_success" and
                  step["operationCodes"] == ["op_success"] * len(expected[name]), "wrong success")
        else:
            check(step["transactionCode"] == "tx_failed" and step["httpStatus"] == 400 and
                  step["operationCodes"] == ["op_bad_auth"], "unexpected denial")
            if step["status"] == "rejected":
                check(step["feeChargedStroops"] == 0 and
                      all(step[field] is None for field in ("ledger", "closedAt", "url")),
                      "a rejection cannot have a ledger, time, URL or fee")
                # No receipt exists. The following confirmed transaction must reuse this sequence.
                continue
            check(step["status"] == "failed_in_ledger", "wrong failure status")

        included.add(name)
        check(step["ledger"] > 0 and step["ledger"] >= ledger, "ledger order")
        ledger = step["ledger"]
        env = TransactionEnvelope.from_xdr(envelopes[name], network_passphrase=NETWORK)
        check(env.hash_hex() == step["hash"], "wrong transaction hash for " + name)
        check(step["url"] == HORIZON + "/transactions/" + env.hash_hex(), "wrong explorer URL")
        check(env.transaction.source.account_id == report["accountId"] and
              env.transaction.source.account_muxed_id is None, "wrong source")
        check(env.transaction.sequence == sequence, "source sequence mismatch")
        check(0 < step["feeChargedStroops"] <= env.transaction.fee, "invalid fee")
        check([op.to_xdr_object() for op in env.transaction.operations] ==
              [op.to_xdr_object() for op in expected[name]], "wrong operation intent for " + name)
        verify_signatures(env, keys, signers)
        verify_result(outcomes[name], step, expected[name])
        sequence += 1
    check(set(envelopes) == set(outcomes) == included, "only included transactions may have XDR")
    return len(included)


def verify_online(report, envelopes, outcomes):
    session = requests.Session()
    session.trust_env = False

    def get(path):
        response = session.get(HORIZON + path, timeout=20, allow_redirects=False)
        check(response.status_code == 200, f"Testnet lookup {path} returned HTTP {response.status_code}")
        return response.json()

    check(get("/")["network_passphrase"] == NETWORK, "wrong Horizon network")
    for step in report["steps"]:
        name = step["id"]
        if name not in envelopes:
            continue
        row = get("/transactions/" + step["hash"])
        for key, expected in {
            "hash": step["hash"], "ledger": step["ledger"], "created_at": step["closedAt"],
            "source_account": report["accountId"], "source_account_sequence": step["sequence"],
            "fee_charged": str(step["feeChargedStroops"]), "successful": step["status"] == "success",
            "envelope_xdr": envelopes[name], "result_xdr": outcomes[name],
        }.items():
            check(row[key] == expected, f"Horizon mismatch for {name}.{key}")
        print(f"Ledger {row['ledger']}  {name}  {step['hash']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--online", action="store_true", help="Compare confirmed receipts with Testnet")
    args = parser.parse_args()
    data = load(args.dir)
    count = verify(*data)
    print(f"Verified {count} archived transactions: hash, source, sequence, signatures, operations and result XDR.")
    if data[0]["steps"][2]["status"] == "rejected":
        print("The denial is a client observation. Its sequence was reused. No ledger receipt or archived signature.")
    if args.online:
        verify_online(*data)
