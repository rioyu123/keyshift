import { afterEach, expect, it, vi } from 'vitest'
import { Networks, Transaction } from '@stellar/stellar-sdk/base'
import { checkLive, checkReturned, exampleEnvelope } from '../src/envelopeReview'
import { original, prepared, keys } from '../src/model'
import { reconstruct } from '../src/plan'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const draft = reconstruct('rebalance').build
const signed = exampleEnvelope('rebalance', false)

it('recognizes a missing signature without changing transaction bytes', () => {
  for (const stage of ['rebalance', 'replace'] as const) {
    const d = reconstruct(stage).build
    const p = stage === 'rebalance' ? original : prepared
    expect(checkReturned(p, d, exampleEnvelope(stage, true))).toMatchObject({
      weight: 2,
      required: 3,
      shortfall: 1,
    })
    expect(checkReturned(p, d, exampleEnvelope(stage, false))).toMatchObject({
      weight: 3,
      required: 3,
      shortfall: 0,
      redundant: [],
    })
  }
})
it('rejects a different record, different bytes and duplicate or missing signatures', () => {
  expect(() => checkReturned(original, draft, exampleEnvelope('replace', false))).toThrow(/hash/)
  expect(() =>
    checkReturned(original, { ...draft, unsigned: reconstruct('replace').build.unsigned }, signed),
  ).toThrow(/differ/)
  const tx = new Transaction(signed, Networks.TESTNET)
  tx.signatures.push(tx.signatures[0])
  expect(() => checkReturned(original, draft, tx.toXDR())).toThrow(/Duplicate/)
  expect(() => checkReturned(original, draft, draft.unsigned)).toThrow(/No signatures/)
  expect(() => checkReturned(original, draft, 'A'.repeat(8193))).toThrow(/8192/)
})
it('checks the exact sequence and old policy without sending envelope data', async () => {
  vi.useFakeTimers()
  vi.setSystemTime((draft.maxTime - 15) * 1000)
  const raw = {
    account_id: keys.Owner,
    sequence: String(BigInt(draft.sequence) - 1n),
    thresholds: { low_threshold: 1, med_threshold: 2, high_threshold: 3 },
    signers: original.signers.map((s) => ({
      weight: s.weight,
      key: s.id,
      type: 'ed25519_public_key',
    })),
  }
  let offset = 0
  const get = vi.fn(async (_url: string, _opts: RequestInit) => ({
    ok: true,
    json: async () =>
      _url.includes('/ledgers')
        ? { _embedded: { records: [{ closed_at: new Date(Date.now() + offset).toISOString() }] } }
        : raw,
  }))
  vi.stubGlobal('fetch', get)
  await expect(checkLive(original, draft, signed)).resolves.toMatchObject({ shortfall: 0 })
  expect(get.mock.calls.map(([url]) => url)).toContain(
    'https://horizon-testnet.stellar.org/accounts/' + keys.Owner,
  )
  expect(get.mock.calls.every(([, opts]) => opts.body === undefined)).toBe(true)
  offset = 14000
  await expect(checkLive(original, draft, signed)).resolves.toMatchObject({ shortfall: 0 })
  offset = 15000
  await expect(checkLive(original, draft, signed)).rejects.toThrow(/deadline/)
  offset = 16000
  await expect(checkLive(original, draft, signed)).rejects.toThrow(/latest ledger/)
  offset = -125000
  await expect(checkLive(original, draft, signed)).rejects.toThrow(/Ledger time/)
  offset = 0
  raw.sequence = draft.sequence
  await expect(checkLive(original, draft, signed)).rejects.toThrow(/sequence/)
  raw.thresholds.high_threshold = 4
  await expect(checkLive(original, draft, signed)).rejects.toThrow(/policy changed/)
  raw.thresholds.high_threshold = 3
  raw.sequence = String(BigInt(draft.sequence) - 1n)
  vi.setSystemTime(draft.maxTime * 1000 + 1000)
  await expect(checkLive(original, draft, signed)).rejects.toThrow(/deadline/)
  expect(get).toHaveBeenCalledTimes(16)
})
