# Keyshift

**Can your team still replace a signer if it can still pay a bill?**

Keyshift lets Stellar treasury teams rehearse a lost device or a signer handover before it happens. Start with Maya’s team, switch phones off and compare two ways of assigning signing power. The walkthrough needs no wallet, account or funds.

[Try the demo](https://keyshift.imyearn.workers.dev/) · [Open the simulator](https://keyshift.imyearn.workers.dev/#lab) · [Watch the 24-second laptop example](https://keyshift.imyearn.workers.dev/#film) · [Verify the Testnet records](proof/README.md)

[![The same lost phone leaves three votes after the team prepares. Payments need two votes and adding a teammate needs three.](docs/maya.png)](https://keyshift.imyearn.workers.dev/)

## How to run

Use Node.js 22.12 or newer, npm and a browser with Web Crypto. In the repository root, run

```sh
npm ci && npm run dev
```

Open [localhost:5193](http://127.0.0.1:5193/). No environment variables or API keys are required. For Windows PowerShell 5, run the two commands on separate lines with `npm.cmd`. The examples and fonts are bundled locally. Live account lookups and receipt comparisons use Stellar Testnet Horizon.

## Try it in a minute

1. **Lose Maya’s phone.** Its key carries two votes. Leo and Sam have one each. They can still pay a supplier, but adding Ava needs three votes.
2. **Move one vote before the loss.** Choose **Try a safer setup**, **Move 1 vote to Ava**, then **Replay the loss**. The original signers have to authorize this change while they still can. Maya gives up the ability to pay alone.
3. **Turn Leo’s phone off too.** Expand **Compare setups**. Sam and Ava have two votes together. The original team would have only Sam’s vote left.

| Unavailable phones | Original votes | With Ava | What the new team can approve |
| --- | ---: | ---: | --- |
| Maya | 2 | 3 | Payments and signer changes |
| Maya and Leo | 1 | 2 | Payments only |
| Maya, Leo and Sam | 0 | 1 | Neither |

A different [laptop exercise](https://keyshift.imyearn.workers.dev/#devices) holds the two-of-three payment rule fixed. Moving one key to a separate device changes the outcome when the same laptop goes missing.

## What ran on Stellar

On December 17, 2026, two test keys paid one stroop but could not add a signer. After preparation, the other three keys replaced the owner's signing authority on the same account. The links below open the transaction records on Horizon.

| Action | Stellar Testnet transaction |
| --- | --- |
| Set up the account | [`2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36`](https://horizon-testnet.stellar.org/transactions/2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36) |
| Pay with Finance and Backup | [`cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89`](https://horizon-testnet.stellar.org/transactions/cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89) |
| Move one vote to Reserve | [`98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d`](https://horizon-testnet.stellar.org/transactions/98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d) |
| Disable the original master weight and add a replacement | [`2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e`](https://horizon-testnet.stellar.org/transactions/2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e) |

The earlier attempt to add a signer returned `op_bad_auth` before inclusion. There is no ledger receipt for that attempt. [Two additional handovers](proof/README.md#reproduced-end-to-end-on-stellar-testnet) each have a setup and a swap receipt. Testnet history can reset. The repository includes the public envelopes and independent verification scripts.

## Review a real handover plan

The [simulator](https://keyshift.imyearn.workers.dev/#lab) can group keys by device, compare thresholds, show who gains authority and check whether the current signers can approve a proposed change. It can export an unsigned draft and check a returned envelope locally. The browser never submits transactions.

The people in the examples are fictional. The Testnet scripts used disposable keys. Practice check-ins are local simulations. A live check-in signs a short-lived message and does not approve a transaction. Separate keys can share a device, and a signature alone cannot prove independent custody.

This prototype covers classic Stellar accounts with ordinary Ed25519 signers and a common source for the transaction and operation. It evaluates signing authority. Balances, reserves, fees and ledger state can still prevent execution. See the [field guide](docs/guide.md) for assumptions, review steps and limitations.

## Run the checks

After `npm ci`, activate a Python 3.11 virtual environment and run

```sh
python -m pip install -r proof/requirements.txt
npm run check
```

The check builds the app, runs the TypeScript and Python tests, compares the two implementations and verifies saved receipts and unsigned drafts offline. Set `KEYSHIFT_PYTHON` only if you need a different Python executable. The [evidence guide](proof/README.md) separates offline checks, read-only network comparisons and optional scripts that create fresh Testnet transactions.

## License

[MIT](LICENSE) © 2026 Keyshift contributors. [Third-party notices](docs/notices.md) cover fonts, icons and other dependencies.
