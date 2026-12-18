# Keyshift field guide

Start with [Maya’s lost phone](https://keyshift.imyearn.workers.dev/). On the last screen, open **Compare setups**. Switch any phone off to see how the original team and the team with Ava handle the same missing keys. The table uses the two archived Testnet policies and evaluates availability locally.

For a separate example, [lose a laptop](https://keyshift.imyearn.workers.dev/#devices) or [watch the 24-second film](https://keyshift.imyearn.workers.dev/#film). Any two of three equal keys can approve a payment. Move C to a backup phone before the loss and see why keeping devices separate matters. This example uses a different policy from Maya’s team.

Maya’s exercise uses the same account rules as the [full simulator](https://keyshift.imyearn.workers.dev/#lab). Maya, Leo, Sam and Ava stand for Owner, Finance, Backup and Reserve. One vote means one unit of signing weight. The final screen lets you try any combination of unavailable phones. The Maya story assumes one key on each phone. The walkthrough never edits your simulator session.

Choose **Try a safer setup**, **Move 1 vote to Ava**, then **Replay the loss**. Switch off Leo’s phone to see which actions still work. **See sample records** opens the archived Testnet records.

**Could your treasury replace a missing signer if payments still worked?** Keyshift lets a Stellar team rehearse that question before a departure, a lost device or a change in custody. It runs in the browser and never submits a transaction. The full simulator starts at a real point in a Stellar Testnet account’s history. You can rebuild two past changes byte for byte, rehearse shared device losses and hand an unsigned change to another reviewer.

**[Try the 60-second drill](https://keyshift.imyearn.workers.dev/#drill)**. Lose one key, then the laptop that holds two. Compare an alternative layout with the same signing rights. The sample opens without a wallet and leaves your rehearsal unchanged.

| Rehearsal | Available weight | Pay (2) | Change signers (3) |
|---|---:|---|---|
| Owner goes missing in the original policy | 2 | Yes | No |
| Owner goes missing after the team prepares | 3 | Yes | Yes |
| One laptop holds two of the four prepared keys and goes missing | 2 | Yes | No |

[Open the live Testnet demo](https://keyshift.imyearn.workers.dev/). The built-in exercise needs no wallet or sign-in. To try it without sharing any account information, open the simulator and choose **See plan**, then put the two backups on one laptop. All calculations in that exercise run in the browser.

In **Policy test**, each picker lists the device counts in reach across the two setups. If a device edit leaves an existing target out of reach, Keyshift keeps the target and warns you. The test assumes all keys are present before a loss. The approval check below the results uses the switches in Rehearsal.

## Who else needs to check in?

Select **See plan → Practice check-in**. Try Finance, Backup and Reserve. Those three can change signers right now. Lose one of their devices and only two remain. Keyshift recommends the smallest set of additional replies that would survive the loss. Try Owner, then share a laptop in the rehearsal and run the check-in again. With two keys sharing that device, all four replies together still fall short after losing it.

A live check-in uses verified responses, the device groups you enter and the loss budget in **Policy test**. A missing reply never removes authority from the full account. The result expires with the session. A response cannot prove that two keys are independently held.

To run the complete offline check after installing Node 22.12+ and Python 3.11 in a virtual environment, use

```sh
npm ci
python -m pip install -r proof/requirements.txt
npm run check
```

This builds the app, runs both suites and the cross-language comparison, and checks both recordings plus two unsigned drafts. It does not contact Stellar. The parity run includes 1,386 policy cases and a separate 1,386 attendance cases. Python enumerates subsets of up to ten missing replies and compares the minimum count and surviving weight for accounts of 1 to 21 keys. The device export includes the assumptions in format v2. The offline checker still accepts v1.

## Three minutes for a second reviewer

1. Open **Policy test**. Give current and proposed policies the same loss budget. Ask whether changing a number alone could ever work.
2. Select **Review proposed keys**. In the device drill put Backup and Reserve on one laptop. Select **Find feasible thresholds** to see the conflict return. Select **Can device separation fix this?** in each column. One new device suffices in the proposed case. In the original case, no amount of device separation solves the problem.
3. Choose **Testnet evidence → Verify handover offline**. The browser checks three archived check-ins, reconstructs an add-first replacement, and compares its signing bytes with a three-signature Testnet transaction. Use **Compare both receipts** while the records remain available.

For a team handover, one operator describes the policy and failure groups. A reviewer checks the loss budget and who gains authority, then pins the agreed goals in CI. Before a planned rotation, each available signer can check in from their own browser. The coordinator can check a returned envelope against the original draft without submitting it. These are separate checks. A successful check-in never counts as approval of a change.

## A handover check for reviewers

Try **Policy test**. Suppose payroll needs two independent devices, changes need three and both must survive one device going missing. In the example, the strongest two devices hold weight 3. Keeping them from replacing signers alone requires 4, yet losing Owner leaves only 2. No threshold works. The proposed four devices can meet the goals, but adoption still needs the original signers. Put two backups on one laptop and try again.

**Save policy test** omits addresses, signer names, labels and signatures. The distribution of weights across devices can still be sensitive. To repeat a review in CI, commit an approved fixture and pin the goals outside the file. From the project root with Python 3.11+ (standard library only):

```sh
python proof/device_gate.py proof/policy-example.json --require 2 3 1
python proof/device_gate.py proof/policy-example.json --require 2 3 1 --view current
```

The first command passes the proposed design (exit 0), the second finds a conflict (exit 1). Bad input or mismatched pinned goals exits 2. A handover reviewer can substitute an exported file. The file describes a hypothetical design. Check its inputs with a second person. It cannot authenticate the account, enforce future custody or authorize a transaction.

For a minimum of D devices, the strongest D−1 must fall short. To tolerate F losses, losing the strongest F must leave enough weight. Each key belongs to one device, blanks are independent and matching labels are grouped. A proper device subset uses at most 20 of the 21 keys. The full set uses only the 20 heaviest keys. The browser orders devices by total weight. The Python checker independently computes the maximum sum at each subset size. Both report effective requirements after applying the source threshold, a minimum of one and the 255 limit. Device independence is an assumption. Switches model a separate immediate event.

### Minimum number of keys to separate

If the test fails, [the planner](../src/separation.ts) looks for the fewest keys to move onto fresh independent devices while holding signing authority fixed. It lists one example. This model assumes a key is exclusively on its new device and the old device no longer has it. It never changes a wallet, moves key material or prescribes a migration.

For a fixed number of moves from a device, separating the heaviest keys first minimizes concentration. To see why, exchange a separated light key for a heavier key still on the device. The new singleton and the remaining device have the same combined weight as before and neither exceeds the old maximum. Thus no largest-k sum increases. Enumerating those prefixes on each shared device covers an optimum. A device with n keys has n choices including no change. With at most 21 keys, the product is at most 3⁷ = 2,187. [Tests](../tests/separation.test.ts) compare minimum counts to exhaustive moves across 200 weighted layouts, plus a 21-key case.

**What a team can check today.** [LOBSTR’s published setup](https://lobstr.freshdesk.com/support/solutions/articles/151000001277-lobstr-vault-multisig-setup-details) describes three ordinary keys of weight 10 and thresholds of 20 or 30. The [simplified exercise](../proof/three-keys.json) fixes the ordinary keys at 10 each and all three thresholds at 20. Leave out the wallet-specific marker and assume two keys share a laptop. One outage blocks both operations, and that one device can authorize both alone. Separating one key addresses both failures. The rehearsal makes no claim about a particular wallet’s actual devices.

```sh
python proof/device_gate.py proof/three-keys.json --require 2 2 1 --view current
python proof/device_gate.py proof/three-keys.json --require 2 2 1
```

Expect exit 1 then 0. A similar 2-of-3 pattern appears in [Syklo’s description of escrow](https://syklo.io/en/). Keyshift answers a narrower question about available weight. The rules for settling a dispute still come from the service. Neither team has participated in testing.

## Check a returned envelope

On **See plan**, rebuild the preparation. Withhold the last archived signature, then check the complete record. The exact same signing bytes move from weight 2 to 3 as Finance joins. For a newly built draft, paste a previously signed Testnet envelope to verify its bytes, account, unique signatures, old policy, weight, expiration and sequence. Only the account identifier is sent to Testnet. The envelope is not uploaded or stored. A weight check does not guarantee ledger acceptance. Recheck fee, balances, time bounds and any surplus signatures. This tool does not collect transaction signatures or submit transactions.

## Verify a real Testnet handover

Choose **Testnet evidence → View second run**. Verify the three archived replies and rebuild the account setup and replacement offline. Then compare the [setup](https://horizon-testnet.stellar.org/transactions/9988b4c563addc313cfff68d0df270ef22aac1a3d8746d20676e0605c3a978f3) and [swap](https://horizon-testnet.stellar.org/transactions/d8ea9c5a15a05e92ea5f161accc87bb7c43021802d1fc407937feb9a52a35a4b) with Horizon. Four isolated browser sessions and a Python companion used disposable SDK keys. No external users participated. [Both recordings and reproduction steps](../proof/README.md#reproduced-end-to-end-on-stellar-testnet) are available even after a Testnet reset.

For a pending draft, Keyshift requires positive time remaining at the latest ledger close. It never relies on a second close within the same whole second.

## How to run

Use Node.js 22.12+ (tested with 22.23.2 and npm 10.9.8) and a recent browser with Web Crypto. From the repository root in a shell supporting `&&`, run

```sh
npm ci && npm run dev
```

Open [Keyshift on localhost](http://127.0.0.1:5193/). In Windows PowerShell 5, run the two commands on separate lines with `npm.cmd`. No environment variables, API credentials, wallet, extension, Python or XLM are needed to try the demo. The SDK, fonts and example records are bundled locally.

## Try it in a minute

Open the [simulator](https://keyshift.imyearn.workers.dev/#lab) or use **Simulator** from the walkthrough.

1. Start with **Owner** missing. Finance and Backup have 2 units of weight. Sending a payment requires 2 and changing a signer requires 3. Click either action for a sufficient signing set or a shortfall.
2. Select **See plan**. With four equal-weight signers, every single-key loss leaves 3. Finance and Backup alone cannot install that policy. Select **Simulate return** to rehearse the approval. This changes availability only. The proposal stays a local draft. Review who gains signing power and who loses it.
3. Click **Rebuild preparation from policy**. Inspect the exact hash match for ledger 6298289. Then go to **Device drill** and select **Put Backup and Reserve on one laptop**. The minimum device losses needed to block replacement falls from two to one. **Replay this loss** or export the report for a team review.
4. Stay on **Proposed** in the demo (four keys). **Practice check-in** creates disposable keys for the displayed weights. Try Finance, Backup and Reserve. Each signs a fresh off-chain message in memory. No archived key is used. A confirmed close clears the session.
5. Open **Testnet evidence**. Check eight historical signatures locally, then click **Compare with Horizon** to read the four public receipts. The failed attempt has no ledger receipt.

## From rehearsal to a reviewable change

The browser derives one or two `SetOptions` operations from the difference between two policies. In **Testnet evidence**, rebuild either change from the archive. Keyshift takes the preceding successful sequence, original fee and time bounds, then compares the entire signing payload and Testnet digest with the recorded transaction. It verifies the original signatures under the old threshold. Historical drafts have expired.

To build a fresh **unsigned** draft, load a Testnet G-address under your control, select **Proposed**, open **Edit proposal** and change weights or add a public Testnet signer. Apply locally and choose **Build unsigned XDR**. Simulated identifiers work only for analysis. The browser re-reads the signing policy, checks available current weight and the resulting payment and change thresholds, then checks native selling liabilities, sponsorship counters, reserve and base fee using integer stroops. Choose 15 minutes or 3 minutes from the latest ledger close. Save JSON for independent review, or use **Copy Base64 XDR** with a Testnet envelope viewer. No third-party viewer receives your data automatically. The web app cannot sign or submit that transaction. The network passphrase is external to Stellar XDR. The exported JSON identifies Testnet and includes the digest.

**Swap an ordinary signer.** In Proposed remove one non-master and add one new public key, leaving every other weight and threshold unchanged. The resulting draft adds the new key before removing the old one. Both operations are [atomic](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions). The intermediate account needs a free signer slot and one extra base reserve. The preflight budgets two base fees. The [two-operation sample](../proof/swap-example.json) came from the browser using disposable demo addresses. Neither draft was signed or submitted. Never use demo keys for custody.

**Second-person review.** A colleague can independently rebuild every byte from the exported fields in Python without a network connection. For the bundled example, use a Python 3.11+ virtual environment and run

```sh
python -m pip install -r proof/requirements.txt
python -I -B proof/review_draft.py proof/draft-example.json
python -I -B proof/review_draft.py proof/swap-example.json
```

This [browser export](../proof/draft-example.json) models adding the demo’s recipient address at weight 1. The disposable recipient key was discarded. This draft was never submitted and is not included in the four receipts. Substitute a downloaded JSON file to check your own draft. Compare the account, proposed keys, weights, fee and time bound with the actual intended change independently. Matching fields alone cannot establish intent, availability of a key, original network or inclusion.

## What happened on Testnet

The source was [GCAFC4…L3XUW](https://horizon-testnet.stellar.org/accounts/GCAFC4H57WDOBEJNNRV3HSZ544P6S524YC34PT2O5FY537QDNLHL3XUW). Click a ledger number to inspect the transaction.

| Stage on December 17, 2026 | Result | Transaction hash |
|---|---|---|
| Set up the team | [6298284](https://horizon-testnet.stellar.org/transactions/2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36) | `2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36` |
| Finance and Backup pay one test stroop | [6298285](https://horizon-testnet.stellar.org/transactions/cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89) | `cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89` |
| The same pair try to add Reserve | HTTP 400, `op_bad_auth` | No inclusion or fee observed |
| Owner and Finance prepare the policy | [6298289](https://horizon-testnet.stellar.org/transactions/98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d) | `98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d` |
| Finance, Backup and Reserve disable master weight and add Replacement | [6298290](https://horizon-testnet.stellar.org/transactions/2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e) | `2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e` |

All four confirmed transactions used the same account ID. The pre-inclusion refusal is a client observation. The next transaction reused its sequence number. The roles label separately generated test keys controlled by the demo script. No separate people or real treasury are implied. No secret keys were retained.

## Use an account snapshot

**Load account** reads a public Testnet G-address from Horizon. Loading the example’s latest state shows the policy *after* replacement while the record is available. The **Current** tab starts from the snapshot. To model a change without replacing that baseline, edit **Proposed**. Renaming a signer or assigning a device keeps the original snapshot. Each signer has at most one device label. Blank labels assume separate devices. A device loss takes every key bearing its label offline. The counts cover combinations and make no assumption about their likelihood. The switch positions are assumptions. A proposed signer is assumed available only if the change has already been adopted.

On **Current**, choose **Start check-in**. To work across devices, select an active signer, open **Invite this signer on another device** and send the copied invitation privately. On a second device, open **Load account → Join a check-in**. Check the invitation against Testnet and confirm both addresses and the full text with the coordinator through a trusted channel. Use the explicit Varial message button or a separate SEP-0053 tool. Return the Base64 response to the coordinator privately. Each response is tied to this challenge and counted once. An invitation cannot establish the sender’s identity. Closing the coordinator dialog clears this session.

 The app re-reads Horizon on opening and after each valid response. An unconfirmed or changed policy stops the session. Results describe the last successful read. For a local signer you can explicitly request a Testnet message signature with Varial (formerly Freighter). On 17 December 2026, we verified one SEP-0053 message from the unmodified Varial 5.54.0 extension in a clean Chromium profile against a disposable Testnet account on a local build. The verified weight was 1. The account sequence was unchanged. This exercise covered a single signer. It did not test a multi-person handoff. Have each signer check the account, policy, nonce and timestamps and sign the exact UTF-8 text in their own [SEP-0053](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md) tool. Use LF line endings, no trailing newline, and standard Base64 for the 64-byte signature. Never enter a private key. A successful check-in shows access to the key during this 15-minute session. One key counts once. The temporary attendance analysis leaves the switches and history unchanged. Refresh the snapshot if the account has changed. Message signing does not establish identity, continued custody or consent to a transaction.

The app only reads the fixed Testnet Horizon endpoint on demand. The local Varial extension is contacted only through its explicit message button. Exported reports contain addresses, labels and hypothetical losses. Review them before sharing. Live signatures stay out of exports. There is no storage backend. Testnet resets can remove the account and history. Archived signatures remain verifiable offline, but the archive alone cannot establish ledger inclusion.

## Scope and checks

- [Authorization model](../src/engine.ts) covers classic Stellar accounts with the same transaction and operation source and ordinary Ed25519 signers. It uses the source threshold, the relevant operation threshold and at least one matching key. At most 20 signatures fit an envelope. The gauge shows assumed online weight. When only part of that weight fits the signature limit, the app displays the usable amount separately. See [Stellar signatures](https://developers.stellar.org/docs/learn/fundamentals/transactions/signatures-multisig) and [operation thresholds](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations).
- [Authority comparison](../src/authority.ts) finds a smallest example of a team that can act under one policy but could not under the other. It keeps the lowest previous weight for each team size and capped new weight. Examples assume all keys are available. Testing whether the current team can approve a change is a separate check.
- Allowed means sufficient signing weight. The draft check covers one non-master change plus optional threshold and master updates, or one isolated non-master swap. It excludes fee bumps and new sponsorship. It assumes a new signer needs one base reserve and checks funds before any reserve release. A changed sequence, surge fees, extra preconditions, network limits or subsequent account changes can still prevent inclusion. This is a snapshot, not an execution guarantee. It excludes Soroban authorization, fee bumps, other signer types and extra signers. It cannot recover a lost key.
- Run `npm test` and `npm run build`. The tests include threshold combinations, exhaustive subset comparisons, the official message vectors and the signed archive. Use `npm run preview` to serve the built app at [port 4193](http://127.0.0.1:4193/).
- The [independent Python verifier](../proof/README.md) checks hashes, signatures, source, operation fields and result XDR. Its optional online mode uses read-only queries. The separate opt-in scripts run.py and team_demo.py submit only on new Testnet accounts.

A zero threshold still requires a matching key in the supported classic Ed25519 case. See [Stellar Core’s signature check](https://github.com/stellar/stellar-core/blob/c4e35bff4335adde8cffa817db2cce77d7e9319a/src/transactions/SignatureChecker.cpp#L81-L140). The calculator holds the low threshold fixed. A high source threshold can constrain both operations, so review changes to all three thresholds together. The [ledger clock](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions) governs inclusion. Reviewing an envelope compares its limit with the latest close and checks for clock drift. The next close can still be too late.

## Design and related work

- Stellar SDK contributors describe the need for [multisig readiness](https://github.com/stellar/js-stellar-sdk/issues/1606) and a [worked example](https://github.com/stellar/js-stellar-sdk/issues/1520). These public requests motivate the drill. They do not constitute user adoption or endorsement.
- [SignerReach](https://github.com/signerreach/signerreach) covers ordered plans with declared availability. [SaviTools](https://github.com/Savitura/Savitools) has a single-key analysis. Keyshift keeps a narrower single-operation scope and combines a message check-in, device-level failures, examples of changed authority and independently reproducible drafts.
- The [multi-site failure model](https://www.sysnet.ucsd.edu/sysnet/miscpapers/flavio-hotdep05.pdf) motivates grouping related failures. The [key recovery survey](https://arxiv.org/abs/2608.07104) distinguishes restoring authority from recovering secret material. The [Security Alliance guide](https://github.com/security-alliance/frameworks/blob/develop/docs/pages/wallet-security/secure-multisig-best-practices.mdx) emphasizes operational independence and rehearsal.
- [Reserve and liability rules](https://developers.stellar.org/docs/learn/fundamentals/lumens) and [sponsorship](https://developers.stellar.org/docs/build/guides/transactions/sponsored-reserves) inform the draft preflight.

## License

[MIT](../LICENSE). Dependencies retain their respective licenses.
