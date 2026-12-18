import { readiness } from './readiness'
import { names, type Workspace } from './model'
import type { Targets } from './limits'

type Props = {
  state: Workspace
  present: string[]
  goals: Targets
  practice: boolean
}
export function AttendancePlan({ state, present, goals, practice }: Props) {
  const original = state[state.view]
  const r = readiness(original, state.groups, present, goals)
  const n = goals.losses
  return (
    <section className="note attendance-plan" aria-live="polite">
      <h3>
        {practice ? 'Practice replies' : 'Verified replies'} · {r.devices} responding device
        {r.devices === 1 ? '' : 's'}
      </h3>
      <p>
        {n
          ? `After losing ${n} device${n === 1 ? '' : 's'}, the respondents retain at least`
          : 'These signers have'}{' '}
        <b>{r.remaining} signing weight</b>. Covering both actions requires {r.target}.
      </p>
      {r.lost.length > 0 && <p>Worst case for these replies · {r.lost.join(' + ')} unavailable.</p>}
      {r.ids === null ? (
        <p className="bad">
          {n
            ? 'All active keys still fall short after this loss. Review device groups or policy.'
            : 'All active keys combined still fall short. Review the signing policy.'}
        </p>
      ) : r.ids.length ? (
        <p>
          <b>Fewest additional check-ins · {r.ids.length}</b>
          <br />
          One option is {names(original, r.ids)}. Confirm access before counting them.
        </p>
      ) : (
        <p className="ok">
          {n
            ? 'These replies cover both actions after the loss.'
            : 'The replies cover both actions now. No loss was tested.'}
        </p>
      )}
      {!r.meetsDeviceMinimums && (
        <p className="bad">
          Your policy allows fewer devices to sign than intended. More check-ins won’t fix that.
        </p>
      )}
      <p>Check-ins can’t prove separate custody. Unchecked keys keep their authority.</p>
    </section>
  )
}
