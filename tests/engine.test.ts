import { describe, expect, it } from 'vitest'
import { assess, drill, fromHorizon, validate } from '../src/engine'
import type { Gate, Policy, Signer } from '../src/engine'

function account(weights = [2, 1, 1], low = 1, medium = 2, high = 3): Policy {
  return {
    low,
    medium,
    high,
    signers: weights.map((weight, index) => ({
      id: 'k' + index,
      name: 'Key ' + index,
      weight,
      master: index === 0,
    })),
  }
}

describe('classic single-source authorization', () => {
  it('distinguishes a successful payment from permission to replace a signer', () => {
    const policy = account()
    const before = JSON.stringify(policy)
    const results = drill(policy)
    expect(
      results.map((r) => [r.lostId, r.available, r.payment.allowed, r.rotation.allowed]),
    ).toEqual([
      ['k0', 2, true, false],
      ['k1', 3, true, true],
      ['k2', 3, true, true],
    ])
    expect(results[0]?.payment).toEqual({
      required: 2,
      allowed: true,
      shortfall: 0,
      quorum: ['k1', 'k2'],
    })
    expect(results[0]?.rotation).toEqual({
      required: 3,
      allowed: false,
      shortfall: 1,
      quorum: [],
    })
    expect(assess(policy, ['k1', 'k2']).payment.quorum).toEqual(['k0'])
    expect(assess(policy, ['k0', 'k1', 'k2']).rotation.shortfall).toBe(3)
    expect(JSON.stringify(policy)).toBe(before)
  })

  it('uses the transaction threshold as a floor, including non-monotone policies', () => {
    const result = assess(account([3], 4, 1, 2), [])
    expect(result.payment).toEqual({ required: 4, allowed: false, shortfall: 1, quorum: [] })
    expect(result.rotation).toEqual(result.payment)
    const inverted = assess(account([1], 1, 2, 1), [])
    expect(inverted.payment.allowed).toBe(false)
    expect(inverted.rotation.allowed).toBe(true)
  })

  it('does not treat zero thresholds as permission to use an absent or disabled key', () => {
    const policy = account([0, 1], 0, 0, 0)
    const live = assess(policy, [])
    expect(live.payment).toEqual({ required: 1, allowed: true, shortfall: 0, quorum: ['k1'] })
    expect(live.rotation).toEqual(live.payment)
    expect(drill(policy).map((r) => r.lostId)).toEqual(['k1'])
    expect(assess(policy, ['k1']).rotation.allowed).toBe(false)
    expect(assess(account([0], 0, 0, 0), []).payment.shortfall).toBe(1)
    expect(drill(account([0]))).toEqual([])
  })

  it('returns a stable, minimum-count signing group without reordering the account', () => {
    const policy = account([1, 5, 3, 3], 1, 5, 8)
    const result = assess(policy, [])
    expect(result.payment.quorum).toEqual(['k1'])
    expect(result.rotation.quorum).toEqual(['k1', 'k2'])
    expect(policy.signers.map((s) => s.weight)).toEqual([1, 5, 3, 3])
  })

  it('limits a 21-key policy to the strongest 20 usable Ed25519 signatures', () => {
    const weights = Array<number>(21).fill(1)
    const capped = assess(account(weights, 1, 20, 21), [])
    expect(capped.available).toBe(20)
    expect(capped.payment.quorum).toHaveLength(20)
    expect(capped.rotation.shortfall).toBe(1)
    weights[20] = 255
    const last = assess(account(weights, 255, 255, 255), [])
    expect(last.available).toBe(274)
    expect(last.rotation.quorum).toEqual(['k20'])
    expect(assess(account(weights, 255, 255, 255), ['k20']).payment.shortfall).toBe(235)
  })
})

function subsets<T>(values: T[]): T[][] {
  return values.reduce<T[][]>(
    (groups, value) => groups.concat(groups.map((group) => [...group, value])),
    [[]],
  )
}

// Exhaustive oracle: try every nonempty signature subset. Check transaction
// authorization and operation authorization independently, without sorting.
function compare(actual: Gate, present: Signer[], low: number, op: number) {
  const candidates = subsets(present)
  const permits = (group: Signer[]) => {
    const total = group.reduce((sum, s) => sum + s.weight, 0)
    return group.length > 0 && total >= low && total >= op
  }
  const accepted = candidates.filter(permits)
  const chosen = present.filter((s) => actual.quorum.includes(s.id))
  const n = accepted.length ? Math.min(...accepted.map((group) => group.length)) : 0
  if (
    actual.allowed !== n > 0 ||
    actual.quorum.length !== n ||
    chosen.length !== n ||
    (n && !permits(chosen))
  ) {
    throw new Error(JSON.stringify({ actual, present, low, op, n }))
  }
}

