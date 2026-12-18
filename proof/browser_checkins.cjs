// Localhost only. Simulated account data, disposable SDK keys, no extension.
// No traffic leaves localhost. The synthetic check-ins never touch a ledger.
const { chromium } = require('playwright')
const { Keypair } = require('@stellar/stellar-sdk/base')
const assert = require('node:assert/strict')
const url = 'http://127.0.0.1:4193/'
async function main() {
  const keys = Array.from({ length: 4 }, () => Keypair.random())
  const ids = keys.map((k) => k.publicKey())
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.KEYSHIFT_CHROMIUM || undefined,
  })
  const mock = 'https://horizon-testnet.stellar.org/accounts/' + ids[0]
  const errors = []
  let reads = 0
  const start = async () => {
    const p = await browser.newPage({
      locale: 'en-US',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
    p.setDefaultTimeout(6000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/*', (route) => {
      const req = route.request()
      if (req.method() === 'GET' && req.url().startsWith(url)) return route.continue()
      if (req.method() === 'GET' && req.url() === mock) {
        const signers = ids.map((key) => ({ key, weight: 1, type: 'ed25519_public_key' }))
        if (++reads % 2 === 0) signers.reverse()
        return route.fulfill({
          headers: { 'Access-Control-Allow-Origin': new URL(url).origin },
          json: {
            account_id: ids[0],
            signers,
            thresholds: { low_threshold: 1, med_threshold: 2, high_threshold: 3 },
          },
        })
      }
      errors.push('Unexpected browser request')
      return route.abort()
    })
    await p.goto(url + '#lab')
    await click(p, 'Load account')
    return p
  }
  const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
  const see = (p, text) => p.getByText(text, { exact: true }).waitFor()
  try {
    const host = await start()
    await host.getByLabel('Public address').fill(ids[0])
    await click(host, 'Load from Testnet')
    await click(host, 'Start check-in')
    await host.locator('details.invite summary').click()
    let challenge
    for (const [count, i] of [2, 0, 3, 1].entries()) {
      await host.getByRole('combobox', { name: 'Signer' }).click()
      await host.locator('[role="option"][aria-description="' + ids[i] + '"]').click()
      const { account, signer, message, format } = JSON.parse(
        await host.locator('.invite pre').textContent(),
      )
      assert.equal(account, ids[0])
      assert.equal(signer, ids[i])
      assert.ok(message.startsWith('Keyshift signer check-in v1\n'))
      assert.ok(message.includes('\nNetwork = Stellar Testnet\nAccount = ' + ids[0] + '\n'))
      if (count) assert.equal(message, challenge)
      challenge = message
      const input = JSON.stringify({ account, format, message, signer }, null, 2)
        .replaceAll('\\n', '\\u000a')
        .replaceAll('/', '\\/')
      const recipient = await start()
      await click(recipient, 'Join a check-in')
      await recipient.getByLabel('Check-in invitation').fill(input)
      await click(recipient, 'Check invitation')
      await see(recipient, 'Testnet policy matched')
      assert.equal(await recipient.locator('.invitation pre').textContent(), message)
      assert.equal(await recipient.locator('.invitation code').textContent(), signer)
      const signature = Buffer.from(keys[i].signMessage(message)).toString('base64')
      await recipient.context().close()
      await host.getByLabel('SEP-0053 signature').fill(signature)
      await click(host, 'Verify signature')
      await see(host, 'Verified weight · ' + (count + 1))
      if (count < 3) await see(host, 'Fewest additional check-ins · ' + (3 - count))
    }
    await see(host, 'The replies cover both actions after the selected loss.')
    assert.equal(reads, 10)
    assert.deepEqual(errors, [])
    console.log(
      'PASS: 5 isolated contexts, 10 mocked account reads, 4 message signatures. Minimum additional replies: 3, 2, 1, 0. No wallet or ledger.',
    )
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 300))
  process.exitCode = 1
})
