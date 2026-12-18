import { expect, it } from 'vitest'
import { resilience } from '../src/devices'
import { prepared, keys } from '../src/model'
import { assess } from '../src/engine'
it('distinguishes independent keys from a lost device without estimating likelihood', () => {
  const r = resilience(prepared, {})
  expect(r.rotation.count).toBe(2)
  expect(r.pairs).toEqual({ payment: 0, rotation: 6, total: 6 })
  const shared = resilience(prepared, { [keys.Backup]: ' Laptop', [keys.Reserve]: 'laptop' })
  expect(shared.singles).toEqual({ payment: 0, rotation: 1, total: 3 })
  expect(shared.rotation.count).toBe(1)
  expect(shared.pairs).toEqual({ payment: 2, rotation: 3, total: 3 })
})
it('compares the minimum device loss to an exhaustive oracle including blocked baselines', () => {
  for (let i = 0; i < 160; i++) {
    const p = {
      ...prepared,
      high: i % 10,
      medium: i % 7,
      signers: prepared.signers.map((s, j) => ({ ...s, weight: 1 + ((i + 3 * j) % 4) })),
    }
    const labels = p.signers.map((_, j) => String(j % (1 + (i % 4))))
    const groups = Object.fromEntries(p.signers.map((s, j) => [s.id, labels[j]]))
    const result = resilience(p, groups)
    for (const kind of ['payment', 'rotation'] as const) {
      let min = Infinity
      for (let mask = 0; mask < 1 << result.devices; mask++) {
        const ids = p.signers.filter((s) => mask & (1 << Number(groups[s.id]))).map((s) => s.id)
        if (!assess(p, ids)[kind].allowed)
          min = Math.min(min, mask.toString(2).split('1').length - 1)
      }
      expect(result[kind].count).toBe(min)
    }
  }
})
it('applies the envelope cap before counting any lost device', () => {
  const signers = Array.from({ length: 21 }, (_, i) => ({
    id: String(i),
    name: 'S' + i,
    weight: 1,
    master: i === 0,
  }))
  expect(resilience({ ...prepared, signers, high: 21 }, {}).rotation.count).toBe(0)
  expect(resilience({ ...prepared, signers, high: 20 }, {}).rotation.count).toBe(2)
})
