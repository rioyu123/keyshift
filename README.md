# [![Keyshift · Stellar multisig rehearsal](docs/brand/keyshift.svg)](https://keyshift.rioyu.workers.dev/)

<p align="center">
  <a href="https://keyshift.rioyu.workers.dev/"><strong>Demo</strong></a> · <a href="https://keyshift.rioyu.workers.dev/#lab">Simulator</a> · <a href="https://keyshift.rioyu.workers.dev/#film">24s film</a> · <a href="proof/README.md">Evidence</a>
</p>

**Your team can still pay a supplier. Can it replace a signer?**

Keyshift lets a treasury lead rehearse a Stellar multisig handover before collecting signatures. Check who can approve the change today, then see what the team could still do if a device went missing. Try it without a wallet or funds.

<p align="center">
  <a href="https://developers.stellar.org/docs/learn/fundamentals/transactions/signatures-multisig"><img src="docs/brand/stellar.svg" alt="Stellar Testnet" height="34"></a>
  <a href="https://react.dev/"><img src="docs/brand/react.svg" alt="React 19" height="34"></a>
  <a href="https://www.typescriptlang.org/"><img src="docs/brand/typescript.svg" alt="TypeScript" height="34"></a>
  <a href="https://vite.dev/"><img src="docs/brand/vite.svg" alt="Vite 8" height="34"></a>
  <a href="https://www.python.org/"><img src="docs/brand/python.svg" alt="Python 3.11" height="34"></a>
  <a href="https://vitest.dev/"><img src="docs/brand/vitest.svg" alt="Vitest 5" height="34"></a>
</p>

[![The same lost phone leaves three votes after the team prepares. Payments need two votes and adding a teammate needs three.](docs/maya.png)](https://keyshift.rioyu.workers.dev/)

## A one-minute handover

Open the [simulator](https://keyshift.rioyu.workers.dev/#lab). In this example, two votes authorize a payment and three authorize a signer change.

1. **See plan.** Owner is away. Finance and Backup can pay, but they need Owner to add Reserve. A new signer has no vote yet.
2. **Simulate return.** Owner can now help approve the plan. Moving one vote from Owner to Reserve would also end Owner’s ability to pay alone.
3. **Put Backup and Reserve on one laptop** and **Replay this loss**. The current setup still has three votes. The proposed setup has only two.

[Compare the three reports](docs/handover.md) · [Recheck with Python](docs/handover.md#recheck-with-python-311) · [Read the field guide](docs/guide.md)

<details>
<summary>Prefer the story on the home page? Try Maya’s phone.</summary>

1. **Maya loses her phone.** Her key held two votes. Leo and Sam have one each. Together they can pay a supplier (two votes) but can’t add Ava (three).
2. **Go back a day.** Select **Try a safer setup**, **Move 1 vote to Ava**, then **Replay the loss**. Maya and Leo can approve the move together. Now the team keeps three votes if Maya loses her phone, but she can’t pay alone.
3. **Switch Leo’s phone off too.** Open **Compare setups**. Sam and Ava can still pay.

If Sam’s phone goes offline too, Ava has just one vote left. Neither action can be approved.

</details>

## What ran on Stellar

On December 17, 2026, two disposable keys paid one stroop on Stellar Testnet. The same pair couldn’t add a signer. That attempt returned `op_bad_auth` before inclusion and has no ledger receipt. The owner then helped move one vote to a new key. Three other keys could now replace the owner’s signing authority on the same account.

[Setup · `2cdb0fef`](https://horizon-testnet.stellar.org/transactions/2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36)  ·  [Payment · `cffb4f83`](https://horizon-testnet.stellar.org/transactions/cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89)  ·  [New weights · `98caa26f`](https://horizon-testnet.stellar.org/transactions/98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d)  ·  [Replacement · `2401e29d`](https://horizon-testnet.stellar.org/transactions/2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e)

[All eight receipts and offline checks](proof/README.md) include two more handovers. The saved envelopes let you verify signatures even after a Testnet reset.

## Engineering

- **Signing authority.** The [Stellar authorization model](src/engine.ts) checks each action separately and accounts for the 20-signature limit.
- **Shared devices.** The [threshold calculator](src/limits.ts) groups keys by device and finds which thresholds survive a loss.
- **Signer availability.** The [check-in planner](src/readiness.ts) caps each device’s contribution to find the fewest additional replies the team needs.
- **Device separation.** A [bounded search](src/separation.ts) finds the fewest moves to fresh devices while keeping signer weights fixed.

[Research notes](docs/methods.md) connect dependent failures, top‑k sums and greedy allocation to the code. Small exhaustive searches check the results on [350 readiness cases](tests/readiness.test.ts) and [200 device placement cases](tests/separation.test.ts).

The browser uses React, TypeScript and Radix Select, built with Vite. Vitest runs the browser logic and component tests. The Stellar JavaScript SDK reads Horizon data and decodes XDR transaction envelopes. Optional wallet check-ins use the Freighter API and [SEP-0053](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md). The Python Stellar SDK independently verifies [saved transactions](proof/verify.py) and [drafts](proof/review_draft.py).

## How to run

Use Node.js 22.12+, npm and a browser with Web Crypto. From the repository root, run

```sh
npm ci && npm run dev
```

Open [localhost:5193](http://127.0.0.1:5193/). No environment variables or API keys are required. In Windows PowerShell 5, run each command on its own line using `npm.cmd`.

The demo and fonts are bundled locally. Live lookups and receipt checks use Stellar Testnet Horizon.

## Run the checks

After `npm ci`, activate a Python 3.11 virtual environment and run

```sh
python -m pip install -r proof/requirements.txt
npm run check
```

This builds the app, tests the TypeScript and Python implementations against each other, and checks saved receipts and unsigned drafts offline. Set `KEYSHIFT_PYTHON` to choose a different interpreter. The [evidence guide](proof/README.md) covers offline verification, read-only comparisons and optional Testnet transactions.

## Scope

The demo team is fictional. Use the simulator to compare hypothetical setups or load a **Testnet** account. It supports classic Stellar accounts with Ed25519 signers and one source for the transaction and its operations. You can export an unsigned draft and inspect a returned envelope locally. The browser never submits transactions or recovers lost keys.

A wallet check-in signs a short-lived message. It grants no transaction approval and cannot establish that devices are independent. Check reports for sensitive identifiers before sharing. Fees, reserves, balances and ledger conditions can still prevent execution.

## License

[MIT](LICENSE) © 2026 Keyshift contributors. See [third-party notices](docs/notices.md) for fonts, icons and dependencies.
