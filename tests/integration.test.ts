import { describe, it, expect, vi, afterEach } from 'vitest'
import { compareReceipts, receipts, verifyArchive } from '../src/archive'
import { commonLoss, fetchAccount, keys, original, prepared, report, start } from '../src/model'
import { gained } from '../src/authority'
import { assess, type Policy } from '../src/engine'
import envelopes from '../proof/envelopes.json'
import outcomes from '../proof/outcomes.json'

afterEach(() => vi.unstubAllGlobals())
describe('Testnet archive', () => {
  it('verifies eight real signatures and never claims a receipt for the denial', () => {
    const rows = verifyArchive()
    expect(rows.map((r) => r.id)).toEqual(['setup', 'payment', 'rebalance', 'replace'])
    expect(rows.flatMap((r) => r.signed)).toHaveLength(8)
    expect(rows[1].signed.sort()).toEqual([keys.Finance, keys.Backup].sort())
    expect(rows[3].signed.sort()).toEqual([keys.Reserve, keys.Finance, keys.Backup].sort())
    expect(report(start).demonstrationOnly![2]).toMatchObject({
      hash: null,
      ledger: null,
      url: null,
      status: 'rejected',
    })
  })
  it('rejects a substituted envelope even if the returned hash looks right', async () => {
    const stub = vi.fn(async (url: string) => {
      const s = receipts.find((r) => url.endsWith(r.hash))!
      const id = s.id as keyof typeof envelopes
      return Response.json({
        hash: s.hash,
        ledger: s.ledger,
        successful: true,
        source_account: keys.Owner,
        created_at: s.closedAt,
        fee_charged: String(s.feeChargedStroops),
        source_account_sequence: s.sequence,
        operation_count: s.operationCount,
        envelope_xdr: envelopes[id === 'payment' ? 'setup' : id],
        result_xdr: outcomes[id],
      })
    })
    vi.stubGlobal('fetch', stub)
    await expect(compareReceipts(new AbortController().signal)).rejects.toThrow('payment')
    expect(stub).toHaveBeenCalledTimes(4)
  })
  it('rejects invalid checksums locally and account mismatches after a read', async () => {
    const stub = vi.fn(async () =>
      Response.json({
        account_id: keys.Backup,
        thresholds: { low_threshold: 1, med_threshold: 2, high_threshold: 3 },
        signers: [{ type: 'ed25519_public_key', key: keys.Backup, weight: 1 }],
      }),
    )
    vi.stubGlobal('fetch', stub)
    await expect(fetchAccount(keys.Owner.slice(0, -1) + 'A')).rejects.toThrow('valid')
    expect(stub).not.toHaveBeenCalled()
    await expect(fetchAccount(keys.Owner)).rejects.toThrow('mismatch')
  })
})
describe('Planning before a loss', () => {
  it('distinguishes an installable policy from a workable hypothetical result', () => {
    const r = report(start)
    expect(r.current.payment.allowed).toBe(true)
    expect(r.canAuthorizePolicyChange).toBe(false)
    expect(r.proposed.rotation.allowed).toBe(true)
    expect(r.proposed.singleLoss.every((row) => row.rotation.allowed)).toBe(true)
    expect(report({ ...start, offline: [] }).canAuthorizePolicyChange).toBe(true)
  })
  it('exposes a correlated failure hidden from single-key results', () => {
    const [loss] = commonLoss(prepared, { [keys.Backup]: 'Laptop', [keys.Reserve]: '  laptop ' })
    expect(loss.available).toBe(2)
    expect(loss.payment.allowed).toBe(true)
    expect(loss.rotation.allowed).toBe(false)
  })
  it('identifies changes in which teams have authority, with no threshold reduction', () => {
    expect(gained(original, prepared, 'rotation')).toEqual({
      ids: [keys.Finance, keys.Backup, keys.Reserve],
      before: 2,
      after: 3,
    })
    expect(gained(prepared, original, 'payment')?.ids).toEqual([keys.Owner])
    expect(gained(original, original, 'payment')).toBeNull()
  })
  it('never invents an approval from 21 unit-weight keys', () => {
    const signers = Array.from({ length: 21 }, (_, i) => ({
      id: String(i),
      name: 'S' + i,
      weight: 1,
      master: i === 0,
    }))
    const p = { ...original, signers, high: 22 }
    expect(gained(p, { ...p, high: 21 }, 'rotation')).toBeNull()
    expect(gained(p, { ...p, high: 20 }, 'rotation')?.ids).toHaveLength(20)
  })
  it('agrees with exhaustive subset checks for small policies, including threshold changes', () => {
    let seed = 1473
    function rnd(n: number) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return (seed >>> 8) % n
    }
    const policies = (): Policy => ({
      ...prepared,
      low: rnd(5),
      medium: rnd(9),
      high: rnd(10),
      signers: prepared.signers.map((s) => ({ ...s, weight: rnd(5) })),
    })
    for (let i = 0; i < 256; i++) {
      const a = policies(),
        b = policies()
      for (const action of ['payment', 'rotation'] as const) {
        const teams = Array.from({ length: 16 }, (_, mask) => {
          const absent = b.signers.filter((_, j) => !(mask & (1 << j))).map((s) => s.id)
          return {
            size: 4 - absent.length,
            gain: !assess(a, absent)[action].allowed && assess(b, absent)[action].allowed,
          }
        }).filter((t) => t.gain)
        const choice = gained(a, b, action)
        expect(choice?.ids.length ?? Infinity).toBe(Math.min(...teams.map((t) => t.size)))
        if (choice) {
          const absent = b.signers.filter((s) => !choice.ids.includes(s.id)).map((s) => s.id)
          expect(assess(a, absent)[action].allowed).toBe(false)
          expect(assess(b, absent)[action].allowed).toBe(true)
        }
      }
    }
  })
})
