import { assess, type Policy } from './engine'

type Action = 'payment' | 'rotation'
type Team = { ids: string[]; before: number; after: number }

// A group gains authority if some subset of up to 20 of its keys now clears
// the threshold and that same subset could not previously clear it. For
// each size and capped new weight, only the lowest old weight can help.
// Iterate sizes backwards so the same signer is never used twice.
export function gained(before: Policy, after: Policy, action: Action): Team | null {
  const oldLimit = assess(before, [])[action].required
  const goal = assess(after, [])[action].required
  const old = new Map(before.signers.map((s) => [s.id, s.weight]))
  const best = Array.from({ length: 21 }, () => new Map<number, Team>())
  best[0].set(0, { ids: [], before: 0, after: 0 })
  for (const s of after.signers) {
    if (!s.weight) continue
    for (let n = 20; n >= 1; n--) {
      for (const t of best[n - 1].values()) {
        const previous = t.before + (old.get(s.id) ?? 0)
        const weight = t.after + s.weight
        const score = Math.min(goal, weight)
        if (previous >= oldLimit || previous >= (best[n].get(score)?.before ?? Infinity)) continue
        best[n].set(score, { ids: [...t.ids, s.id], before: previous, after: weight })
      }
    }
  }
  for (const row of best) {
    const team = row.get(goal)
    if (team) return team
  }
  return null
}
export function changes(current: Policy, proposed: Policy) {
  return (['payment', 'rotation'] as const).map((action) => ({
    action,
    extra: gained(current, proposed, action),
    lost: gained(proposed, current, action)?.ids ?? null,
  }))
}
