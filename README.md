# Keyshift

**Could your team still replace a signer if someone lost a phone?**

Keyshift lets Stellar treasury teams rehearse a lost device or a signer handover. See how the same two votes can be enough to pay a supplier but fall short of adding a signer. No wallet or funds required.

[Try the demo](https://keyshift.rioyu.workers.dev/) · [Open the simulator](https://keyshift.rioyu.workers.dev/#lab) · [Watch the 24-second film](https://keyshift.rioyu.workers.dev/#film) · [Verify the Testnet records](proof/README.md)

[![The same lost phone leaves three votes after the team prepares. Payments need two votes and adding a teammate needs three.](docs/maya.png)](https://keyshift.rioyu.workers.dev/)

## How to run

Use Node.js 22.12+, npm and a browser with Web Crypto. From the repository root, run

```sh
npm ci && npm run dev
```

Open [localhost:5193](http://127.0.0.1:5193/). No environment variables or API keys are required. In Windows PowerShell 5, run each command on its own line using `npm.cmd`.

The demo and fonts are bundled locally. Live lookups and receipt checks use Stellar Testnet Horizon.

## Try it in a minute

1. **Maya loses her phone.** Her key held two votes. Leo and Sam have one each. Together they can pay a supplier (two votes) but can’t add Ava (three).
2. **Go back a day.** Select **Try a safer setup**, **Move 1 vote to Ava**, then **Replay the loss**. Maya and Leo can approve the move together. Now the team keeps three votes if Maya loses her phone, but she can’t pay alone.
3. **Switch Leo’s phone off too.** Open **Compare setups**. Sam and Ava can still pay.

| Unavailable phones | Original votes | With Ava | What the new team can approve |
| --- | ---: | ---: | --- |
| Maya | 2 | 3 | Payments and signer changes |
| Maya and Leo | 1 | 2 | Payments only |
| Maya, Leo and Sam | 0 | 1 | Neither |

The [laptop exercise](https://keyshift.rioyu.workers.dev/#devices) asks a different question. What if two of your three keys live on the same device?

## What ran on Stellar

On December 17, 2026, two Testnet keys paid one stroop but couldn’t add a signer. The owner helped move one vote to a new key. Three other keys could then replace the owner’s signing authority on the same account.

| Action | Stellar Testnet transaction |
| --- | --- |
| Set up the account | [`2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36`](https://horizon-testnet.stellar.org/transactions/2cdb0fefc63c20f90dbf70dae44ff1fcce751a47be125d922a5ca588840b5a36) |
| Pay with Finance and Backup | [`cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89`](https://horizon-testnet.stellar.org/transactions/cffb4f832303cc5843bcf1fe3fb6ef104fd4cda1efeb4cdfe61afe7e1f002f89) |
| Move one vote to Reserve | [`98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d`](https://horizon-testnet.stellar.org/transactions/98caa26f8d23ed10b1e519d8b97683d053f6bc86612758d3a47e446a7c875e9d) |
| Disable the original master weight and add a replacement | [`2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e`](https://horizon-testnet.stellar.org/transactions/2401e29da9d27d950db547f174b528e142b356813c6ea9be68ec87f06622790e) |

The failed signer change returned `op_bad_auth` before inclusion. It has no ledger receipt. [Two more handovers](proof/README.md#reproduced-end-to-end-on-stellar-testnet) each have setup and swap receipts. Testnet can reset, so we archived the public envelopes and included offline checks.

## Review a real handover plan

In the [simulator](https://keyshift.rioyu.workers.dev/#lab), group keys by device, compare thresholds and check whether current signers can approve a proposed change. You can export an unsigned draft and inspect a returned envelope locally. The browser never submits transactions.

The team is fictional. Testnet runs used disposable keys. Practice check-ins stay local. A live check-in signs a short-lived message. It authorizes no transaction and cannot prove that keys are on separate devices.

Keyshift supports classic Stellar accounts with Ed25519 signers and a single source for the transaction and its operations. Even with enough signing weight, fees, reserves, balances or ledger conditions can prevent execution. See the [field guide](docs/guide.md) for limits and examples.

## Run the checks

After `npm ci`, activate a Python 3.11 virtual environment and run

```sh
python -m pip install -r proof/requirements.txt
npm run check
```

This builds the app, tests the TypeScript and Python implementations against each other, and checks saved receipts and unsigned drafts offline. Set `KEYSHIFT_PYTHON` to choose a different interpreter. The [evidence guide](proof/README.md) covers offline verification, read-only comparisons and optional Testnet transactions.

## License

[MIT](LICENSE) © 2026 Keyshift contributors. See [third-party notices](docs/notices.md) for fonts, icons and dependencies.
