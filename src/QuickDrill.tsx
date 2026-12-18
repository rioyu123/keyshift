import { useState } from 'react'
import {
  CircleCheck,
  Check,
  TriangleAlert,
  Laptop,
  Smartphone,
  KeyRound,
  X,
  HardDrive,
  ArrowRight,
} from 'lucide-react'
import { assess, type Policy } from './engine'
import { limits } from './limits'
import { separate } from './separation'
import { deviceUnits } from './devices'

const policy: Policy = {
  low: 2,
  medium: 2,
  high: 2,
  signers: ['A', 'B', 'C'].map((id, i) => ({ id, name: id, master: i === 0, weight: 1 })),
}
const goals = { pay: 2, change: 2, losses: 1 }
const shared = { A: 'Phone', B: 'Laptop', C: 'Laptop' }
const moves = separate(policy, shared, goals)!
const split = { ...shared, [moves[0]]: 'Spare' }
const steps = [
  { title: 'Two keys share one laptop', action: 'Lose one laptop key' },
  { title: 'One key offline. Two still work.', action: 'Lose the laptop' },
  { title: 'One lost laptop takes two keys offline', action: 'Move a key to a spare device' },
  { title: 'One key per device', action: 'Back to rehearsal' },
]
export function QuickDrill({ finish }: { finish: () => void }) {
  const [step, next] = useState(0)
  const groups = step === 3 ? split : shared
  const devices = deviceUnits(policy, groups)
  const laptop = devices.find((d) => d.name === 'Laptop')!
  const absent = step === 0 ? [] : step === 1 ? [laptop.ids[0]] : laptop.ids
  const r = assess(policy, absent)
  const bounds = limits(policy, groups, goals)
  return (
    <div className="quick">
      <ol className="steps" aria-label="Drill progress">
        {['Setup', 'Try it', 'See the risk', 'Fix it'].map((item, i) => (
          <li
            key={item}
            aria-current={step === i ? 'step' : undefined}
            className={step >= i ? 'reached' : ''}
          >
            <b>{step > i ? <Check aria-label="Completed" /> : i + 1}</b>
            {item}
          </li>
        ))}
      </ol>
      <p>Demo · No wallet. Any 2 of 3 keys can approve.</p>
      <div aria-live="polite" aria-atomic="true">
        <h3>{steps[step].title}</h3>
        <div className="quick-devices" key={step}>
          {devices.map((d) => {
            const Icon = d.name === 'Laptop' ? Laptop : d.name === 'Phone' ? Smartphone : HardDrive
            const lost = d.ids.every((k) => absent.includes(k))
            return (
              <div key={d.name} className={lost ? 'down' : ''}>
                <Icon />
                <strong>{d.name}</strong>
                <div>
                  {d.ids.map((k) => (
                    <span key={k} className={absent.includes(k) ? 'missing' : ''}>
                      {absent.includes(k) ? <X aria-hidden /> : <KeyRound aria-hidden />}
                      {k}
                      <span className="quick-label">
                        {absent.includes(k) ? ' offline' : ' available'}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <div className={'quick-result ' + (r.rotation.allowed ? 'ok' : 'bad')}>
          {r.rotation.allowed ? <CircleCheck aria-hidden /> : <TriangleAlert aria-hidden />}
          {policy.signers.length - absent.length} of {policy.signers.length} keys available ·{' '}
          {r.rotation.allowed ? 'Can pay and change signers' : 'Both actions blocked'}
        </div>
        <p>
          {
            [
              'Keep two devices available after one loss.',
              'Now try losing the whole laptop.',
              'The phone alone falls short. The laptop alone could sign.',
              `The phone and spare still have weight ${bounds.remaining}. No device can sign alone.`,
            ][step]
          }
        </p>
      </div>
      <div className="actions">
        {step > 0 && (
          <button className="link" onClick={() => next(0)}>
            Start again
          </button>
        )}
        <button className="btn primary" onClick={() => (step === 3 ? finish() : next(step + 1))}>
          {steps[step].action}
          <ArrowRight />
        </button>
      </div>
      <small>Your rehearsal stays unchanged.</small>
    </div>
  )
}
