"""Independent reference for the generated attendance tests. No keys or network."""
from itertools import combinations
import json
import sys


def reference(case):
    # Enumerate all subsets of up to ten missing replies, smallest first.
    # For each subset discard the largest F devices. With at least one
    # device gone, at most 20 positive-weight keys can remain.
    present = set(case["present"])
    keys = case["keys"]
    missing = set(range(len(keys))) - present
    losses = case["losses"]
    target = max(1, *case["thresholds"])

    def worst(available):
        if not losses:
            weights = sorted((keys[i][1] for i in available), reverse=True)
            return sum(weights[:20])
        groups = {}
        for i in available:
            device, weight = keys[i]
            groups[device] = groups.get(device, 0) + weight
        return sum(sorted(groups.values(), reverse=True)[losses:])

    if len(missing) > 10 or len(keys) > 21:
        raise ValueError("Outside the test domain")
    least = None
    for size in range(len(missing) + 1):
        if any(worst(present.union(extra)) >= target for extra in combinations(missing, size)):
            least = size
            break
    return [worst(present), least]


if __name__ == "__main__":
    print(json.dumps([reference(case) for case in json.load(sys.stdin)]))
