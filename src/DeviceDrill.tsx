import { Laptop, ArrowRight } from 'lucide-react'
import { resilience } from './devices'
import { keys, samePolicy, prepared, type Workspace } from './model'
export function DeviceDrill({
  data,
  setLost,
  assign,
  test,
}: {
  data: Workspace
  setLost: (ids: string[]) => void
  test: () => void
  assign: (groups: Workspace['groups']) => void
}) {
  const p = data[data.view]
  const r = resilience(p, data.groups)
  const demo = samePolicy(p, prepared) && data.source === 'Demo'
  const shared = data.groups[keys.Backup] === 'Laptop' && data.groups[keys.Reserve] === 'Laptop'
  const fail = r.rotation
  const example =
    fail.count === 0
      ? 'Replacement is already blocked.'
      : 'Lose ' + fail.names.join(' + ') + ' and the remaining weight is ' + fail.remaining + '.'
  return (
    <section id="device-drill" className="note risk">
      <div className="line">
        <h3>
          <Laptop />
          Device loss drill
        </h3>
        {demo && (
          <button
            className="link"
            onClick={() => {
              const next = { ...data.groups }
              if (shared) {
                delete next[keys.Backup]
                delete next[keys.Reserve]
              } else {
                next[keys.Backup] = 'Laptop'
                next[keys.Reserve] = 'Laptop'
              }
              assign(next)
            }}
          >
            {shared ? 'Separate the two keys' : 'Put Backup and Reserve on one laptop'}
            <ArrowRight />
          </button>
        )}
      </div>
      <p>
        {r.devices} assumed devices · All keys start online. Matching labels share a device. Blanks
        count separately.
      </p>
      <div className="metrics">
        <div>
          <b>{fail.count}</b>
          <span>Losses to block replacement (min)</span>
        </div>
        <div>
          <b>
            {r.singles.rotation} / {r.singles.total}
          </b>
          <span>Blocked by one loss</span>
        </div>
        <div>
          <b>{r.pairs.total ? r.pairs.rotation + ' / ' + r.pairs.total : '—'}</b>
          <span>Blocked by two losses</span>
        </div>
      </div>
      <p>{example} Combinations only, not probabilities.</p>
      <div className="risk-actions">
        <button className="link" onClick={test}>
          Find feasible thresholds <ArrowRight />
        </button>
        {fail.count > 0 && (
          <button className="link" onClick={() => setLost(fail.ids)}>
            Replay this loss <ArrowRight />
          </button>
        )}
      </div>
    </section>
  )
}
