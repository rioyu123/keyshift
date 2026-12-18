import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Minus,
  RotateCcw,
  ShieldCheck,
  PhoneOff,
} from 'lucide-react'
import { assess, type Gate, type Policy } from './engine'
import { keys, original, prepared } from './model'
import './story.css'
import { captureVote, deliverVote } from './transfer'

const people = [
  { id: keys.Owner, name: 'Maya', role: 'Owner' },
  { id: keys.Finance, name: 'Leo', role: 'Finance' },
  { id: keys.Backup, name: 'Sam', role: 'Backup' },
  { id: keys.Reserve, name: 'Ava', role: 'Reserve' },
]
const initialLoss = [keys.Owner]
function Answer({ action, gate }: { action: string; gate: Gate }) {
  return (
    <div className="story-rule" data-pass={gate.allowed}>
      <strong>{action}</strong>
      <span>
        Needs {gate.required}
        <span className="story-sr"> votes</span>
      </span>
      <b key={gate.shortfall}>
        {gate.allowed ? <Check aria-hidden /> : <Minus aria-hidden />}
        {gate.allowed ? 'Yes' : gate.shortfall + ' short'}
      </b>
    </div>
  )
}

// In the prepared example every phone has one vote. Describe all available pairs.
function paymentExample(gate: Gate, missing: string[]) {
  if (!gate.allowed) return 'No available pair can pay right now.'
  const names = people.filter((p) => !missing.includes(p.id)).map((p) => p.name)
  if (names.length === 4) return 'Any two teammates can pay together.'
  if (names.length === 3)
    return 'Any two of ' + names[0] + ', ' + names[1] + ' and ' + names[2] + ' can pay.'
  return names.join(' and ') + ' can pay together.'
}

// Apply the same missing phones to both snapshots. Ava was not a signer in the first.
function Comparison({ missing }: { missing: string[] }) {
  function outcome(policy: Policy) {
    return assess(
      policy,
      missing.filter((id) => policy.signers.some((s) => s.id === id)),
    )
  }
  const old = outcome(original)
  const next = outcome(prepared)
  const names = people.filter((p) => missing.includes(p.id)).map((p) => p.name)
  const result = (gate: Gate) => (gate.allowed ? 'Yes' : gate.shortfall + ' short')
  return (
    <table className="vote-comparison">
      <caption>{names.length ? names.join(', ') + ' offline' : 'All phones available'}</caption>
      <thead>
        <tr>
          <th scope="col">Team</th>
          <th scope="col">Before</th>
          <th scope="col">With Ava</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Votes left</th>
          <td>{old.available}</td>
          <td>{next.available}</td>
        </tr>
        <tr>
          <th scope="row">Pay (2)</th>
          <td>{result(old.payment)}</td>
          <td>{result(next.payment)}</td>
        </tr>
        <tr>
          <th scope="row">Add teammate (3)</th>
          <td>{result(old.rotation)}</td>
          <td>{result(next.rotation)}</td>
        </tr>
      </tbody>
    </table>
  )
}

