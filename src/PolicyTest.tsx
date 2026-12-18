import { Choice } from './Choice'
import { Smartphone } from 'lucide-react'
import Moves from './Moves'
import { Target, ArrowRight, Download, CircleCheck, TriangleAlert } from 'lucide-react'
import { defaults, fixture, limits, type Targets } from './limits'
import { assess } from './engine'
import { downloadJson, presentIds, samePolicy, type Workspace } from './model'

type Props = {
  data: Workspace
  goals: Targets
  setGoals: (next: Targets) => void
  review: (view: Workspace['view']) => void
}
type Range = ReturnType<typeof limits>['change']
function Band({ metric, range, minimum }: { metric: string; range: Range; minimum: number }) {
  const { current, floor, ceiling, feasible, pass, weight, coalition } = range
  return (
    <div className="band">
      <div className="line">
        <b>{metric}</b>
        <strong className={pass ? 'ok' : 'bad'}>
          {feasible
            ? 'Target ' + (floor === ceiling ? floor : floor + '–' + ceiling)
            : 'Gap of ' + (floor - ceiling)}
        </strong>
      </div>
      {!feasible && (
        <p className="explain-gap">
          {weight >= current && coalition.length && floor === weight + 1 ? (
            <>
              {coalition.join(' + ')} can sign with weight {weight}. To require {minimum} devices,
              the threshold must be at least {floor}. After the loss, it can be at most {ceiling}.
            </>
          ) : (
            <>
              The minimum weight is {floor}. After the loss, the team has only {ceiling}.
            </>
          )}
        </p>
      )}
      <dl className="thresholds">
        <div>
          <dt>Threshold</dt>
          <dd>{current}</dd>
        </div>
        <div>
          <dt>
            Weight for {minimum} {minimum === 1 ? 'device' : 'devices'}
          </dt>
          <dd>{floor}</dd>
        </div>
        <div>
          <dt>Weight after loss</dt>
          <dd>{ceiling}</dd>
        </div>
      </dl>
      {feasible && (
        <small>
          {pass
            ? 'Meets both rules.'
            : current < floor
              ? 'Increase the requirement by at least ' +
                (floor - current) +
                ' to meet the device rule.'
              : 'Lower the requirement by at least ' +
                (current - ceiling) +
                ' to survive the selected loss.'}
          {coalition.length > 0 && weight >= current && (
            <> {coalition.join(' + ')} can already sign alone.</>
          )}
        </small>
      )}
    </div>
  )
}

