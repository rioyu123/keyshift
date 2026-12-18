import { afterEach, describe, it, expect, vi } from 'vitest'
import { Networks, Transaction, Keypair } from '@stellar/stellar-sdk/base'
import { compileChange, previewLive, reconstruct, reserveCheck } from '../src/plan'
import {
  start,
  original,
  prepared,
  keys,
  savePolicy,
  samePolicy,
  gaugeValues,
  checkFresh,
} from '../src/model'
import { signCheckin } from '../src/wallet'
import receipts from '../proof/results.json'
import { createDrill, verifyCheckin } from '../src/attendance'
const meta = { sequence: '27050919505952770', fee: '100', maxTime: 1797515269 }
const live = { ...start, source: 'Testnet' as const, offline: [], readAt: '2026-12-17T13:44:39Z' }
const acct = {
  sequence: meta.sequence,
  account_id: keys.Owner,
  balances: [{ asset_type: 'native', balance: '3.0000100', selling_liabilities: '0.5000000' }],
  num_sponsoring: 1,
  num_sponsored: 1,
  subentry_count: 2,
  thresholds: { low_threshold: 1, med_threshold: 2, high_threshold: 3 },
  signers: original.signers.map((s) => ({
    key: s.id,
    weight: s.weight,
    type: 'ed25519_public_key',
  })),
}
const clock = {
  sequence: 123,
  base_fee_in_stroops: 100,
  base_reserve_in_stroops: 5000000,
  closed_at: new Date().toISOString(),
}
afterEach(() => vi.unstubAllGlobals())
describe('transaction plans', () => {
  it('builds an add-first atomic swap, accounting for both operation fees and peak reserve', async () => {
    const proposed = {
      ...original,
      signers: original.signers.map((s) =>
        s.id === keys.Backup ? { ...s, id: keys.Reserve, name: 'Reserve' } : s,
      ),
    }
    const plan = { ...live, proposed }
    const row = structuredClone(acct)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        Response.json(url.includes('/accounts/') ? row : { _embedded: { records: [clock] } }),
      ),
    )
    await expect(previewLive(plan)).rejects.toThrow('Short by 100')
    row.balances[0].balance = '3.0000200'
    const r = await previewLive(plan)
    expect(r.build.maxTime).toBe(Math.floor(Date.parse(clock.closed_at) / 1000) + 900)
    expect((await previewLive(plan, 180)).build.maxTime).toBe(r.build.maxTime - 720)
    expect(r.reserve.neededStroops).toBe('5000200')
    const tx = new Transaction(r.build.unsigned, Networks.TESTNET)
    expect(tx.signatures).toHaveLength(0)
    expect(tx.fee).toBe('200')
    expect(tx.operations).toEqual([
      { type: 'setOptions', signer: { ed25519PublicKey: keys.Reserve, weight: 1 } },
      { type: 'setOptions', signer: { ed25519PublicKey: keys.Backup, weight: 0 } },
    ])
    const others = Array.from({ length: 18 }, (_, i) => ({
      id: Keypair.random().publicKey(),
      name: 'Other ' + i,
      weight: 1,
      master: false,
    }))
    expect(() =>
      compileChange(
        { ...original, signers: original.signers.concat(others) },
        { ...proposed, signers: proposed.signers.concat(others) },
        meta,
      ),
    ).toThrow('No free signer slot')
  })
  it.each(['rebalance', 'replace'] as const)(
    'rebuilds the recorded %s from before and after policies',
    (stage) => {
      const r = reconstruct(stage)
      expect(r.build.hash).toBe(receipts.steps.find((s) => s.id === stage)!.hash)
      expect(r.weight).toBe(3)
      const decoded = new Transaction(r.build.unsigned, Networks.TESTNET)
      expect(decoded.signatures).toHaveLength(0)
      expect(decoded.operations).toHaveLength(1)
      expect(decoded.operations[0]).toMatchObject({
        type: 'setOptions',
        masterWeight: stage === 'rebalance' ? 1 : 0,
        signer: {
          ed25519PublicKey: stage === 'rebalance' ? keys.Reserve : keys.Replacement,
          weight: 1,
        },
      })
    },
  )
  it('builds an unsigned draft using only read requests for a current account', async () => {
    const fetcher = vi.fn(async (url: string) =>
      Response.json(url.includes('/accounts/') ? acct : { _embedded: { records: [clock] } }),
    )
    vi.stubGlobal('fetch', fetcher)
    const r = await previewLive(live)
    expect(r.reserve.neededStroops).toBe('5000100')
    expect(r.build.sequence).toBe('27050919505952771')
    expect(fetcher).toHaveBeenCalledTimes(2)
    for (const [url] of fetcher.mock.calls)
      expect(url).toMatch(/^https:\/\/horizon-testnet\.stellar\.org\/(accounts|ledgers)/)
  })
  it('does not count the proposed signer when approving its own addition', async () => {
    await expect(previewLive({ ...live, offline: [keys.Owner] })).rejects.toThrow('current keys')
    await expect(previewLive(start)).rejects.toThrow('Load')
  })
  it('encodes threshold, signer removal and master changes together', () => {
    const p = { ...original, high: 2, signers: original.signers.slice(0, 2) }
    const tx = compileChange(original, p, meta)
    expect(new Transaction(tx.unsigned, Networks.TESTNET).operations[0]).toEqual({
      type: 'setOptions',
      highThreshold: 2,
      signer: { ed25519PublicKey: keys.Backup, weight: 0 },
    })
  })
  it('rejects unrepresentable or blocked changes', () => {
    expect(() => compileChange(original, original, meta)).toThrow('No key')
    expect(() => compileChange(original, { ...prepared, high: 10 }, meta)).toThrow('block')
    expect(() =>
      compileChange(
        original,
        { ...prepared, signers: prepared.signers.filter((s) => s.id !== keys.Backup) },
        meta,
      ),
    ).toThrow('one non-master')
    const fake = {
      ...prepared,
      signers: prepared.signers.map((s) =>
        s.id === keys.Reserve ? { ...s, id: 'local-fake' } : s,
      ),
    }
    expect(() => compileChange(original, fake, meta)).toThrow('simulated')
  })
  it('accounts for selling liabilities and sponsored reserves to the last stroop', () => {
    expect(reserveCheck(acct, 5000000, 100, true).freeStroops).toBe('5000100')
    expect(() => reserveCheck(acct, 5000000, 101, true)).toThrow('Short by 1 ')
    expect(() => reserveCheck({ ...acct, num_sponsoring: 2 }, 5000000, 100, true)).toThrow(
      '5000000',
    )
    expect(reserveCheck({ ...acct, num_sponsored: 2 }, 5000000, 100, false).freeStroops).toBe(
      '10000100',
    )
  })
})
describe('snapshot continuity', () => {
  it('preserves a loaded policy and proposal through renames and device annotations', () => {
    const renamed = {
      ...original,
      signers: original.signers.map((s) => ({ ...s, name: s.name + ' A' })),
    }
    const s = savePolicy(live, renamed, { [keys.Backup]: 'Office' })
    expect(s.readAt).toBe(live.readAt)
    expect(s.source).toBe('Testnet')
    expect(s.proposed.signers).toHaveLength(4)
    expect(s.proposed.signers[0].name).toBe('Owner A')
    expect(samePolicy(s.current, original)).toBe(true)
    expect(savePolicy(live, { ...original, medium: 1 }, {}).readAt).toBeUndefined()
  })
  it('restores testnet provenance when a proposal reverts', () => {
    const s = savePolicy(
      { ...live, source: 'Custom', view: 'proposed' },
      structuredClone(original),
      {},
    )
    expect(s.source).toBe('Testnet')
    expect(samePolicy(s.current, s.proposed)).toBe(true)
  })
  it('separates online and signable weight for a 21-key account', () => {
    const signers = Array.from({ length: 21 }, (_, i) => ({
      id: String(i),
      name: 'S' + i,
      weight: 1,
      master: i === 0,
    }))
    expect(gaugeValues({ ...original, signers }, [])).toEqual({ online: 21, total: 21, usable: 20 })
  })
  it('blocks stale policy even with matching addresses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ ...acct, thresholds: { ...acct.thresholds, high_threshold: 4 } }),
      ),
    )
    await expect(checkFresh(original)).rejects.toThrow('policy changed')
  })
})
describe('explicit wallet message only', () => {
  const pair = Keypair.random(),
    id = pair.publicKey()
  const wallet = {
    getNetwork: async () => ({ network: 'TESTNET', networkPassphrase: Networks.TESTNET }),
    isConnected: async () => ({ isConnected: true }),
    requestAccess: async () => ({ address: id }),
    signMessage: vi.fn(async (m: string) => ({
      signedMessage: btoa(String.fromCharCode(...pair.signMessage(m))),
      signerAddress: id,
    })),
  }
  it('rejects a network or signer mismatch before requesting any signature', async () => {
    wallet.signMessage.mockClear()
    await expect(
      signCheckin('example', id, {
        ...wallet,
        getNetwork: async () => ({ network: 'PUBLIC', networkPassphrase: 'other' }),
      }),
    ).rejects.toThrow('Testnet')
    await expect(signCheckin('example', keys.Owner, wallet)).rejects.toThrow('same public')
    expect(wallet.signMessage).not.toHaveBeenCalled()
  })
  it('verifies the exact challenge returned by a simulated wallet', async () => {
    const policy = { ...original, signers: [{ id, name: 'Master', weight: 2, master: true }] }
    const { message } = await createDrill(policy)
    const signed = await signCheckin(message, id, wallet)
    await expect(verifyCheckin(policy, message, id, signed)).resolves.toBeUndefined()
  })
})
it('rejects simulated keys before contacting Horizon', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const proposed = {
    ...prepared,
    signers: prepared.signers.map((s) => (s.id === keys.Reserve ? { ...s, id: 'local-1' } : s)),
  }
  await expect(previewLive({ ...live, proposed })).rejects.toThrow('simulated')
  expect(fetch).not.toHaveBeenCalled()
})
