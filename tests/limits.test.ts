import { spawnSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'
import { defaults, fixture, limits } from '../src/limits'
import { start, prepared, original, keys } from '../src/model'
import { assess } from '../src/engine'
import example from '../proof/policy-example.json'

describe('device requirements', () => {
  it('finds the conflict, the feasible band and a reintroduced single point of failure', () => {
    expect(limits(original, {}, defaults).change).toMatchObject({
      floor: 4,
      ceiling: 2,
      pass: false,
    })
    expect(limits(prepared, {}, defaults).change).toMatchObject({
      floor: 3,
      ceiling: 3,
      pass: true,
    })
    const labels = { [keys.Reserve]: 'Laptop', [keys.Backup]: ' laptop ' }
    expect(limits(prepared, labels, defaults).change).toMatchObject({
      floor: 4,
      ceiling: 2,
      pass: false,
    })
    expect(fixture(start, defaults)).toEqual(example)
    expect(JSON.stringify(fixture({ ...start, groups: labels }, defaults))).not.toMatch(
      /Laptop|Owner|[A-Z2-7]{56}/,
    )
  })
  it('respects the 20 signature cap, low and the upper bound', () => {
    const many = {
      ...prepared,
      signers: Array.from({ length: 21 }, (_, i) => ({
        id: String(i),
        name: String(i),
        weight: 1,
        master: i === 0,
      })),
    }
    expect(limits(many, {}, { ...defaults, losses: 0 }).change.ceiling).toBe(20)
    expect(limits({ ...prepared, low: 4 }, {}, defaults).payment.floor).toBe(4)
    expect(
      limits(
        { ...prepared, signers: prepared.signers.map((s) => ({ ...s, weight: 255 })) },
        {},
        defaults,
      ).change,
    ).toMatchObject({ floor: 511, ceiling: 255, pass: false })
    expect(() => limits(prepared, {}, { ...defaults, pay: 0 })).toThrow()
  })
  it('matches brute-force coalitions, including different source thresholds and every loss size', () => {
    for (let mask = 0; mask < 16; mask++) {
      const labels: Record<string, string> = {}
      const p = {
        ...prepared,
        low: mask % 4,
        signers: prepared.signers.map((s, i) => {
          if (mask & (1 << i)) labels[s.id] = 'shared'
          return { ...s, weight: 1 + ((i * mask) % 3) }
        }),
      }
      const groups = [...new Set(p.signers.map((s) => labels[s.id] || s.id))]
      for (let q = 1; q <= 5; q++)
        for (let change = 1; change <= 5; change++)
          for (let lost = 0; lost <= 4; lost++) {
            const goals = { pay: q, change, losses: lost }
            const actual = limits(p, labels, goals)
            for (const kind of ['payment', 'change'] as const) {
              let ok = true
              for (let m = 0; m < 2 ** groups.length; m++) {
                const selected = groups.filter((_, i) => m & (1 << i))
                const missing = p.signers
                  .filter((s) => !selected.includes(labels[s.id] || s.id))
                  .map((s) => s.id)
                const can = assess(p, missing)[kind === 'change' ? 'rotation' : 'payment'].allowed
                if (
                  (selected.length < (kind === 'payment' ? q : change) && can) ||
                  (groups.length - selected.length <= lost && !can)
                )
                  ok = false
              }
              expect(actual[kind].pass).toBe(ok)
            }
          }
    }
  })
})

if (process.env.KEYSHIFT_PARITY === '1') {
  it('matches Python on 1,386 policy cases with every active size and loss target', () => {
    const docs = []
    const expected = []
    let seed = 87023
    function pick(max: number) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed % max
    }
    for (let n = 1; n <= 21; n++)
      for (let losses = 0; losses <= 21; losses++)
        for (let variant = 0; variant < 3; variant++) {
          const groups: Record<string, string> = {}
          const current = {
            low: pick(70),
            medium: pick(256),
            high: pick(256),
            signers: Array.from({ length: n }, (_, i) => {
              if (variant === 1) groups[i] = 'unit ' + pick(4)
              if (variant === 2) groups[i] = (i % 2 ? 'Site ' : 'site ') + pick(7)
              return {
                id: String(i),
                name: 'Key ' + i,
                weight: 1 + pick(variant === 2 ? 255 : 23),
                master: i === 0,
              }
            }),
          }
          const goals = { pay: 1 + pick(21), change: 1 + pick(21), losses }
          const browser = limits(current, groups, goals)
          docs.push(fixture({ ...start, groups, current, proposed: current }, goals))
          function band(b: typeof browser.change) {
            return { floor: b.floor, ceiling: b.ceiling, current: b.current, meets: b.pass }
          }
          expected.push({
            payment: band(browser.payment),
            change: band(browser.change),
            meets: browser.pass,
          })
        }
    const proc = spawnSync(
      process.env.KEYSHIFT_PYTHON || 'python',
      [
        '-B',
        '-c',
        'import json,sys;from proof.device_gate import evaluate;print(json.dumps([evaluate(x)["current"] for x in json.load(sys.stdin)]))',
      ],
      { input: JSON.stringify(docs), encoding: 'utf8', maxBuffer: 2000000 },
    )
    expect(proc.status, proc.stderr).toBe(0)
    expect(expected).toHaveLength(1386)
    expect(JSON.parse(proc.stdout)).toEqual(expected)
  }, 20000)
}
