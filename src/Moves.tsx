import { useState } from 'react'
import { limits, type Targets } from './limits'
import { separate } from './separation'
import { names, type Workspace } from './model'

export default function Moves({
  data,
  goals,
  view,
}: {
  data: Workspace
  goals: Targets
  view: Workspace['view']
}) {
  const [shown, setShown] = useState(false)
  if (!shown)
    return (
      <button className="link repair" onClick={() => setShown(true)}>
        Can separating keys help?
      </button>
    )
  const p = data[view]
  const ids = separate(p, data.groups, goals)
  if (!ids)
    return (
      <p role="status" className="repair">
        <b>Separating keys alone won’t work.</b> Even one device per key falls short with these
        weights and thresholds.
      </p>
    )
  const groups = { ...data.groups }
  for (const id of ids) delete groups[id]
  const result = limits(p, groups, goals)
  return (
    <div className="remedy" role="status">
      <b>
        Minimum change · {ids.length} {ids.length === 1 ? 'key' : 'keys'}
      </b>
      <p>Move each key to a separate device.</p>
      <ul>
        {ids.map((id) => (
          <li key={id}>
            {names(p, [id])} from {data.groups[id]}
          </li>
        ))}
      </ul>
      <p>
        {result.devices} devices · {result.remaining} weight left after the tested losses. Both
        goals pass with the same signing rules.
      </p>
      <small>Assumes separate custody on each new device. No keys move.</small>
    </div>
  )
}