it('matches all signature subsets across 13,824 weight, threshold and loss combinations', () => {
  let cases = 0
  const losses = subsets(['k0', 'k1', 'k2'])
  for (let code = 0; code < 64; code++) {
    const weights = [code % 4, (code >> 2) % 4, code >> 4]
    for (const low of [0, 1, 4]) {
      for (const medium of [0, 2, 5]) {
        for (const high of [0, 3, 7]) {
          const policy = account(weights, low, medium, high)
          for (const lost of losses) {
            const present = policy.signers.filter((s) => s.weight !== 0 && !lost.includes(s.id))
            const result = assess(policy, lost)
            compare(result.payment, present, low, medium)
            compare(result.rotation, present, low, high)
            cases++
          }
        }
      }
    }
  }
  expect(cases).toBe(13824)
})

describe('input boundaries', () => {
  it('rejects non-byte weights and thresholds, without coercion', () => {
    for (const invalid of [-1, 256, 0.5, NaN, Infinity, null, true, '2']) {
      for (const field of ['low', 'medium', 'high']) {
        expect(() => validate({ ...account(), [field]: invalid })).toThrow()
      }
      expect(() => validate(account([invalid as number]))).toThrow()
    }
  })

  it('rejects missing, duplicated or malformed keys and unknown losses', () => {
    expect(() => validate(account([]))).toThrow()
    expect(() => validate(account(Array<number>(22).fill(1)))).toThrow()
    const a = account()
    for (const change of [{ master: true }, { id: 'k0' }, { id: '' }, { id: ' k1 ' }]) {
      const signers = a.signers.map((s, i) => (i === 1 ? { ...s, ...change } : s))
      expect(() => validate({ ...a, signers })).toThrow()
    }
    expect(() => validate({ ...a, signers: a.signers.slice(1) })).toThrow()
    expect(() => assess(a, ['missing'])).toThrow()
    expect(() => assess(a, ['k1', 'k1'])).toThrow()
  })
})

// Public address examples from the Horizon Accounts reference.
const master = 'GDI73WJ4SX7LOG3XZDJC3KCK6ED6E5NBYK2JUBQSPBCNNWEG3ZN7T75U'
const other = 'GAP5LETOV6YIE62YAM56STDANPRDO7ZFDBGSNHJQIYGGKSMOZAHOOS2S'
const signer = { type: 'ed25519_public_key', key: other, weight: 2 }
const key = { type: 'ed25519_public_key', key: master, weight: 0 }
const horizon = {
  account_id: master,
  thresholds: { low_threshold: 0, med_threshold: 2, high_threshold: 3 },
  signers: [signer, key],
}

describe('Horizon import', () => {
  it('locates the disabled master by account ID even when listed last', () => {
    const parsed = fromHorizon(horizon)
    expect(parsed).toEqual({
      low: 0,
      medium: 2,
      high: 3,
      signers: [
        { id: other, name: 'Signer 1', weight: 2, master: false },
        { id: master, name: 'Master', weight: 0, master: true },
      ],
    })
    expect(drill(parsed).map((r) => r.lostId)).toEqual([other])
    expect(assess(parsed, []).payment.quorum).toEqual([other])
  })

  it('refuses unsupported signer types rather than dropping or counting them', () => {
    for (const type of [
      'preauth_tx',
      'sha256_hash',
      'ed25519_signed_payload',
      'unknown',
      undefined,
    ]) {
      expect(() => fromHorizon({ ...horizon, signers: [key, { ...signer, type }] })).toThrow(
        /Ed25519/,
      )
    }
  })

  it('refuses non-account payloads and inconsistent records', () => {
    for (const bad of [
      null,
      undefined,
      'web+stellar:tx?xdr=foo',
      [],
      {},
      { ...horizon, thresholds: {} },
      { ...horizon, account_id: 'C' + master.slice(1) },
      { ...horizon, signers: [key, { ...signer, key: 'S' + other.slice(1) }] },
      { ...horizon, signers: [key, { ...signer, weight: 0 }] },
      { ...horizon, signers: [key, { ...signer, weight: '2' }] },
      { ...horizon, signers: [signer] },
      { ...horizon, signers: [key, signer, signer] },
      { ...horizon, signers: [null] },
    ]) {
      expect(() => fromHorizon(bad)).toThrow()
    }
  })
})
