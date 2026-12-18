import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { assess } from './engine'
import { deviceUnits } from './devices'
import { mountLid } from './lidMotion'
import deck from './deck.webp'
import './lid.css'

const policy = {
  low: 2,
  medium: 2,
  high: 2,
  signers: ['A', 'B', 'C'].map((id, i) => ({ id, name: id, master: i === 0, weight: 1 })),
}
const groupNames = (split: boolean) => ({
  A: 'Phone',
  B: 'Laptop',
  C: split ? 'Backup phone' : 'Laptop',
})
const copy = [
  [
    'Three keys. Two devices.',
    'Each key has one vote. Any 2 can approve a payment.',
    'Lose the laptop',
  ],
  [
    'Laptop lost. Payment blocked.',
    'You lost B and C. A alone isn’t enough.',
    'Rewind before the loss',
    'Back',
  ],
  [
    'Rewind. Move key C.',
    'Put C on a separate device before the loss.',
    'Move C to backup phone',
    'Back',
  ],
  [
    'Three keys. Three devices.',
    'Lose the same laptop. Can you still pay?',
    'Lose the laptop again',
    'Back',
  ],
  [
    'Same loss. You can still pay.',
    'A and C survived on separate devices. That’s 2-of-3 multisig.',
    '',
    'Replay drill',
  ],
]

