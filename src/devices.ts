import { assess, type Policy } from './engine'

type Unit = { name: string; ids: string[]; weight: number }
export function deviceUnits(p: Policy, labels: Record<string, string>) {
  const groups = new Map<string, Unit>()
  for (const s of p.signers) {
    if (!s.weight) continue
    const label = labels[s.id]?.trim()
    const key = label ? 'device:' + label.toLowerCase() : 'separate:' + s.id
    const unit = groups.get(key) ?? { name: label || s.name, ids: [], weight: 0 }
    unit.ids.push(s.id)
    unit.weight += s.weight
    groups.set(key, unit)
  }
  return [...groups.values()].sort((a, b) => b.weight - a.weight)
}

export function resilience(p: Policy, labels: Record<string, string>) {
  const units = deviceUnits(p, labels)
  // After losing any nonempty unit at most 20 keys remain. For any k losses
  // the k heaviest disjoint units remove the most weight. Check the baseline
  // first in case a 21-key account already falls short under the envelope cap.
  function example(kind: 'payment' | 'rotation') {
    const ids: string[] = []
    const names: string[] = []
    let result = assess(p, ids)
    for (const unit of units) {
      if (!result[kind].allowed) break
      names.push(unit.name)
      ids.push(...unit.ids)
      result = assess(p, ids)
    }
    return { names, ids, remaining: result.available, count: names.length }
  }
  function countFailures(sets: Unit[][]) {
    const outcomes = sets.map((set) =>
      assess(
        p,
        set.flatMap((s) => s.ids),
      ),
    )
    return {
      total: sets.length,
      payment: outcomes.filter((r) => !r.payment.allowed).length,
      rotation: outcomes.filter((r) => !r.rotation.allowed).length,
    }
  }
  return {
    payment: example('payment'),
    rotation: example('rotation'),
    devices: units.length,
    singles: countFailures(units.map((s) => [s])),
    pairs: countFailures(units.flatMap((a, i) => units.slice(i + 1).map((b) => [a, b]))),
  }
}
