# Can we approve the handover?

A treasury lead is preparing for the account owner’s time away. A new signer would help cover the absence, but **only today’s signers can approve the change**. The proposed setup also needs to work if a device goes missing.

[Run the simulator](https://keyshift.rioyu.workers.dev/#lab) in a fresh tab. No wallet, account or funds are needed. Use **Export report** after each step.

## Three snapshots

In this example, payments require two votes and signer changes require three. Today Owner holds two votes, Finance and Backup one each. The proposal moves one of Owner’s votes to Reserve. All four would have one vote each. Owner stays a signer and loses the ability to pay alone.

Read each cell as **available votes · can change signers**. The current column tells you whether the team can adopt the plan now.

| Step | Current | Proposed |
| --- | --- | --- |
| 1. Owner away | 2 · No | 3 · Yes |
| 2. Owner back | 4 · Yes | 4 · Yes |
| 3. Shared laptop lost | 3 · Yes | 2 · No |

**Every row still clears the payment threshold in both setups.** A successful payment alone can’t tell you when to schedule the handover.

1. Select **See plan**. Without Owner, only Finance and Backup are available. Reserve cannot vote to add itself.
2. Select **Simulate return**. No weights have changed. With Owner available, the team has enough votes to adopt the proposal.
3. With Owner still present, select **Put Backup and Reserve on one laptop**, then **Replay this loss**. Under the current rules, Owner and Finance still have three votes. Under the proposed rules they have two.

**Decision for this team.** Arrange the review while Owner is available. Compare separate devices for Backup and Reserve before collecting signatures. The simulator assumes the device labels you enter are accurate.

## Read the export

[Three JSON excerpts](handover-excerpts.json) retain the relevant fields from the demo in the same order as the table. The array is for comparison only. Each full report is a separate object and may include account identifiers, signer names and device labels. Review it privately before sharing.

- `canAuthorizePolicyChange` reflects `current.rotation.allowed`. It tells you whether the available signers have enough weight under the current rules.
- `proposed.rotation.allowed` asks the same question under the proposed rules.
- `payment.allowed` and `available` show the payment result and usable votes for each setup.

We reproduced the three results in Edge (Chromium) and WebKit at 1440 × 900 and 390 × 844 on December 18, 2026, using Keyshift 0.13.0. All four sets of excerpts matched. These are simulations. [Separate scripted Testnet runs](../proof/README.md) record actual transactions with disposable keys.

## Try your team’s rules

Choose **Current → Edit policy** to model your signing weights and thresholds with placeholder names, then **Apply locally**. Switch to **Proposed** and edit the alternative. In **Policy test**, choose **Save policy test** to give a reviewer the device weights and goals without names, addresses or signatures. Even the grouping can be sensitive.

The report above asks about one particular loss. A policy test asks whether the setup works after **any one device loss** and enforces minimum participation. Here we require two devices for payments and three for signer changes. The original setup fails because losing Owner leaves just two votes.

### Recheck with Python 3.11

Run these separately from the repository root. The checker uses the standard library. The arguments pin the reviewer’s goals to two devices, three devices and one loss.

**[Separate devices](../proof/policy-example.json) · exit 0.** The proposed setup passes.

```sh
python proof/device_gate.py proof/policy-example.json --view proposed --require 2 3 1
```

**[Shared laptop](shared-laptop.json) · exit 1.** The same proposal fails because the two keys go offline together.

```sh
python proof/device_gate.py docs/shared-laptop.json --view proposed --require 2 3 1
```

Both samples match the policy exports from the demo. Exit 1 is the expected policy conflict. Exit 2 indicates invalid input.

## Where this fits

The Stellar Development Foundation’s [DeFi security guidance](https://stellar.org/blog/ecosystem/stellar-defi-security-standards-and-best-practices) recommends rehearsing signer rotation. A team using a classic Stellar multisig can try this exercise before it starts collecting signatures for a specific transaction. Enter hypothetical weights for a practice run. Live lookups use Testnet only.

[How the calculations work](methods.md) · [Full guide](guide.md) · [Back to Keyshift](../README.md)
