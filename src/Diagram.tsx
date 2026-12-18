import {
  CircleCheck,
  CircleMinus,
  LockKeyhole,
  Wallet,
  SlidersHorizontal,
  KeyRound,
  Crown,
  BriefcaseBusiness,
  Shield,
  Vault,
  ChevronRight,
  Check,
  Landmark,
  TriangleAlert,
  ArrowRight,
  CircleHelp,
} from 'lucide-react'
import { assess, drill, type Policy, type Gate, type Signer } from './engine'
import {
  active,
  keys,
  shortKey,
  commonLoss,
  names,
  presentIds,
  type Workspace,
  gaugeValues,
  samePolicy,
} from './model'
import { Gauge, Wire } from './Instrument'
import { changes } from './authority'
import { lazy, Suspense, useRef } from 'react'
const ChangeReview = lazy(() => import('./ChangeReview'))

export function Status({ gate, compact = false }: { gate: Gate; compact?: boolean }) {
  const Icon = gate.allowed ? CircleCheck : CircleMinus
  return (
    <span className={'status ' + (gate.allowed ? 'ok' : 'bad')}>
      <Icon aria-hidden />
      {!compact && (gate.allowed ? 'Allowed' : 'Blocked')}
    </span>
  )
}
function Outcome({
  label,
  gate,
  p,
  show,
  future,
}: {
  future: boolean
  label: string
  gate: Gate
  p: Policy
  show: () => void
}) {
  return (
    <button
      className="node outcome"
      aria-haspopup="dialog"
      onClick={show}
      title={
        gate.allowed
          ? 'One sufficient set: ' + names(p, gate.quorum)
          : gate.shortfall + ' more weight needed'
      }
    >
      {future ? (
        <span className="status draft-icon">
          <LockKeyhole aria-hidden />
        </span>
      ) : (
        <Status gate={gate} compact />
      )}
      <span className="node-name">
        {future ? (label === 'Send payment' ? 'Payment' : 'Replacement') : label}
        <small>
          Needs {gate.required}
          {!gate.allowed && (
            <span className="short-by">
              <span aria-hidden> · </span>
              {gate.shortfall} short
            </span>
          )}
        </small>
      </span>
      <span className={gate.allowed ? 'ok' : 'bad'}>
        {future
          ? gate.allowed
            ? 'Would pass'
            : 'Would fail'
          : gate.allowed
            ? 'Allowed'
            : 'Blocked'}
      </span>
      <ChevronRight className="detail-tip" aria-hidden />
    </button>
  )
}
function RoleMark({ signer }: { signer: Signer }) {
  const Icon = signer.master
    ? Crown
    : signer.name === 'Finance'
      ? BriefcaseBusiness
      : signer.name === 'Backup'
        ? Shield
        : signer.name === 'Reserve'
          ? Vault
          : KeyRound
  return <Icon aria-hidden />
}
function SignerSwitch({
  s,
  lost,
  toggle,
  prior,
}: {
  s: Signer
  lost: boolean
  toggle: () => void
  prior?: number
}) {
  return (
    <button
      type="button"
      className={'node signer ' + (lost ? 'missing' : '')}
      role="switch"
      data-future={prior === 0}
      aria-checked={!lost}
      aria-label={s.name + ' available'}
      aria-description={
        prior === 0
          ? 'Simulated availability after approval only.'
          : 'Simulate this key being available. No account changes.'
      }
      title={s.name + ' · ' + shortKey(s.id) + (s.master ? ' · Master key' : '')}
      onClick={toggle}
    >
      <span className="keymark">
        <RoleMark signer={s} />
      </span>
      <span className={'node-name' + (s.name.length > 14 ? ' long-name' : '')}>
        {s.name}
        <small className={prior !== undefined && prior !== s.weight ? 'changed' : ''}>
          {prior === 0 ? 'After approval · ' : 'Weight '}
          {prior && prior !== s.weight ? prior + ' → ' : ''}
          {s.weight}
        </small>
      </span>
      {lost ? (
        <span className="missing-label">Missing</span>
      ) : (
        prior !== 0 && <span className="present-label">Available</span>
      )}
      {prior === 0 ? (
        <span className="pending-key" aria-hidden>
          Draft only
        </span>
      ) : (
        <span className="switch" aria-hidden />
      )}
    </button>
  )
}
type Props = {
  data: Workspace
  setLost: (list: string[]) => void
  view: (v: Workspace['view']) => void
  details: () => void
  edit: () => void
  load: () => void
}
export function Diagram({ data, setLost, view, details, edit, load }: Props) {
  const returnGuardUntil = useRef(0)
  const proposed = data.view === 'proposed'
  const identical = samePolicy(data.current, data.proposed)
  const policy = data[data.view],
    signers = active(policy)
  const lost = presentIds(policy, data.offline)
  const { payment, rotation } = assess(policy, lost)
  const { online, total, usable } = gaugeValues(policy, lost)
  const current = proposed
    ? assess(data.current, presentIds(data.current, data.offline))
    : { rotation, available: usable }
  const canChange = current.rotation.allowed
  const preview = proposed && !identical
  const restoreOwner =
    preview &&
    !canChange &&
    data.source === 'Demo' &&
    lost.length === 1 &&
    lost[0] === keys.Owner &&
    signers.some((s) => s.id === keys.Owner && s.name === 'Owner')
  const adoption = canChange ? 'Can adopt now' : 'Cannot adopt now'
  const size = signers.length
  const compareSize = active(data[proposed ? 'current' : 'proposed']).length
  const paired = Math.min(size, compareSize) === 3 && Math.max(size, compareSize) === 4
  const single = drill(policy)
  const shared = commonLoss(policy, data.groups)
  const blocked = single.filter((r) => !r.rotation.allowed).length
  const one = lost.length === 1 ? names(policy, lost) : ''
  const notice = !payment.allowed
    ? rotation.allowed
      ? 'You can change signers, but payment authorization falls short.'
      : 'Payments and signer changes are both blocked.'
    : !rotation.allowed
      ? 'Payments still work, but you can’t replace ' + (one || 'a signer') + '.'
      : 'There is enough weight for payments and signer changes.'
  const positive = preview ? canChange : rotation.allowed && payment.allowed
  const roomy = size > 5
  return (
    <>
      <section
        className="panel"
        aria-label="Signing policy"
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return
          const panel = e.currentTarget
          const bounds = panel.getBoundingClientRect()
          panel.style.setProperty('--px', Math.round(e.clientX - bounds.left) + 'px')
          panel.style.setProperty('--py', Math.round(e.clientY - bounds.top) + 'px')
        }}
      >
        <div className="panel-head">
          <div className="bank">
            <Landmark aria-hidden />
            <h2>{data.label}</h2>
            <span className={proposed ? 'badge draft' : 'badge'}>
              {data.source === 'Demo'
                ? 'Demo · No wallet'
                : proposed
                  ? 'Simulation'
                  : data.readAt
                    ? 'Testnet'
                    : data.source}
            </span>
          </div>
          <div
            className={'tabs' + (proposed ? ' proposed' : '')}
            role="group"
            aria-label="Compare policies"
          >
            <button onClick={() => view('current')} aria-pressed={!proposed}>
              {!proposed && <Check aria-hidden />} Current
            </button>
            <button onClick={() => view('proposed')} aria-pressed={proposed}>
              {proposed && <Check aria-hidden />} Proposed
            </button>
          </div>
        </div>
        <div
          className={'diagram ' + (roomy ? 'many' : '') + (paired ? ' paired' : '')}
          data-powered={online > 0}
          data-size={size}
          data-pending={preview && !canChange}
        >
          <div className="signer-list">
            {!size && <div className="empty">No active signers</div>}
            {signers.map((s) => (
              <SignerSwitch
                key={s.id}
                s={s}
                prior={
                  proposed
                    ? (data.current.signers.find((k) => k.id === s.id)?.weight ?? 0)
                    : undefined
                }
                lost={lost.includes(s.id)}
                toggle={() =>
                  setLost(lost.includes(s.id) ? lost.filter((id) => id !== s.id) : [...lost, s.id])
                }
              />
            ))}
          </div>
          <svg className="wires" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden>
            {roomy ? (
              <Wire d="M275 150 H500" order={0} off={!online} />
            ) : (
              signers.map((s, i) => {
                const y = 150 + ((i - (size - 1) / 2) * 300) / Math.max(3, size)
                const end = 150 + (y - 150) * 0.34
                return (
                  <Wire
                    key={s.id}
                    order={i}
                    off={lost.includes(s.id)}
                    future={
                      preview && !data.current.signers.some((k) => k.id === s.id && k.weight > 0)
                    }
                    d={'M278 ' + y + ' H302 C355 ' + y + ' 345 ' + end + ' 400 ' + end + ' H500'}
                  />
                )
              })
            )}
          </svg>
          <svg
            className="wires outgoing"
            viewBox="0 0 1000 300"
            preserveAspectRatio="none"
            aria-hidden
          >
            {[0, 1].map((i) => (
              <Wire
                key={i}
                order={i + 3}
                off={!(i ? rotation : payment).allowed}
                d={
                  'M500 ' +
                  (134 + i * 32) +
                  ' H625 C674 ' +
                  (134 + i * 32) +
                  ' 661 ' +
                  (75 + i * 150) +
                  ' 713 ' +
                  (75 + i * 150) +
                  ' H722'
                }
              />
            ))}
          </svg>
          <svg
            className="mobile-wires"
            aria-hidden
            viewBox="0 0 100 180"
            preserveAspectRatio="none"
          >
            <Wire order={0} off={!payment.allowed} d="M0 84 C55 84 33 45 90 45 H100" />
            <Wire order={1} off={!rotation.allowed} d="M0 96 C55 96 33 135 90 135 H100" />
          </svg>
          <Gauge
            approval={
              preview
                ? {
                    available: current.available,
                    required: current.rotation.required,
                    total: active(data.current).reduce((n, s) => n + s.weight, 0),
                  }
                : undefined
            }
            weight={usable}
            total={total}
            pay={payment.required}
            replace={rotation.required}
          />
          <div className="outputs" data-preview={preview}>
            {preview && (
              <div className="after-change">
                <span>If approved</span>
                <b className="draft-total">Weight {usable}</b>
              </div>
            )}
            <Outcome
              label="Send payment"
              gate={payment}
              p={policy}
              show={details}
              future={preview}
            />
            <Outcome
              label="Replace signer"
              gate={rotation}
              p={policy}
              show={details}
              future={preview}
            />
          </div>
        </div>
        {online > usable && (
          <p className="cap">
            Only {usable} of {online} online weight fits the 20-signature envelope limit.
          </p>
        )}
        <div className={'notice ' + (positive ? 'positive' : '')}>
          {positive ? <CircleCheck aria-hidden /> : <TriangleAlert aria-hidden />}
          <div className="verdict" role="status" aria-atomic="true">
            {preview && (
              <span className="sr-status">
                After adoption, {usable} of {total} signing weight. Payment{' '}
                {payment.allowed ? 'allowed' : 'blocked'}. Signer replacement{' '}
                {rotation.allowed ? 'allowed' : 'blocked'}.
              </span>
            )}
            {preview ? (
              <>
                <span>
                  {adoption}
                  <span className="needed">
                    <span aria-hidden className="divider">
                      {' '}
                      ·{' '}
                    </span>
                    Weight {current.available}, need {current.rotation.required}
                  </span>
                </span>
                <small>
                  {canChange
                    ? 'Existing signers can approve. Verify access first.'
                    : 'Restore ' +
                      current.rotation.shortfall +
                      ' more from existing signers. New keys can’t self-approve.'}
                </small>
              </>
            ) : (
              <>
                <span>{notice}</span>
                <small>
                  {online > usable ? 'Signature limit applied. ' : ''}
                  {usable} usable weight · Payment needs {payment.required} · Replacement needs{' '}
                  {rotation.required}
                </small>
              </>
            )}
          </div>
          <button
            onClick={(event) => {
              // See plan and Simulate return share a target. Ignore a second pointer tap
              // during the transition, but allow keyboard and assistive activation.
              if (restoreOwner) {
                if (event.detail > 0 && performance.now() < returnGuardUntil.current) return
                setLost([])
              } else {
                returnGuardUntil.current =
                  !proposed && event.detail > 0 ? performance.now() + 350 : 0
                view(proposed ? 'current' : 'proposed')
              }
            }}
          >
            {restoreOwner ? 'Simulate return' : proposed ? 'View current' : 'See plan'}{' '}
            <ArrowRight aria-hidden />
          </button>
        </div>
      </section>
      <div className="account-tools">
        <span className="read-only">
          <button
            className="link"
            aria-describedby="account-scope"
            aria-haspopup="dialog"
            onClick={load}
          >
            <Wallet aria-hidden />
            Load account
          </button>
          <small id="account-scope">Read only</small>
        </span>
        <button className="link" aria-haspopup="dialog" onClick={edit}>
          <SlidersHorizontal aria-hidden /> Edit policy
        </button>
      </div>
      {proposed && identical && (
        <section className="note">
          <h3>Start with a copy of the current policy</h3>
          <p>Edit Proposed. Current stays intact.</p>
          <button className="link" onClick={edit}>
            Edit proposal <ArrowRight />
          </button>
        </section>
      )}
      {proposed && !identical && (
        <section className="note">
          <h3>Can the team adopt this change?</h3>
          <p>
            {canChange
              ? 'Yes, with the current keys.'
              : 'No. A new signer can’t approve their own addition.'}
          </p>
          <Suspense
            fallback={
              <div
                className="builder-loading"
                role="status"
                aria-label="Opening the transaction builder"
              />
            }
          >
            <ChangeReview
              key={JSON.stringify([data.current, policy, data.offline, data.readAt])}
              data={data}
            />
          </Suspense>
          <details className="compact-info">
            <summary>Authority changes</summary>
            <p>One example per change, all keys available.</p>
            {changes(data.current, policy).map(({ action, extra, lost }) => (
              <p key={action}>
                <b>{action === 'payment' ? 'Send payment' : 'Replace signer'} · </b>
                {extra && (
                  <>
                    Newly allowed for <b>{names(policy, extra.ids)}</b> (weight {extra.before} →{' '}
                    {extra.after}).{' '}
                  </>
                )}
                {lost && (
                  <>
                    No longer allowed for <b>{names(data.current, lost)}</b>.
                  </>
                )}
                {!extra && !lost && 'The same groups have authority.'}
              </p>
            ))}
          </details>
          <button className="link" onClick={() => view('current')}>
            Inspect current policy <ArrowRight />
          </button>
        </section>
      )}
      <section className="loss">
        <div className="line">
          <h2>Single-key loss</h2>
          <span>
            {blocked} of {single.length} {blocked === 1 ? 'blocks' : 'block'} replacement
          </span>
        </div>
        <p id="loss-scope">One missing key per row. Select a row to replay.</p>
        <div className="table-wrap">
          <table aria-describedby="loss-scope">
            <thead>
              <tr>
                <th>Missing signer</th>
                <th>Weight left</th>
                <th>Send payment</th>
                <th>Replace signer</th>
              </tr>
            </thead>
            <tbody>
              {single.map((row, i) => (
                <tr
                  key={row.lostId}
                  aria-current={lost.length === 1 && lost[0] === row.lostId ? 'true' : undefined}
                >
                  <th scope="row">
                    <button
                      className="row-name"
                      onClick={() => {
                        setLost([row.lostId])
                        window.scrollTo(0, 0)
                      }}
                      title="Rehearse just this loss"
                    >
                      <RoleMark signer={signers[i]} />
                      {signers[i].name}
                      <ChevronRight aria-hidden className="replay-icon" />
                    </button>
                  </th>
                  <td>
                    <span className="compact-heading">Weight left </span>
                    {row.available}
                  </td>
                  <td>
                    <span className="compact-heading">Send payment</span>
                    <Status gate={row.payment} />
                  </td>
                  <td>
                    <span className="compact-heading">Replace signer</span>
                    <Status gate={row.rotation} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!single.length && <p className="empty">No active signing weight.</p>}
        </div>
        <div className="below">
          <button className="link" onClick={details}>
            <CircleHelp /> How this works
          </button>
        </div>
      </section>
      {shared.length > 0 && (
        <section className="note">
          <h3>Shared devices</h3>
          {shared.map((g) => (
            <button
              key={g.label}
              className="shared"
              onClick={() => {
                setLost(g.ids)
                window.scrollTo(0, 0)
              }}
            >
              <b>Lose {g.label}</b>
              <span>{names(policy, g.ids)}</span>
              <span>
                Payment <Status gate={g.payment} />
              </span>
              <span>
                Replace <Status gate={g.rotation} />
              </span>
              <ArrowRight />
            </button>
          ))}
        </section>
      )}
    </>
  )
}
