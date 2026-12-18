# Keyshift testnet evidence

On December 17, 2026, two signers paid one stroop of test XLM but could not add a new signer. The team then changed the policy **while the original owner was still available**. Under that policy, three other signers could replace the owner's authority, keeping the original account ID.

## Check the saved run

Use Python 3.11 or later in a fresh virtual environment. From the repository root, run these commands.

```sh
python -m pip install -r proof/requirements.txt
python -I -B proof/verify.py
python -B -m unittest discover -s proof -v
```

After dependency installation these checks are offline. The verifier decodes the [envelopes](envelopes.json) and [results in XDR](outcomes.json) with the Stellar SDK. It recomputes each transaction hash using the Testnet passphrase, verifies the Ed25519 signatures against the recorded public keys, and checks the source, sequence, operation fields, signer weights, fees and result codes against the [drill record](results.json). Tests include swapping signer claims, damaging a signature without changing the transaction hash, and misreporting a rejected request as included.

The result XDR and ledger metadata are separate from the signed transaction. While Testnet retains this history, use the read-only check below to compare the four archived receipts with [Stellar Testnet Horizon](https://horizon-testnet.stellar.org/).

```sh
python -I -B proof/verify.py --online
```

Testnet resets can remove transaction history. After that, offline checks still establish signature validity and internal consistency. They cannot independently establish historical inclusion.

## The five requests

The demonstration used one temporary [source account](https://horizon-testnet.stellar.org/accounts/GCAFC4H57WDOBEJNNRV3HSZ544P6S524YC34PT2O5FY537QDNLHL3XUW). The [recipient](https://horizon-testnet.stellar.org/accounts/GC3MOID5FBFZQ2OK4UES4SPYJZQN6YP4KY6OIYMC77KFIL7HF3WG6TKA) began with 2 test XLM and ended the run with 2.0000001. Thresholds were low 1, medium 2 and high 3 throughout the drill after setup. An ordinary payment needs medium authority and a signer change needs high authority. See [Stellar operation thresholds](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations) and [multisig rules](https://developers.stellar.org/docs/learn/fundamentals/transactions/signatures-multisig).

| Step | Signed by | Observation | Testnet ledger |
|---|---|---|---|
| Setup | Owner | Create recipient, set thresholds and weights of Owner 2, Finance 1, Backup 1 | [6298284](https://horizon-testnet.stellar.org/transactions/2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36) |
| Pay | Finance, Backup | Weight 2, sent one stroop to the recipient | [6298285](https://horizon-testnet.stellar.org/transactions/cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89) |
| Attempt to add Reserve | Finance, Backup | Weight 2, HTTP 400 with `tx_failed` / `op_bad_auth` | Rejected before inclusion |
| Prepare | Owner, Finance | Weight 3, reduce Owner to 1 and add Reserve at 1 | [6298289](https://horizon-testnet.stellar.org/transactions/98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d) |
| Replace signing authority | Finance, Backup, Reserve | Weight 3, disable master weight and add Replacement at 1 in one SetOptions operation | [6298290](https://horizon-testnet.stellar.org/transactions/2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e) |

Four included transactions used six operations and 600 test stroops in fees. No threshold was reduced. Replacement is an additional signer. The account's original public key remains its ID and the master weight is zero. Preparation changes the trust model. Any three of the four equal-weight signers can now change the signing policy, and any two can pay. The demonstration makes no recommendation for a particular custody arrangement.

**The denial is a client observation.** Horizon returned the error above, six lookups found no transaction, and the source account sequence stayed unchanged. The next successful transaction reused sequence `27050919505952771`. The denied submission consumed no fee or sequence. Its locally computed hash and claimed signers are recorded for context. There is no ledger link, archived envelope or independently signed receipt for it. A future testnet run could instead return a failed transaction included in a ledger. The script distinguishes that case by checking inclusion and sequence advancement.

## Optional fresh run

This submits five requests and requests free funding from Friendbot. It only targets the fixed [official Stellar Testnet endpoints](https://developers.stellar.org/docs/networks), checks the network passphrase, generates ephemeral keys in memory, never accepts existing wallet keys and saves only public data. All recipient and signer keys are new. Use an empty directory. The program refuses to overwrite the recorded evidence.

```sh
python -I -B proof/run.py --submit-testnet --out fresh-testnet-run
python -I -B proof/verify.py --dir fresh-testnet-run --online
```

The fresh run has different keys, hashes, ledger numbers and times. Verification does not require submitting anything.

## Check the second, independent handover

Use the dependencies above from the repository root. The following checks do not submit transactions.

```sh
python -B proof/verify_handoff.py
python -B proof/verify_handoff.py --online
npm run parity
```

The first command reconstructs the setup and unsigned swap, checks the full signature lists and all three message signatures, including the canonical account policy, and enforces consecutive sequence numbers. The second adds read-only receipt checks. After a Testnet reset only offline evidence may remain. The parity suite feeds 1,386 generated policies to TypeScript and Python and compares both threshold bands, current effective requirements and pass/fail results. It needs Node dependencies and Python on PATH. Override the interpreter with KEYSHIFT_PYTHON if necessary.

### Optional live reproduction

This separate developer harness creates a new disposable Testnet account through Friendbot, submits a fixed setup and an add-first signer swap, and saves public evidence including three demo message signatures. Use it only if you intend to create public Testnet records. It never imports a wallet. Have Chromium for Playwright 1.66.0 available, plus the Python packages above. Start the production preview with npm run build and npm run preview. In another terminal, from the same project root, run:

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright@1.66.0
npx playwright install chromium
node proof/browser_handoff.cjs --submit-testnet fresh-handoff
python -B proof/verify_handoff.py fresh-handoff/handoff.json --online
```

The output directory must be new. The harness uses localhost port 4193 and four new browser contexts including the coordinator. Set KEYSHIFT_CHROMIUM to a trusted local Chromium executable to use an existing installation instead of Playwright’s default binary. The Python companion verifies the exact message structure, fixed accounts, change, sequence, fee, network and time bounds before signing. It accepts no user secrets. The run assumes a base fee of 100 stroops. If network conditions change, it stops. Browser environments and scripts are not independent human participants. Do not use this workflow for a real treasury.

## Reproduced end to end on Stellar Testnet

On December 17, 2026 an automated drill used a fresh account, a coordinator browser, three separate recipient browser contexts and a Python SDK companion holding temporary keys. Each recipient opened an invitation and checked the same policy and message. The companion produced three SEP-0053 responses. Keyshift verified each and accumulated weights 1, 2, 3. A separately rebuilt two-operation draft then came back with two signatures and finally three. Only the companion submitted it. All browser requests to Horizon were reads.

- [Set up four signing keys, ledger 6299267](https://horizon-testnet.stellar.org/transactions/cb9d7dfe0c0d4444745d2b4ca167e34197e9f391713398447525a56f2f927b65)
- [Add the replacement and remove the outgoing signer, ledger 6299270](https://horizon-testnet.stellar.org/transactions/0b98bd950490c5e3250ee1c7be6fc8018082df6f657e4257c838dea170364609)

[Recorded public inputs](handoff.json) and [verification steps](README.md) let another developer repeat the checks. Signatures in this sample came from disposable SDK keys. There were no external participants. The first recording predates the extra ledger-time check. The second used the 0.5.0 build. In **Testnet evidence**, use **View second run** to switch recordings. Verify either offline, then compare its two receipts with Horizon. Version 0.6.0 adds the attendance planner and replays both recordings without creating new transactions. The three messages are off-chain. Their binding can be verified, but their creation times and device independence are not attested.

The 0.7.0 release also checks the signer mapping by original key ID and lets recipients paste invitations with reordered JSON fields. The live envelope review requires positive time remaining at the latest ledger close. This conservative rule avoids relying on a second close in the [same whole second](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/ledgers). It leaves the protocol time bounds unchanged.

### Release verification on the 0.5.0 build

The local production build ran the complete drill again with four isolated Chromium contexts. The coordinator checked the returning signing weight at 2/3 and 3/3, including ledger close time, current account policy and exact sequence. Browser traffic to Horizon consisted of 14 GET requests. The independent Python process submitted [setup at ledger 6299400](https://horizon-testnet.stellar.org/transactions/9988b4c563addc313cfff68d0df270ef22aac1a3d8746d20676e0605c3a978f3) and [the returned swap at ledger 6299403](https://horizon-testnet.stellar.org/transactions/d8ea9c5a15a05e92ea5f161accc87bb7c43021802d1fc407937feb9a52a35a4b). The new [release sample](handoff-release.json) can be checked from the repository root after installing proof/requirements.txt.

```sh
python -B proof/verify_handoff.py proof/handoff-release.json
python -B proof/verify_handoff.py proof/handoff-release.json --online
```

The first command works offline. The second compares both signed envelopes against Testnet Horizon while history is available. Both recordings are bundled for offline verification.

## Check invitations without a network or a wallet

Serve the production build on 127.0.0.1 port 4193 with `npm run preview` after `npm run build`. In another shell, make Playwright available to Node (tested with 1.66 and Edge 158). Run `node proof/browser_checkins.cjs` from the repository root. Set KEYSHIFT_CHROMIUM to the path of a Chromium executable if needed.

One coordinator and four isolated recipient contexts use a synthetic Horizon fixture intercepted by Playwright. All external requests are blocked or mocked. Each invite is reordered, indented and escaped. The account response alternates signer order. Disposable SDK keys sign only the local off-chain check-in. Verify weight 1 through 4 and minimum additional replies 3 through 0. This checks the browser transport and account mapping. It supplies no evidence of real users, wallet compatibility or ledger activity.

An exported policy with no active keys has an empty devices list. The offline checker reports a conflict (exit 1) for this representable state. A device group with no keys is malformed (exit 2).