function Cap({ letter }: { letter: string }) {
  return (
    <div className={'lid-cap ' + (letter === 'C' ? 'teal' : 'blue')}>
      <svg viewBox="0 0 40 21">
        <use href="#key" />
      </svg>
      <b>{letter}</b>
    </div>
  )
}
function Film() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => {
      dialog.close()
    }
  }, [])
  function close() {
    window.location.replace('#devices')
  }
  return (
    <dialog
      className="lid-film"
      aria-label="Keyshift film"
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div>
        <div className="film-heading">
          <strong>Lose the laptop</strong>
          <button onClick={close}>Close</button>
        </div>
        <video
          preload="metadata"
          aria-label="A simulated laptop loss, before and after moving key C"
          autoPlay
          controls
          playsInline
          src="/assets/keyshift-13.mp4"
        >
          <track kind="captions" label="English" srcLang="en" src="/assets/keyshift-13.vtt" />
        </video>
      </div>
    </dialog>
  )
}
export default function LidTest({
  openSimulator,
  film,
}: {
  openSimulator: () => void
  film: boolean
}) {
  const root = useRef<HTMLElement>(null),
    header = useRef<HTMLElement>(null)
  const [step, setStep] = useState(0)
  const [menu, setMenu] = useState(false)
  const moved = useRef(false)
  useLayoutEffect(
    () =>
      mountLid(root.current!, (n) => {
        moved.current = true
        setMenu(false)
        setStep(n)
      }),
    [],
  )
  useLayoutEffect(() => {
    if (moved.current)
      root.current
        ?.querySelector<HTMLElement>('.lid-primary:not([hidden])')
        ?.focus({ preventScroll: true })
  }, [step])
  useEffect(() => {
    if (!menu) return
    function close(e: Event) {
      if (!header.current?.contains(e.target as Node)) setMenu(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenu(false)
        header.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    window.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
      window.removeEventListener('keydown', escape)
    }
  }, [menu])
  const split = step >= 3,
    closed = step === 1 || step === 4
  const units = deviceUnits(policy, groupNames(split))
  const result = assess(policy, closed ? units.find((u) => u.name === 'Laptop')!.ids : [])
  const count = result.available + ' of ' + policy.signers.length + ' usable'
  const status = result.payment.allowed
    ? closed
      ? 'A + C can pay'
      : 'Ready to pay'
    : 'Payment blocked'
  const description =
    units
      .map(
        (u) =>
          u.name +
          ' holds ' +
          u.ids.join(' and ') +
          (u.name === 'Laptop' && closed ? ', offline' : ', available'),
      )
      .join('. ') + '.'
  const [title, sub, action, other] = copy[step]
  return (
    <div className="lid-test">
      {film && <Film />}
      <svg className="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <symbol id="key" viewBox="0 0 40 21">
          <path d="M18 7a8.4 8.4 0 1 0 0 7h6l2.6 3 2.8-3h3.4l3.9-4.3-2-2.7Z" />
          <circle fill="currentColor" stroke="none" cx="8.2" cy="10.6" r="1.65" />
        </symbol>
        <symbol id="arrow" viewBox="0 0 24 24">
          <path d="M3 12h17m-7.2-7.4 7.4 7.4-7.4 7.4" />
        </symbol>
        <symbol id="shield" viewBox="0 0 24 24">
          <path d="M12 2c2.8 1.9 6 3.1 9 3.6v5.2c0 5.2-3.4 9-9 11.2-5.6-2.2-9-6-9-11.2V5.6C6 5.1 9.2 3.9 12 2Z" />
        </symbol>
        <symbol id="yes" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.8" />
          <path d="m7.6 12 3 3.1 5.9-6.2" />
        </symbol>
        <symbol id="no" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.8" />
          <path d="M8.2 12h7.6" />
        </symbol>
      </svg>
      <header ref={header}>
        <div className="lid-bar">
          <div className="wordmark">
            <img src="/key.svg" alt="" />
            Keyshift<span>Stellar · 2 keys to pay</span>
          </div>
          <button
            id="menu"
            aria-controls="links"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            Menu
          </button>
          <nav className={menu ? 'open' : ''} id="links" aria-label="Other rehearsals">
            <a href="#story">Team drill</a>
            <a href="#lab" onClick={openSimulator}>
              Simulator <span aria-hidden="true">↗</span>
            </a>
          </nav>
        </div>
      </header>
      <main data-step={step + 1} ref={root}>
        <section className="lid-intro" aria-label="Instructions">
          <div id="steps" role="img" aria-label={'Step ' + (step + 1) + ' of 5'}>
            {copy.map(([t], i) => (
              <i key={t} className={i <= step ? 'on' : ''} />
            ))}
          </div>
          <h1 id="title">{title}</h1>
          <p id="sub">{sub}</p>
        </section>
        <section className="board" aria-label="Simulated devices" aria-describedby="description">
          <div className="stage">
            <div className="hardware" aria-hidden="true">
              <div className="legend laptop-label">
                <b>Laptop</b>
                <span id="holding">{closed ? 'Offline' : split ? 'Holds B' : 'Holds B & C'}</span>
              </div>
              <div className="legend phone-label">
                <b>Phone</b>Holds A
              </div>
              <div className="legend spare-label">
                <b>Backup phone</b>
                <span id="spareText">{split ? 'Holds C' : 'Place C here'}</span>
              </div>
              <div className="offline">
                <span>
                  <b>B</b>
                  {!split && <b>C</b>}
                </span>
                Laptop lost
              </div>
              <span className="equipment laptop-name">Laptop</span>
              <span className="equipment phone-name">Phone</span>
              <span className="equipment third-name">Backup phone</span>
              <div className="laptop">
                <div className="base">
                  <img alt="" draggable="false" src={deck} fetchPriority="high" />
                </div>
                <div className="hinge">
                  <div className="lid">
                    <div className="display casing">
                      <div className="glass">
                        <div className="socket pair" id="b">
                          <Cap letter="B" />
                        </div>
                        <div className="socket pair right" id="cSlot">
                          <Cap letter="C" />
                        </div>
                      </div>
                    </div>
                    <div className="backplate"></div>
                  </div>
                </div>
              </div>
              <div className="phone casing phone-a">
                <div className="glass">
                  <div className="socket" id="a">
                    <Cap letter="A" />
                  </div>
                </div>
              </div>
              <div className="moveHint">
                <svg viewBox="0 0 36 32" preserveAspectRatio="none">
                  <path d="M1 1C28 1 29 23 3.2 30.5m2.7-3.9-2.7 3.9 4.8 1.1" />
                </svg>
              </div>
              <div id="target" className="phone slot">
                <div className="casing">
                  <div className="glass">
                    <div className="socket" id="onSpare">
                      <Cap letter="C" />
                    </div>
                  </div>
                </div>
              </div>
              <div id="flying" className="socket">
                <Cap letter="C" />
              </div>
            </div>
            <button hidden={closed || step === 2} id="loss" aria-label="Simulate laptop loss">
              <span>Laptop</span>
            </button>
            <button
              id="pick"
              aria-label="Move key C to the backup phone"
              hidden={step !== 2}
            ></button>
            <button id="drop" aria-label="Place C here" hidden={step !== 2}></button>
            <div className="lid-meter">
              <div className="rail" aria-hidden="true">
                {policy.signers.map(({ id }, i) => (
                  <i key={id} className={i < result.available ? 'on' : ''} />
                ))}
                <span>{result.payment.required} needed</span>
              </div>
              <div className="lid-readout">
                <span id="count">{count}</span>
                <strong>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <use id="statusIcon" href={result.payment.allowed ? '#yes' : '#no'} />
                  </svg>
                  <span id="status">{status}</span>
                </strong>
              </div>
            </div>
          </div>
          <p className="sr" id="description">
            {description}
          </p>
        </section>
        <section className="lid-actions" aria-label="Drill actions">
          <div className="buttons">
            <button className="lid-primary" id="act" hidden={step === 4}>
              <span id="action">{action}</span>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <use href="#arrow" />
              </svg>
            </button>
            <a className="lid-primary" id="maya" hidden={step !== 4} href="#story">
              Try Maya’s team drill
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <use href="#arrow" />
              </svg>
            </a>
            <div className="others">
              <a href="#film" aria-haspopup="dialog" id="watch" hidden={step !== 0}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9.75" />
                  <path d="m10 8 6 4-6 4Z" fill="currentColor" strokeWidth="1" />
                </svg>
                Watch 24s
              </a>
              <a href="#lab" onClick={openSimulator} id="open-lab" hidden={step !== 4}>
                Simulator ↗
              </a>
              <button id="secondary" hidden={!other}>
                {other}
              </button>
            </div>
          </div>
          <p className="disclaimer">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <use href="#shield" />
            </svg>
            Stellar demo · No wallet needed.
          </p>
        </section>
        <div id="announce" className="sr" role="status" aria-live="polite" aria-atomic="true">
          {title} {count}. {status}.
        </div>
      </main>
    </div>
  )
}
