"""Independently rebuild a single unsigned Testnet change from the exported fields."""
import argparse
import json
from pathlib import Path
import time

from stellar_sdk import Account, Network, Signer, TransactionBuilder

NETWORK = Network.TESTNET_NETWORK_PASSPHRASE
FIELDS = {"network", "historical", "source", "options", "sequence", "fee", "maxTime", "hash", "unsigned"}
WEIGHTS = {"masterWeight": "master_weight", "lowThreshold": "low_threshold",
           "medThreshold": "med_threshold", "highThreshold": "high_threshold"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def byte(value):
    require(type(value) is int and 0 <= value <= 255, "Invalid threshold or weight")
    return value


def review(data):
    swap = "removeSigner" in data
    require(set(data) == (FIELDS | {"removeSigner"} if swap else FIELDS)
            and data["network"] == NETWORK, "Expected a Keyshift Testnet draft")
    require(type(data["historical"]) is bool, "Invalid replay label")
    opts = data["options"]
    require(isinstance(opts, dict) and opts and set(opts) <= set(WEIGHTS) | {"signer"},
            "Unexpected or empty options")
    kwargs = {field: byte(opts[key]) for key, field in WEIGHTS.items() if key in opts}
    if "signer" in opts:
        s = opts["signer"]
        require(set(s) == {"ed25519PublicKey", "weight"}, "Unexpected signer fields")
        require(s["ed25519PublicKey"] != data["source"], "Use master weight for the source")
        kwargs["signer"] = Signer.ed25519_public_key(s["ed25519PublicKey"], byte(s["weight"]))
    for field in ("sequence", "fee"):
        value = data[field]
        require(isinstance(value, str) and value.isascii() and value.isdecimal()
                and not value.startswith("0"), "Invalid " + field)
    require(type(data["maxTime"]) is int and data["maxTime"] > 0, "Missing time bound")
    account = Account(data["source"], int(data["sequence"]) - 1)
    operations = 2 if swap else 1
    require(int(data["fee"]) % operations == 0, "Fee is not a multiple of the operation count")
    builder = TransactionBuilder(account, network_passphrase=NETWORK, base_fee=int(data["fee"]) // operations)
    builder.add_time_bounds(0, data["maxTime"])
    builder.append_set_options_op(**kwargs)
    if swap:
        require(set(opts) == {"signer"} and opts["signer"]["weight"] > 0,
                "Expected the first operation to add a key")
        removed = data["removeSigner"]
        require(removed not in (data["source"], opts["signer"]["ed25519PublicKey"]),
                "Removal must use a distinct non-master key")
        builder.append_set_options_op(signer=Signer.ed25519_public_key(removed, 0))
    rebuilt = builder.build()
    require(rebuilt.to_xdr() == data["unsigned"], "Unsigned XDR differs from independently built transaction")
    require(rebuilt.hash_hex() == data["hash"], "Testnet hash mismatch")
    return rebuilt.hash_hex()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("draft", type=Path)
    args = parser.parse_args()
    data = json.loads(args.draft.read_text(encoding="utf8"))
    digest = review(data)
    print("Unsigned Testnet SetOptions matches the exported fields", digest)
    print("Account", data["source"], "sequence", data["sequence"], "fee in stroops", data["fee"])
    print(json.dumps(data["options"], indent=2))
    if "removeSigner" in data:
        print("Then remove", data["removeSigner"], "with weight 0")
    print("Time bound", data["maxTime"], "expired" if data["maxTime"] <= time.time() else "unexpired")
    print("Offline consistency only. Check the source, changes and fee against your own records.")


if __name__ == "__main__":
    main()
