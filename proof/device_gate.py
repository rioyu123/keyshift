"""Offline policy review. Exit 0 if target holds, 1 for a conflict, 2 for invalid input."""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys


def number(value, low=0, high=255):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"Expected integer in {low}..{high}")
    return value


def fields(obj, *names):
    if not isinstance(obj, dict) or set(obj) != set(names):
        raise ValueError(f"Expected fields {', '.join(names)}")
    return [obj[name] for name in names]


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return obj


def check(row, goals):
    low, medium, high, devices = fields(row, "low", "medium", "high", "devices")
    pay, change, losses = fields(goals, "pay", "change", "losses")
    number(pay, 1, 21)
    number(change, 1, 21)
    number(losses, 0, 21)
    if not isinstance(devices, list) or len(devices) > 21:
        raise ValueError("Expected up to 21 devices")
    # A disabled master with no active signers exports an empty list.
    # It is a representable policy that fails every positive target.
    keys = []
    for group in devices:
        if not isinstance(group, list) or not group or len(group) + len(keys) > 21:
            raise ValueError("Expected nonempty devices and at most 21 active keys")
        keys.extend(number(w, 1) for w in group)
    usable = sum(sorted(keys, reverse=True)[:20])
    # Independent dynamic program over subsets of exactly k devices.
    # Only the largest total matters for both concentration and loss.
    largest = [0]
    for group in devices:
        largest.append(0)
        for k in range(len(largest) - 1, 0, -1):
            largest[k] = max(largest[k], largest[k - 1] + sum(group))

    def most(n):
        return largest[min(n, len(devices))]

    upper = min(255, usable, sum(keys) - most(losses))

    def band(target, threshold):
        effective = max(number(low), number(threshold), 1)
        lower = max(low, min(usable, most(target - 1)) + 1)
        return dict(floor=lower, ceiling=upper, current=effective,
                    meets=lower <= effective <= upper)

    payment, rotation = band(pay, medium), band(change, high)
    return dict(payment=payment, change=rotation, meets=payment["meets"] and rotation["meets"])


ASSUMPTIONS = ("Device groups are assumptions. Unlabelled keys count separately. "
               "Independent custody is unverified.")


def evaluate(document):
    if isinstance(document, dict) and document.get("format") == "keyshift-device-policy/2":
        _, note, goals, current, proposed = fields(
            document, "format", "assumptions", "targets", "current", "proposed")
        if note != ASSUMPTIONS:
            raise ValueError("Missing or altered device assumptions")
    else:
        fmt, goals, current, proposed = fields(document, "format", "targets", "current", "proposed")
        if fmt != "keyshift-device-policy/1":
            raise ValueError("Unsupported policy format")
    return {name: check(row, goals) for name, row in (("current", current), ("proposed", proposed))}


def main(argv=None):
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    parser.add_argument("--view", choices=("current", "proposed"), default="proposed")
    parser.add_argument("--require", nargs=3, type=int, metavar=("PAY", "CHANGE", "LOSSES"),
                        help="Require exact targets set by the reviewer")
    args = parser.parse_args(argv)
    try:
        with args.file.open("rb") as f:
            raw = f.read(16385)
        if len(raw) > 16384:
            raise ValueError("Policy sample too large")
        obj = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique_fields)
        result = evaluate(obj)
        if not args.require:
            raise ValueError("Pin the agreed goals with --require PAY CHANGE LOSSES")
        if args.require != fields(obj["targets"], "pay", "change", "losses"):
            raise ValueError("File targets differ from the reviewer's requirements")
        print(json.dumps(dict(checked=args.view, assumptions=ASSUMPTIONS, targets=obj["targets"], **result), indent=2))
        return 0 if result[args.view]["meets"] else 1
    except (ValueError, OSError, RecursionError) as exc:
        print(f"Cannot check policy. {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