export default function PolicyTest({ data, goals, setGoals, review }: Props) {
  const approval = assess(data.current, presentIds(data.current, data.offline))
  const canAdopt = approval.rotation.allowed
  const same = samePolicy(data.current, data.proposed)
  const scenarios = (['current', 'proposed'] as const).map((view) => ({
    view,
    result: limits(data[view], data.groups, goals),
  }))
  const [now, next] = scenarios.map((s) => s.result)
  const capacity = Math.max(now.devices, next.devices)
  const outOfRange = Math.max(goals.change, goals.pay, goals.losses) > capacity
  const summary = outOfRange
    ? 'There are at most ' + capacity + ' devices in these setups.'
    : now.pass && next.pass
      ? same
        ? 'This setup meets both goals.'
        : 'Both setups meet your goals.'
      : now.pass
        ? 'Only the current setup meets your goals.'
        : next.pass
          ? 'Only the proposed setup meets your goals.'
          : same
            ? 'This setup falls short.'
            : 'Neither setup meets your goals.'
  const pick = (name: keyof Targets, label: string) => (
    <Choice
      label={label}
      icon={Smartphone}
      value={String(goals[name])}
      onChange={(value) => setGoals({ ...goals, [name]: Number(value) })}
      options={Array.from(
        { length: Math.max(capacity, goals[name]) + (name === 'losses' ? 1 : 0) },
        (_, i) => {
          const n = i + (name === 'losses' ? 0 : 1)
          return { value: String(n), label: n + ' device' + (n === 1 ? '' : 's') }
        },
      )}
    />
  )
  return (
    <>
      <div className="intro">
        <div>
          <h1>Policy test</h1>
          <p>Can your team survive a lost device?</p>
        </div>
        <button className="link reset-goals" onClick={() => setGoals(defaults)}>
          Reset goals
        </button>
      </div>
      <div className="goal-picker">
        <h3>
          <Target />
          Test goals
        </h3>
        {pick('pay', 'Minimum to pay')}
        {pick('change', 'Minimum to change signers')}
        {pick('losses', 'Must survive losing')}
      </div>
      <div className={'goal-answer' + (outOfRange ? ' over' : '')} role="status">
        <strong>{summary}</strong>
        {outOfRange && <span>Reduce the goal or plan for more devices.</span>}
      </div>
      <div className="goal-caption">We test the loss of your strongest devices.</div>
      <div className="limit-grid" aria-live="polite">
        {scenarios.map(({ view, result: r }) => {
          const impossible = !r.payment.feasible || !r.change.feasible
          const sourceConflict =
            impossible && [r.payment, r.change].every((b) => b.deviceFloor <= b.ceiling)
          return (
            <section className="limit-card" key={view}>
              <div className="line">
                <h2>{view === 'current' ? 'Current' : 'Proposed'}</h2>
                {r.pass ? (
                  <strong className="ok">
                    <CircleCheck /> Meets goals
                  </strong>
                ) : (
                  <strong className="bad">
                    <TriangleAlert /> {impossible ? 'Conflict' : 'Adjust'}
                  </strong>
                )}
              </div>
              <p>
                {r.devices} {r.devices === 1 ? 'device' : 'devices'} ·{' '}
                {r.lost.length
                  ? 'Without ' + r.lost.join(' + ') + ', usable weight is ' + r.remaining + '.'
                  : 'All devices supply ' + r.remaining + ' usable weight.'}
              </p>
              <Band metric="Payment" range={r.payment} minimum={goals.pay} />
              <Band metric="Signer change" range={r.change} minimum={goals.change} />
              <p className="limit-next">
                {sourceConflict
                  ? 'Source threshold exceeds remaining weight. Review all three thresholds.'
                  : impossible
                    ? 'Separate keys or add a device. Thresholds alone won’t work.'
                    : r.pass
                      ? 'Check who gains authority before proceeding.'
                      : 'Adjust thresholds within the target range.'}
              </p>
              {!r.pass && (
                <Moves
                  data={data}
                  goals={goals}
                  view={view}
                  key={JSON.stringify([data[view], data.groups, goals])}
                />
              )}
              <button className="link" onClick={() => review(view)}>
                Review {view} keys <ArrowRight />
              </button>
            </section>
          )
        })}
      </div>
      {!same && (
        <div className="approval-strip">
          <b>From the rehearsal</b>
          <strong>
            {canAdopt
              ? 'Current keys can approve the proposal'
              : 'The current team cannot adopt this proposal'}
          </strong>
          <span>
            Current weight {approval.available} · Need {approval.rotation.required}
          </span>
        </div>
      )}
      <section className="note">
        <h3>{same ? 'Current and proposed have the same policy' : 'Reading the results'}</h3>
        <p>
          {same
            ? 'Use Edit policy under Proposed to test a change.'
            : canAdopt
              ? 'Availability is assumed. Check actual access before acting.'
              : 'Restore current signing weight first. Proposed signers cannot authorize their own addition.'}
        </p>
        <details className="compact-info">
          <summary>How the limits work</summary>
          <p>
            Minimum weight enforces the device count and source threshold. Weight after loss is
            capped at 255. Verify who controls each device.
          </p>
        </details>
      </section>
      <section className="note check">
        <div>
          <h3>Export policy test</h3>
          <p>Includes thresholds, weights, device groups and goals. Groupings may be sensitive.</p>
          <details className="compact-info">
            <summary>Run locally</summary>
            <p>
              <code>
                python proof/device_gate.py keyshift-policy.json --require {goals.pay}{' '}
                {goals.change} {goals.losses}
              </code>
            </p>
          </details>
        </div>
        <button
          className="btn primary"
          onClick={() => downloadJson('keyshift-policy.json', fixture(data, goals))}
        >
          <Download /> Save policy test
        </button>
      </section>
    </>
  )
}
