import { assess, type Policy } from './engine'
import { deviceUnits } from './devices'
import { limits, type Targets } from './limits'

// What can the respondents still do after device loss? A missing response
// is never evidence that an unchecked key has lost its spending power.
export function readiness(
  p: Policy,
  labels: Record<string, string>,
  present: string[],
  goals: Targets,
) {
  const all = limits(p, labels, goals)
  const checked = new Set(present)
  const subset = {
    ...p,
    signers: p.signers.map((s) => ({ ...s, weight: checked.has(s.id) ? s.weight : 0 })),
  }
  const live = limits(subset, labels, goals)
  const target = Math.max(all.payment.current, all.change.current)
  const meetsDeviceMinimums =
    all.payment.current > all.payment.weight && all.change.current > all.change.weight
  const baseline = {
    target,
    meetsDeviceMinimums,
    devices: live.devices,
    lost: live.lost,
    remaining: live.remaining,
  }
  const next = (ids: string[] | null) => ({ ...baseline, ids })
  if (live.remaining >= target) return next([])
  if (all.remaining < target) return next(null)
  const byWeight = (a: { weight: number }, b: { weight: number }) => b.weight - a.weight
  if (!goals.losses) {
    const chosen: string[] = []
    const keys = p.signers.filter((s) => s.weight && !checked.has(s.id)).sort(byWeight)
    for (const key of keys) {
      chosen.push(key.id)
      checked.add(key.id)
      if (
        assess(
          p,
          p.signers.filter((s) => !checked.has(s.id)).map((s) => s.id),
        ).available >= target
      )
        return next(chosen)
    }
    return next(null)
  }

  // With F>0, losing the heaviest F devices leaves at most 20 active keys.
  // The remaining weight is max_t (sum min(deviceWeight,t) - F*t).
  // An optimum t is a device weight. For a fixed number of replies per
  // device, the heaviest waiting keys dominate, so only prefix totals
  // need testing. Each device's capped gains are nonincreasing. Taking
  // the largest marginal gains minimizes the required number of replies.
  const caps = new Set<number>()
  const groups = deviceUnits(p, labels).map((d) => {
    const signers = p.signers.filter((s) => d.ids.includes(s.id))
    const waiting = signers.filter((s) => !checked.has(s.id)).sort(byWeight)
    const held = d.weight - waiting.reduce((sum, k) => sum + k.weight, 0)
    let value = held
    caps.add(value)
    for (const k of waiting) {
      value += k.weight
      caps.add(value)
    }
    return { held, waiting }
  })
  let best: string[] | null = null
  for (const cap of caps) {
    let total = -goals.losses * cap
    const gains: { weight: number; id: string }[] = []
    for (const d of groups) {
      total += Math.min(d.held, cap)
      let room = cap - d.held
      for (const key of d.waiting) {
        if (room <= 0) break
        gains.push({ id: key.id, weight: Math.min(room, key.weight) })
        room -= key.weight
      }
    }
    const reply: string[] = []
    for (const gain of gains.sort(byWeight)) {
      total += gain.weight
      reply.push(gain.id)
      if (total >= target) {
        if (!best || reply.length < best.length) best = reply
        break
      }
    }
  }
  return next(best)
}
