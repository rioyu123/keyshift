import { deviceUnits } from './devices'
import { assess, type Policy } from './engine'
import type { Workspace } from './model'

export type Targets = { pay: number; change: number; losses: number }
export const defaults: Targets = { pay: 2, change: 3, losses: 1 }

// Given disjoint devices, the k heaviest leave the least weight when lost
// and have the most weight when acting alone. With <=21 keys, losing any
// device leaves <=20 keys. A proper subset also fits in 20 signatures.
// Only the full set needs the envelope cap. assess handles that case.
export function limits(p: Policy, labels: Workspace['groups'], goals: Targets) {
  for (const [field, x] of Object.entries(goals)) {
    if (!Number.isInteger(x) || x < (field === 'losses' ? 0 : 1) || x > 21)
      throw Error('Invalid device target.')
  }
  const baseline = assess(p, [])
  const units = deviceUnits(p, labels)
  const heaviest = (k: number) => units.slice(0, k)
  const lost = heaviest(goals.losses)
  const remaining = assess(
    p,
    lost.flatMap((u) => u.ids),
  ).available
  const ceiling = Math.min(255, remaining)
  function interval(minDevices: number, current: number) {
    const coalition = heaviest(minDevices - 1)
    const weight = Math.min(
      baseline.available,
      coalition.reduce((sum, d) => sum + d.weight, 0),
    )
    const floor = Math.max(1, p.low, weight + 1)
    return {
      floor,
      deviceFloor: weight + 1,
      ceiling,
      weight,
      current,
      feasible: floor <= ceiling,
      pass: current >= floor && current <= ceiling,
      coalition: coalition.map((d) => d.name),
    }
  }
  const payment = interval(goals.pay, baseline.payment.required)
  const change = interval(goals.change, baseline.rotation.required)
  return {
    payment,
    change,
    lost: lost.map((d) => d.name),
    remaining,
    devices: units.length,
    pass: payment.pass && change.pass,
  }
}

// Leave all labels, addresses and key IDs out. Preserve the per-device
// distribution (including individual weights for the 20-signature limit).
export function fixture(state: Workspace, targets: Targets) {
  function describe(p: Policy) {
    const units = deviceUnits(p, state.groups)
    return {
      low: p.low,
      medium: p.medium,
      high: p.high,
      devices: units.map((u) =>
        u.ids.map((id) => p.signers.find((s) => s.id === id)!.weight).sort((a, b) => b - a),
      ),
    }
  }
  return {
    format: 'keyshift-device-policy/2',
    assumptions:
      'Device groups are assumptions. Unlabelled keys count separately. Independent custody is unverified.',
    targets,
    current: describe(state.current),
    proposed: describe(state.proposed),
  }
}