export default function Story({ open }: { open: (page: 'home' | 'evidence') => void }) {
  const [scene, setScene] = useState(0)
  const [lost, setLost] = useState(initialLoss)
  const [help, setHelp] = useState(false)
  const [moving, setMoving] = useState(false)
  const [tried, setTried] = useState(false)
  const guard = useRef(0)
  const transfer = useRef<ReturnType<typeof captureVote>>(null)
  const roster = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const source = transfer.current
    transfer.current = null
    if (!source || !roster.current) return
    return deliverVote(roster.current, source, () => setMoving(false))
  }, [scene])
  const heading = useRef<HTMLHeadingElement>(null)
  // The token needs its destination in the DOM before it can fly.
  // Keep the team total stable while one of Maya’s votes is in transit.
  const step = moving ? 1 : scene
  const planned = step >= 2
  const before = step === 1
  const replay = step === 3
  const shared = step === 2
  const policy = planned ? prepared : original
  const missing = replay ? lost : scene === 0 ? initialLoss : []
  const { available, payment, rotation } = assess(policy, missing)
  const title = shared
    ? 'Four votes. Four phones.'
    : before
      ? 'Go back one day.'
      : !planned
        ? 'Maya lost her phone.'
        : missing.length === 1 && missing[0] === keys.Owner
          ? 'Same loss. 3 votes left.'
          : missing.length === 1
            ? people.find((p) => p.id === missing[0])!.name + ' is offline.'
            : missing.length === 0
              ? 'Everyone is here.'
              : missing.length + ' phones offline.'
  const question = shared
    ? 'Ava gets 1 vote. Maya can’t pay alone.'
    : before
      ? 'Maya still has her phone.'
      : !planned
        ? 'She held 2 votes on a shared account.'
        : missing.length === 1
          ? !tried
            ? 'Try losing Leo’s phone too.'
            : 'Switch another phone off.'
          : 'Try switching phones on or off.'
  const answer = moving
    ? 'One vote is moving from Maya to Ava.'
    : shared
      ? 'Lose any phone and keep 3 votes.'
      : before
        ? 'Maya and Leo have the 3 votes to add Ava.'
        : !planned
          ? 'Leo and Sam can pay, but can’t add Ava.'
          : available === 3
            ? missing[0] === keys.Owner
              ? 'Ava’s vote makes 3. Both actions work.'
              : 'Three phones can still do both.'
            : available === 4
              ? 'All four phones are on.'
              : payment.allowed
                ? 'One more vote to add someone.'
                : 'Bring back ' +
                  payment.shortfall +
                  ' more ' +
                  (payment.shortfall === 1 ? 'phone' : 'phones') +
                  ' to pay.'
  function go(to: number, detail: number) {
    if (moving && to > scene) return
    if (detail > 0 && performance.now() < guard.current) return
    guard.current = detail > 0 ? performance.now() + 350 : 0
    transfer.current = scene === 1 && to === 2 ? captureVote(roster.current) : null
    setMoving(!!transfer.current)
    setScene(to)
    setTried(false)
    setLost(initialLoss)
    setHelp(false)
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  return (
    <div className="story" data-explore={replay && !tried}>
      <header>
        <div className="story-bar">
          <div className="story-logo">
            <img src="/key.svg" alt="" />
            Keyshift
          </div>
          <a href="#lab" onClick={() => open('home')}>
            Simulator <ArrowUpRight aria-hidden />
          </a>
        </div>
      </header>
      <main className="story-main">
        <div className="story-head">
          <h1 ref={heading} tabIndex={-1}>
            <span key={step}>{title}</span>
          </h1>
          <div className="story-progress" aria-label={'Step ' + (step + 1) + ' of 4'} role="img">
            <span>{step + 1} of 4</span>
            {[0, 1, 2, 3].map((i) => (
              <i key={i} data-on={i <= step} />
            ))}
          </div>
          <p key={step}>{question}</p>
        </div>
        <section
          className="story-stage"
          data-scene={scene}
          data-moving={moving}
          aria-label="Team votes and account rules"
        >
          <div className="story-people" ref={roster}>
            {people.map(({ id, name }, i) => {
              const votes = policy.signers.find((s) => s.id === id)?.weight ?? 0
              if (scene < 2 && id === keys.Reserve)
                return (
                  <div key={id} className="story-person joining">
                    <span className="portrait portrait-3" aria-hidden />
                    <span className="story-id">
                      <strong>Ava</strong>
                      <span>Waiting</span>
                    </span>
                    <span className="story-votes" aria-hidden>
                      <i />
                    </span>
                  </div>
                )
              const absent = missing.includes(id)
              const tokenCount = moving ? 1 : votes
              const label = absent
                ? planned
                  ? id === keys.Owner
                    ? 'Lost'
                    : 'Offline'
                  : '2 lost'
                : votes === 1 || (moving && id === keys.Owner)
                  ? '1 vote'
                  : votes + ' votes'
              const contents = (
                <>
                  <span className={'portrait portrait-' + i} aria-hidden />
                  <span className="story-id">
                    <strong>{name}</strong>
                    <span>
                      {absent && !planned && <PhoneOff aria-hidden />}
                      {label}
                    </span>
                  </span>
                  {!replay && (
                    <span className="story-votes" aria-hidden>
                      {Array.from({ length: tokenCount }, (_, v) => (
                        <i key={v}>{!absent && <Check />}</i>
                      ))}
                    </span>
                  )}
                  {replay && (
                    <i aria-hidden className="phone-control">
                      <Check />
                    </i>
                  )}
                </>
              )
              return replay ? (
                <button
                  key={id}
                  type="button"
                  className="story-person"
                  data-away={absent}
                  role="switch"
                  aria-checked={!absent}
                  aria-label={name + ' phone available'}
                  aria-description="Each phone contributes one vote when available."
                  onClick={() => {
                    setTried(true)
                    setLost((list) =>
                      list.includes(id) ? list.filter((k) => k !== id) : [...list, id],
                    )
                  }}
                >
                  {contents}
                </button>
              ) : (
                <div key={id} className="story-person" data-away={absent}>
                  {contents}
                </div>
              )
            })}
          </div>
          <div className="story-results" role="status" aria-atomic="true">
            <h2>
              <b key={available}>{available}</b>
              {moving
                ? ' team votes · 1 moving'
                : ' team ' + (available === 1 ? 'vote' : 'votes') + ' available'}
            </h2>
            <Answer action="Pay a supplier" gate={payment} />
            <Answer action="Add a teammate" gate={rotation} />
            <p key={answer}>{answer}</p>
          </div>
        </section>
        <div className="story-actions">
          <p>
            <ShieldCheck aria-hidden />
            {replay
              ? 'Stellar Testnet is a practice network.'
              : 'Stellar demo · No wallet or money'}
          </p>
          <div className="story-buttons">
            {scene !== 0 && (
              <button className="story-prev" onClick={(e) => go(scene - 1, e.detail)}>
                <ArrowLeft aria-hidden />
                Back
              </button>
            )}
            {replay ? (
              <a
                className="story-next"
                href="#lab"
                onClick={(e) => {
                  if (e.detail > 0 && performance.now() < guard.current) e.preventDefault()
                  else open('evidence')
                }}
              >
                See sample records <ArrowRight aria-hidden />
              </a>
            ) : (
              <button
                className="story-next"
                aria-disabled={moving || undefined}
                onClick={(e) => go(scene + 1, e.detail)}
              >
                {shared ? 'Replay the loss' : before ? 'Move 1 vote to Ava' : 'Try a safer setup'}
                <ArrowRight aria-hidden />
              </button>
            )}
          </div>
        </div>
        <div className="story-guide">
          {replay && (
            <button className="start-over" onClick={(e) => go(0, e.detail)}>
              <RotateCcw aria-hidden />
              Start again
            </button>
          )}
          <button aria-expanded={help} aria-controls="story-help" onClick={() => setHelp(!help)}>
            <ChevronDown aria-hidden />
            {replay ? 'Compare setups' : 'How do votes work?'}
          </button>

          <div hidden={!help} id="story-help">
            {help && (
              <>
                {replay && <Comparison missing={missing} />}
                <p>
                  <b>{replay ? 'Same phones, different votes.' : 'One check is one vote.'}</b>{' '}
                  {replay
                    ? 'Each phone holds a signing key. Maya’s key went from two votes to one. Ava’s new key has one vote.'
                    : 'This Stellar account needs 2 votes to pay and 3 to change who can sign. A vote is one unit of signing weight.'}
                </p>
                <p>
                  <b>{planned ? 'The trade-off.' : 'Why plan ahead?'}</b>{' '}
                  {planned
                    ? 'Maya can no longer pay alone. ' + paymentExample(payment, missing)
                    : 'Leo and Sam have two votes together. They need Maya to add Ava. Ava can’t vote to add herself.'}
                </p>
                <p className="story-map">
                  <b>Simulator names</b> · {people.map((p) => p.name + ' = ' + p.role).join(' · ')}.
                </p>
                <div className="story-more">
                  <a href="#devices">
                    Try losing a laptop <ArrowRight aria-hidden />
                  </a>
                  <a href="#film">
                    Watch the 24s example <ArrowRight aria-hidden />
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
