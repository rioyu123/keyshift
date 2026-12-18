import { expect, it } from 'vitest'
import { limits, defaults } from '../src/limits'
import { separate } from '../src/separation'
import { prepared, original, keys } from '../src/model'

it('finds a one-key intervention or proves that separating devices is insufficient', () => {
  expect(separate(original, {}, defaults)).toBeNull()
  expect(separate(prepared, {}, defaults)).toEqual([])
  const labels = { [keys.Backup]: 'Laptop', [keys.Reserve]: 'laptop' }
  expect(separate(prepared, labels, defaults)).toHaveLength(1)
  const low = limits({ ...prepared, low: 4, medium: 4, high: 4 }, {}, defaults)
  expect(low.change).toMatchObject({ deviceFloor: 3, floor: 4, ceiling: 3, pass: false })
  expect(limits({ ...prepared, low: 1, medium: 4, high: 4 }, {}, defaults).pass).toBe(false)
  expect(limits({ ...prepared, low: 1, medium: 2, high: 3 }, {}, defaults).pass).toBe(true)
})

it('matches exhaustive assignment search for weighted keys, ties and grouped losses', () => {
  let seed = 28443
  const random = (n: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed % n
  }
  let changes = 0
  for (let i = 0; i < 200; i++) {
    const n = 3 + random(6)
    const labels: Record<string, string> = {}
    const policy = {
      low: random(3),
      medium: 1 + random(n * 3),
      high: 2 + random(n * 3),
      signers: Array.from({ length: n }, (_, i) => {
        labels[i] = 'Box ' + random(3)
        return { id: String(i), name: String(i), master: i === 0, weight: 1 + random(6) }
      }),
    }
    const goals = { pay: 1 + random(3), change: 1 + random(3), losses: random(3) }
    let best = Infinity
    for (let mask = 0; mask < 2 ** n; mask++) {
      const copy = { ...labels }
      let moved = 0
      for (let j = 0; j < n; j++)
        if (mask & (1 << j)) {
          delete copy[j]
          moved++
        }
      if (moved < best && limits(policy, copy, goals).pass) best = moved
    }
    const actual = separate(policy, labels, goals)
    expect(actual?.length ?? Infinity).toBe(best)
    if (actual) {
      const copy = { ...labels }
      for (const id of actual) delete copy[id]
      expect(limits(policy, copy, goals).pass).toBe(true)
      if (actual.length) changes++
    }
  }
  expect(changes).toBeGreaterThan(10)
})
it('handles the 21-key limit when seven devices each hold three keys', () => {
  const p = {
    low: 1,
    medium: 9,
    high: 12,
    signers: Array.from({ length: 21 }, (_, i) => ({
      name: String(i),
      id: String(i),
      weight: 1,
      master: i === 0,
    })),
  }
  const labels = Object.fromEntries(p.signers.map((s, i) => [s.id, 'Unit ' + Math.floor(i / 3)]))
  expect(separate(p, labels, { pay: 9, change: 12, losses: 9 })).toHaveLength(14)
})
