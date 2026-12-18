// Optional opt-in QA for the localhost build only. Synthetic Testnet keys stay in Python.
const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

const url = 'http://127.0.0.1:4193/'
const [flag, out] = process.argv.slice(2)
assert(flag === '--submit-testnet' && out, 'Requires --submit-testnet and a fresh output directory')
fs.mkdirSync(out)

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.KEYSHIFT_CHROMIUM || undefined,
  })
  let worker
  const traffic = []
  async function pageForDrill() {
    const page = await browser.newPage({
      viewport: { width: 1300, height: 1050 },
      locale: 'en-US',
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(20000)
    page.on('dialog', (d) => d.accept())
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url())
      if (
        r.request().method() !== 'GET' ||
        ![new URL(url).origin, 'https://horizon-testnet.stellar.org'].includes(u.origin)
      )
        return r.abort()
      if (u.origin !== new URL(url).origin) traffic.push(u.pathname)
      return r.continue()
    })
    await page.goto(url)
    await page.getByText('Signer rehearsal', { exact: true }).waitFor()
    return page
  }
  const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
  const see = (p, text) => p.getByText(text, { exact: true }).waitFor()
  try {
    const p = await pageForDrill()
    await click(p, 'Load account')
    await see(p, 'Join a check-in')
    worker = spawn(
      process.env.KEYSHIFT_PYTHON || 'python',
      ['-B', path.join(__dirname, 'team_demo.py'), flag],
      { stdio: ['pipe', 'pipe', 'inherit'] },
    )
    const lines = createInterface({ input: worker.stdout })[Symbol.asyncIterator]()
    const receive = async () => {
      const row = await lines.next()
      assert(!row.done, 'Demo companion stopped')
      return JSON.parse(row.value)
    }
    const send = (o) => worker.stdin.write(JSON.stringify(o) + '\n')
    const first = await receive()
    const { keys } = first
    console.log('Testnet setup', first.setup.ledger, first.setup.hash)
    fs.writeFileSync(path.join(out, 'initial.json'), JSON.stringify(first))
    await p.getByLabel('Public address').fill(keys[0])
    await click(p, 'Load from Testnet')
    await click(p, 'Start check-in')
    await see(p, 'Invite this signer on another device')
    await p.locator('details.invite summary').click()
    const signatures = []
    let message
    for (let i = 0; i < 3; i++) {
      await p.getByRole('combobox', { name: 'Signer' }).click()
      await p.locator('[role="option"][aria-description="' + keys[i] + '"]').click()
      const raw = await p.locator('.invite pre').textContent()
      const request = JSON.parse(raw)
      assert.equal(request.signer, keys[i])
      if (message) assert.equal(request.message, message)
      message = request.message
      const recipient = await pageForDrill()
      await click(recipient, 'Load account')
      await click(recipient, 'Join a check-in')
      await recipient.getByLabel('Check-in invitation').fill(raw)
      await click(recipient, 'Check invitation')
      await see(recipient, 'Testnet policy matched')
      assert.equal(await recipient.locator('.invitation pre').textContent(), message)
      assert.equal(await recipient.locator('.invitation code').textContent(), keys[i])
      if (i === 0)
        await recipient.locator('dialog').screenshot({ path: path.join(out, 'invitation.png') })
      await recipient.context().close()
      send(request)
      const { signature } = await receive()
      await p.getByLabel('SEP-0053 signature').fill(signature)
      await click(p, 'Verify signature')
      await see(p, 'Verified weight · ' + (i + 1))
      signatures.push(signature)
    }
    await p.locator('[data-verified="3"]').screenshot({ path: path.join(out, 'quorum.png') })
    console.log(
      'Three recipient contexts matched the invitation. SDK check-ins verified at weights 1, 2 and 3.',
    )
    await click(p, 'Close')
    await click(p, 'Proposed')
    await click(p, 'Edit proposal')
    const short = keys[3].slice(0, 6) + '…' + keys[3].slice(-5)
    const field = p.locator('.fields').filter({ hasText: short })
    assert.equal(await field.count(), 1)
    await field.getByRole('button').click()
    await p.getByPlaceholder('Testnet G-address').fill(keys[4])
    await click(p, 'Add public key')
    await p.getByLabel('Name 4', { exact: true }).waitFor()
    await click(p, 'Apply locally')
    await click(p, 'Build unsigned XDR')
    const download = p.waitForEvent('download')
    await click(p, 'Save unsigned XDR as JSON')
    const draft = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'))
    assert.equal(draft.removeSigner, keys[3])
    assert.equal(draft.options.signer.ed25519PublicKey, keys[4])
    send(draft)
    for (const label of ['Short by 1 · 2/3', 'Required weight met · 3/3']) {
      const { envelope } = await receive()
      await p.getByLabel('Signed Testnet envelope').fill(envelope)
      await click(p, 'Verify returned XDR')
      await see(p, label)
      console.log('Browser verified', label)
    }
    await p.locator('.returned').screenshot({ path: path.join(out, 'returned.png') })
    send({ checked: draft.hash })
    const { swap } = await receive()
    assert.equal(swap.hash, draft.hash)
    console.log('Testnet swap', swap.ledger, swap.hash)
    fs.writeFileSync(
      path.join(out, 'handoff.json'),
      JSON.stringify({ ...first, message, signatures, draft, swap }, null, 2) + '\n',
    )
    console.log(
      'Finished with',
      traffic.length,
      'browser Testnet GETs. Separate Python process made all submissions.',
    )
  } finally {
    worker?.stdin.end()
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 230))
  process.exitCode = 1
})
