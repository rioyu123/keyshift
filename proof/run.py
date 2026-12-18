"""Explicitly opt-in Stellar Testnet rehearsal. No secrets are read or saved."""
import argparse
from datetime import datetime
import json
from pathlib import Path
import time

import requests
from stellar_sdk import Account, Asset, Keypair, Network, Signer, TransactionBuilder

HORIZON = "https://horizon-testnet.stellar.org"
FRIENDBOT = "https://friendbot.stellar.org"
NETWORK = "Test SDF Network ; September 2015"
THRESHOLDS = {"low": 1, "medium": 2, "high": 3}
ROLES = ("Owner", "Finance", "Backup", "Reserve", "Replacement")
STEPS = [
    ("setup", "Configure the account and create the test recipient", ["Owner"]),
    ("payment", "Send one stroop without Owner", ["Finance", "Backup"]),
    ("add-denied", "Try to add Reserve without Owner", ["Finance", "Backup"]),
    ("rebalance", "Reduce Owner to one and add Reserve", ["Owner", "Finance"]),
    ("replace", "Disable the master key and add Replacement", ["Finance", "Backup", "Reserve"]),
]


def require(cond, message):
    if not cond:
        raise RuntimeError(message)


def read(session, path, allow_missing=False):
    response = session.get(HORIZON + path, timeout=20, allow_redirects=False)
    if allow_missing and response.status_code == 404:
        return None
    require(response.status_code == 200, f"Horizon GET {path} returned HTTP {response.status_code}")
    return response.json()


def save(directory, summary, envelopes, outcomes):
    for filename, data in (("results.json", summary), ("envelopes.json", envelopes),
                           ("outcomes.json", outcomes)):
        (directory / filename).write_bytes((json.dumps(data, indent=2) + "\n").encode())


def build(step, account, keys, recipient, ledger_time):
    tx = TransactionBuilder(account, network_passphrase=NETWORK, base_fee=100)
    tx.add_time_bounds(0, ledger_time + 180)

    def signer(name):
        return Signer.ed25519_public_key(keys[name].public_key, 1)

    if step == "setup":
        tx.append_create_account_op(destination=recipient, starting_balance="2")
        tx.append_set_options_op(master_weight=2, low_threshold=1, med_threshold=2,
                                 high_threshold=3, signer=signer("Finance"))
        tx.append_set_options_op(signer=signer("Backup"))
    elif step == "payment":
        tx.append_payment_op(recipient, Asset.native(), "0.0000001")
    elif step == "add-denied":
        tx.append_set_options_op(signer=signer("Reserve"))
    elif step == "rebalance":
        tx.append_set_options_op(master_weight=1, signer=signer("Reserve"))
    elif step == "replace":
        tx.append_set_options_op(master_weight=0, signer=signer("Replacement"))
    else:
        raise ValueError("Unknown step")
    return tx.build()


def submit(session, envelope):
    response = session.post(HORIZON + "/transactions", data={"tx": envelope.to_xdr()},
                            timeout=65, allow_redirects=False)
    require(response.status_code in (200, 400), f"Submission returned HTTP {response.status_code}")
    codes = response.json().get("extras", {}).get("result_codes", {})
    tx_hash = envelope.hash_hex()
    # An HTTP 400 alone cannot distinguish pre-ledger rejection from a charged failure.
    for _ in range(6):
        receipt = read(session, "/transactions/" + tx_hash, allow_missing=True)
        if receipt:
            break
        time.sleep(2)
    return receipt, response.status_code, codes


