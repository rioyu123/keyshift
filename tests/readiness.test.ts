import { spawnSync } from 'node:child_process'
import { it, expect } from 'vitest'
import { readiness } from '../src/readiness'
import { prepared, keys } from '../src/model'
import { assess } from '../src/engine'
import { defaults } from '../src/limits'

it('keeps actual respondents separate from authority and assumed device independence', () => {
  const here = [keys.Finance, keys.Backup, keys.Reserve]
  expect(readiness(prepared, {}, here, defaults)).toMatchObject({
    remaining: 2,
    target: 3,
    ids: [keys.Owner],
    meetsDeviceMinimums: true,
  })
  const shared = { [keys.Backup]: 'A', [keys.Reserve]: 'a' }
  expect(readiness(prepared, shared, here, defaults)).toMatchObject({
    remaining: 1,
    ids: null,
    meetsDeviceMinimums: false,
  })
  expect(readiness(prepared, {}, here, { ...defaults, losses: 0 }).ids).toEqual([])
})

it('finds the fewest replies despite unequal weights on partially checked devices', () => {
  let seed = 18723
  const random = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed >>> 8) % n
  }
  let feasible = 0
  for (let i = 0; i < 350; i++) {
    const n = 3 + random(6)
    const groups: Record<string, string> = {}
    const policy = {
      low: random(4),
      medium: 1 + random(n * 3),
      high: 1 + random(n * 3),
      signers: Array.from({ length: n }, (_, j) => {
        groups[j] = 'D' + random(5)
        return { id: String(j), name: String(j), weight: 1 + random(10), master: j === 0 }
      }),
    }
    const goals = { ...defaults, losses: random(4) }
    const devices = [...new Set(Object.values(groups))]
    const ids = policy.signers.map((s) => s.id)
    const checked = ids.filter(() => random(3) === 0)
    const waiting = ids.filter((id) => !checked.includes(id))
    const valid = (extra: string[]) => {
      const available = [...checked, ...extra]
      for (let mask = 0; mask < 2 ** devices.length; mask++) {
        const lost = devices.filter((_, i) => mask & (1 << i))
        if (lost.length > goals.losses) continue
        const absent = ids.filter((id) => !available.includes(id) || lost.includes(groups[id]))
        const a = assess(policy, absent)
        if (!a.payment.allowed || !a.rotation.allowed) return false
      }
      return true
    }
    let count = Infinity
    for (let mask = 0; mask < 2 ** waiting.length; mask++) {
      const extra = waiting.filter((_, j) => mask & (1 << j))
      if (extra.length < count && valid(extra)) count = extra.length
    }
    const actual = readiness(policy, groups, checked, goals)
    expect(actual.ids?.length ?? Infinity).toBe(count)
    if (actual.ids) {
      expect(valid(actual.ids)).toBe(true)
      if (goals.losses && count > 0) feasible++
    }
  }
  expect(feasible).toBeGreaterThan(10)
})
it('handles 21 checked and partially checked keys under the signature limit', () => {
  const all = Array.from({ length: 21 }, (_, i) => ({
    id: String(i),
    master: !i,
    weight: i === 20 ? 2 : 1,
    name: String(i),
  }))
  const policy = { low: 1, medium: 20, high: 21, signers: all }
  const here = all.slice(0, 20).map((s) => s.id)
  expect(readiness(policy, {}, here, { ...defaults, losses: 0 }).ids).toEqual(['20'])
  expect(readiness(policy, {}, here, defaults).ids).toBeNull()
})

if (process.env.KEYSHIFT_PARITY === '1') {
  it('checks remaining weight and minimum replies against Python on 1,386 layouts', () => {
    let seed = 51891
    const pick = (n: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return (seed >>> 6) % n
    }
    const cases = []
    const expected = []
    const outcomes = new Set<string>()
    for (let n = 1; n <= 21; n++)
      for (let losses = 0; losses <= 21; losses++)
        for (let variant = 0; variant < 3; variant++) {
          const groups: Record<string, string> = {}
          const policy = {
            low: pick(3),
            medium: pick(n * 3 + 1),
            high: pick(n * 5 + 1),
            signers: Array.from({ length: n }, (_, i) => {
              groups[i] = 'D' + (variant === 0 ? i : pick(variant === 1 ? 4 : Math.max(1, n - 1)))
              return {
                id: String(i),
                name: String(i),
                weight: 1 + pick(variant === 2 ? 75 : 10),
                master: i === 0,
              }
            }),
          }
          const present = policy.signers.filter((_, i) => i >= 10 || pick(3) === 0).map((s) => s.id)
          const r = readiness(policy, groups, present, { ...defaults, losses })
          expected.push([r.remaining, r.ids?.length ?? null])
          outcomes.add(!r.ids ? 'impossible' : r.ids.length ? 'more' : 'ready')
          cases.push({
            keys: policy.signers.map((s) => [groups[s.id], s.weight]),
            present: present.map(Number),
            thresholds: [policy.low, policy.medium, policy.high],
            losses,
          })
        }
    expect(outcomes.size).toBe(3)
    expect(cases).toHaveLength(1386)
    const run = spawnSync(
      process.env.KEYSHIFT_PYTHON || 'python',
      ['-I', '-B', 'proof/attendance_oracle.py'],
      { input: JSON.stringify(cases), encoding: 'utf8' },
    )
    expect(run.status, run.stderr).toBe(0)
    expect(JSON.parse(run.stdout)).toEqual(expected)
  }, 20000)
}
