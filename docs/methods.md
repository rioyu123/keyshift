# How Keyshift tests a handover

The [shared laptop exercise](handover.md) has four keys but only three devices. The distinction changes the answer. If each key has one vote, losing the shared laptop leaves **two** votes. Losing any one of four separate devices would leave **three**.

## Weighted authorization

The [engine](../src/engine.ts) counts at most 20 usable, positive-weight Ed25519 signatures. For a classic account with the same transaction and operation source, a payment must clear the low and medium thresholds. A signer change must clear the low and high thresholds. Both require at least one matching signature. These checks concern signing authority. They cannot guarantee ledger execution.

The simulator evaluates the available keys twice. The current weights determine whether a change can be authorized. The proposed weights determine what the team could approve afterward. See Stellar’s [multisignature guide](https://developers.stellar.org/docs/learn/fundamentals/transactions/signatures-multisig) and [operation thresholds](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations).

## What fails together?

[Device groups](../src/devices.ts) put keys that share a device into one failure group. Unlabelled keys are treated as separate. A label is an assumption about custody. Keyshift cannot detect two devices that share a recovery mechanism.

[Threshold bounds](../src/limits.ts) combine two questions.

- **Minimum participation.** To require at least three devices, the threshold must exceed the most weight any two devices can supply.
- **Survival.** To tolerate one lost device, the threshold cannot exceed the weight left after losing the heaviest device.

With device weights **2, 1, 1**, two devices can supply three votes and the worst loss leaves two. No threshold satisfies both goals. With **1, 1, 1, 1**, a threshold of three satisfies both. These are worst cases under the chosen grouping. No failure probabilities are assumed.

Junqueira and Marzullo’s [*The virtue of dependent failures in multi-site systems*](https://www.sysnet.ucsd.edu/sysnet/miscpapers/flavio-hotdep05.pdf) studies failures that occur together. The connection here is modeling shared causes. Keyshift does not implement the paper’s replication protocol.

## Who else needs to respond?

[Readiness](../src/readiness.ts) asks for the fewest additional key check-ins that would leave enough responding weight for both actions after a given number of device losses. A missing reply does not revoke a key. Device participation requirements are reported separately.

For a positive loss budget `F`, let `wᵢ` be the responding weight on device `i`. Subtracting the largest `F` device weights from the total is equivalent to finding the best cap `t` below. If all devices may be lost, the remaining weight is zero.

```text
remaining = max over t ≥ 0 of (Σᵢ min(wᵢ, t) − F × t)
```

For weights 2, 1, 1 and one loss, a cap of 1 gives 1 + 1 + 1 − 1 = 2. This is a rearrangement of the top‑k identity in Lemma 1 of Ogryczak and Tamir’s [*Minimizing the sum of the k largest functions in linear time*](https://www.math.tau.ac.il/~atamir/min_03.pdf). The paper’s runtime bound does not describe the full Keyshift search.

For a fixed cap, the heaviest waiting key on each device gives the largest next gain. Gains on that device can only decrease as the cap fills. The algorithm takes the largest available gains until it reaches the target, then compares the reply counts across candidate caps. With no losses it checks the heaviest waiting keys directly against the signature limit.

This is a discrete allocation problem with diminishing returns. See Federgruen and Groenevelt’s [*The Greedy Procedure for Resource Allocation Problems*](https://business.columbia.edu/sites/default/files-efs/pubfiles/4071/federgruen_greedy_procedure.pdf) for the general method.

## How many keys would need separate devices?

[Placement search](../src/separation.ts) considers moving individual keys from shared devices to fresh devices without changing any weights. It explores heavier keys first on each device and prunes branches that cannot improve the best move count. It never moves actual keys.

| Check | Reference calculation |
| --- | --- |
| [350 generated small policies](../tests/readiness.test.ts) | Enumerate additional responses and allowed device losses. Compare the minimum reply count. |
| [200 generated small policies](../tests/separation.test.ts) | Enumerate key subsets to move and use the same threshold checks to compare minimum move counts. |
| [Cross-language tests](../proof/parity.cjs) | Compare TypeScript and Python results for the supported policy cases. |

## What did a signer confirm?

An optional [SEP-0053](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md) [check-in](../src/attendance.ts) binds a short-lived message to the Testnet account, a SHA-256 digest of its policy, a nonce and a time window. It shows that a key signed that message. It grants no transaction approval and says nothing about physical separation.

The papers explain related methods. The implementation and its tests are Keyshift’s own work. These references imply no external audit or formal verification.

[Run the checks](../README.md#run-the-checks) · [Inspect Testnet evidence](../proof/README.md)