def run(out):
    require(NETWORK == Network.TESTNET_NETWORK_PASSPHRASE, "Unexpected SDK network")
    out.mkdir(parents=True, exist_ok=True)
    for name in ("results.json", "envelopes.json", "outcomes.json"):
        require(not (out / name).exists(), f"Use a new output directory. {name} exists.")
    session = requests.Session()
    session.trust_env = False
    require(read(session, "/")["network_passphrase"] == NETWORK, "Wrong network")
    # No wallet files, imports, environment keys, command-line seeds or account arguments.
    keys = {role: Keypair.random() for role in ROLES}
    owner = keys["Owner"].public_key
    recipient = Keypair.random().public_key
    report = dict(network=NETWORK, horizon=HORIZON, accountId=owner, recipientId=recipient,
                  signerKeys={name: key.public_key for name, key in keys.items()},
                  thresholds=THRESHOLDS, paymentStroops=1, steps=[])
    envelopes, outcomes = {}, {}
    funding = session.get(FRIENDBOT, params={"addr": owner}, timeout=55, allow_redirects=False)
    require(funding.status_code == 200, f"Friendbot returned HTTP {funding.status_code}")
    print("Funded fresh testnet account", owner, flush=True)
    account_path = "/accounts/" + owner
    for _ in range(8):
        if read(session, account_path, allow_missing=True):
            break
        time.sleep(2)
    for step, title, signed_by in STEPS:
        before = read(session, account_path)
        network = read(session, "/")
        require(network["network_passphrase"] == NETWORK, "Wrong network")
        timestamp = datetime.fromisoformat(network["history_latest_ledger_closed_at"].replace("Z", "+00:00"))
        account = Account(owner, int(before["sequence"]))
        envelope = build(step, account, keys, recipient, int(timestamp.timestamp()))
        for name in signed_by:
            envelope.sign(keys[name])
        tx_hash = envelope.hash_hex()
        receipt, http_status, codes = submit(session, envelope)
        after = read(session, account_path)
        require(after["account_id"] == owner, "Account ID changed")
        seq = envelope.transaction.sequence
        if receipt:
            require(receipt["hash"] == tx_hash and receipt["envelope_xdr"] == envelope.to_xdr(),
                    "Receipt does not match submission")
            status = "success" if receipt["successful"] else "failed_in_ledger"
            envelopes[step] = receipt["envelope_xdr"]
            outcomes[step] = receipt["result_xdr"]
            require(int(after["sequence"]) == seq, "Ledger sequence mismatch")
        else:
            require(http_status == 400 and int(after["sequence"]) == seq - 1,
                    f"Uncertain transaction status for {tx_hash}")
            status = "rejected"
        successful = status == "success"
        count = len(envelope.transaction.operations)
        weights = {item["key"]: item["weight"] for item in after["signers"]}
        signer_weights = {name: weights.get(pub, 0) for name, pub in report["signerKeys"].items()}
        result = dict(id=step, title=title, hash=tx_hash, ledger=receipt["ledger"] if receipt else None,
                      closedAt=receipt["created_at"] if receipt else None, status=status,
                      transactionCode="tx_success" if successful else codes.get("transaction"),
                      operationCodes=["op_success"] * count if successful else codes.get("operations", []),
                      signedBy=signed_by, sequence=str(seq), operationCount=count,
                      feeChargedStroops=int(receipt["fee_charged"]) if receipt else 0,
                      weights=signer_weights, httpStatus=http_status,
                      url=HORIZON + "/transactions/" + tx_hash if receipt else None)
        report["steps"].append(result)
        save(out, report, envelopes, outcomes)
        print(step, status, tx_hash, result["transactionCode"], result["operationCodes"], flush=True)
        require(successful == (step != "add-denied"), f"Unexpected response at {step}")
        require(after["thresholds"] == {"low_threshold": 1, "med_threshold": 2, "high_threshold": 3},
                "Thresholds diverged")
        if not successful:
            require(codes == {"transaction": "tx_failed", "operations": ["op_bad_auth"]},
                    f"Unexpected failure type: {codes}")
    balances = read(session, "/accounts/" + recipient)["balances"]
    require(any(b["asset_type"] == "native" and b["balance"] == "2.0000001" for b in balances),
            "One-stroop payment was not observed")
    print("Recipient has 2.0000001 test XLM. Master key disabled. No keys saved.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--submit-testnet", action="store_true",
                        help="Fund a fresh test account and submit only the fixed five test transactions")
    parser.add_argument("--out", type=Path, required=True, help="Fresh directory for public data")
    args = parser.parse_args()
    if not args.submit_testnet:
        parser.error("No action taken. The explicit --submit-testnet opt-in is required.")
    try:
        run(args.out)
    except (RuntimeError, requests.RequestException) as exc:
        parser.exit(1, f"Stopped: {exc}\n")
