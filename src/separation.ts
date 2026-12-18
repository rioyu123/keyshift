import { deviceUnits } from './devices'
import { limits, type Targets } from './limits'
import type { Policy } from './engine'

// Move a key from a shared device to a fresh, independent device. Never
// change weights or move a key onto another existing device. Find the
// fewest such moves that meet all goals, or null when none can work.
export function separate(p: Policy, groups: Record<string, string>, targets: Targets) {
  if (limits(p, groups, targets).pass) return []
  if (!limits(p, {}, targets).pass) return null
  const weight = new Map(p.signers.map((s) => [s.id, s.weight]))
  const shared = deviceUnits(p, groups).filter((d) => d.ids.length > 1)
  // Exchanging a separated light key for a heavier key leaves the pair
  // (singleton, residual device) with unchanged total and no larger maximum.
  // Hence no top-k device sum increases. For each device it suffices to
  // consider descending prefixes, never moving the last remaining key.
  for (const device of shared) device.ids.sort((a, b) => weight.get(b)! - weight.get(a)!)
  let best: string[] = []
  let found = false
  const trial = { ...groups }
  const moved: string[] = []
  function search(i: number) {
    if (found && moved.length >= best.length) return
    if (i === shared.length) {
      if (limits(p, trial, targets).pass) {
        best = moved.slice()
        found = true
      }
      return
    }
    const start = moved.length
    const ids = shared[i].ids
    search(i + 1)
    for (const id of ids.slice(0, -1)) {
      delete trial[id]
      moved.push(id)
      search(i + 1)
    }
    for (const id of moved.splice(start)) trial[id] = groups[id]
  }
  search(0)
  return found ? best : null
}
