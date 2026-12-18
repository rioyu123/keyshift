import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Laptop,
  Fingerprint,
  Wallet,
  SlidersHorizontal,
  CircleHelp,
  Plus,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-react'
import { assess, validate, type Policy, type Signer } from './engine'
import { fetchAccount, names, presentIds, shortKey, type Workspace } from './model'
import { Status } from './Diagram'
import results from '../proof/results.json'

export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const Mark =
    title === 'One laptop, two keys'
      ? Laptop
      : title === 'Load account'
        ? Wallet
        : title === 'Edit policy'
          ? SlidersHorizontal
          : title === 'How this works'
            ? CircleHelp
            : Fingerprint
  function dismiss() {
    const hasProgress =
      Number(ref.current?.querySelector('[data-verified]')?.getAttribute('data-verified')) > 0
    if (!hasProgress || window.confirm('End this drill and clear the verified check-ins?')) close()
  }
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss()
      }}
    >
      <div className="modal">
        <div className="line">
          <h2 id="modal-title">
            <Mark aria-hidden />
            {title}
          </h2>
          <button aria-label="Close" className="icon" onClick={dismiss}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Loader({
  join,
  onLoad,
  reset,
}: {
  join: () => void
  onLoad: (p: Policy, address: string) => void
  reset: () => void
}) {
  const [address, setAddress] = useState('')
  const [pending, setPending] = useState(false)
  const [fault, setFault] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending) return
        setPending(true)
        setFault('')
        const abort = new AbortController()
        controller.current = abort
        const timer = setTimeout(() => abort.abort(), 12000)
        try {
          const p = await fetchAccount(address.trim(), abort.signal)
          if (!abort.signal.aborted) onLoad(p, address.trim())
        } catch (err) {
          setFault(
            abort.signal.aborted ? 'Testnet Horizon timed out. Try again.' : (err as Error).message,
          )
        } finally {
          clearTimeout(timer)
          setPending(false)
        }
      }}
    >
      <p>Stellar Testnet · Only the public G-address goes to Horizon. Never paste a secret key.</p>
      <label>
        Public address
        <input
          type="text"
          autoComplete="off"
          disabled={pending}
          spellCheck={false}
          placeholder="G…"
          value={address}
          onChange={(e) => {
            const v = e.target.value.trim()
            if (/^s/i.test(v)) {
              setAddress('')
              setFault('Only public G-addresses are accepted.')
            } else {
              setAddress(v)
              setFault('')
            }
          }}
        />
      </label>
      {fault && (
        <p className="bad" role="alert">
          {fault}
        </p>
      )}
      <p>
        <button
          type="button"
          className="link"
          disabled={pending}
          onClick={() => setAddress(results.accountId)}
        >
          Use the demo account’s latest state
        </button>
      </p>
      <p>
        <button className="link" type="button" disabled={pending} onClick={join}>
          Join a check-in
        </button>{' '}
        with an invitation from your coordinator.
      </p>
      <p>Loading resets the rehearsal. Reset demo restores the original policy.</p>
      <div className="actions">
        <button type="button" className="btn" onClick={reset}>
          <RotateCcw /> Reset demo
        </button>
        <button className="btn primary" type="submit" disabled={pending || !address}>
          {pending ? 'Loading…' : 'Load from Testnet'}
        </button>
      </div>
    </form>
  )
}

type EditProps = { state: Workspace; save: (p: Policy, groups: Workspace['groups']) => void }
export function Editor({ state, save }: EditProps) {
  const [candidate, setCandidate] = useState('')
  const [draft, setDraft] = useState(state[state.view])
  const [groups, setGroups] = useState(state.groups)
  const [error, setError] = useState('')
  const active = draft.signers.filter((x) => x.weight > 0)
  function nextName() {
    const used = new Set(draft.signers.map((s) => s.name.trim().toLowerCase()))
    let n = draft.signers.length
    while (used.has('new signer ' + n)) n++
    return 'New signer ' + n
  }
  function patch(s: Signer, changes: Partial<Signer>) {
    setDraft({
      ...draft,
      signers: draft.signers.map((x) => (x.id === s.id ? { ...s, ...changes } : x)),
    })
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        try {
          if (candidate) throw Error('Select Add public key or clear the address first.')
          validate(draft)
          const used = new Set(
            draft.signers.map((s) => s.name.trim().toLowerCase()).filter(Boolean),
          )
          if (used.size !== draft.signers.length) throw Error('Give each signer a unique name.')
          save(
            { ...draft, signers: draft.signers.map((s) => ({ ...s, name: s.name.trim() })) },
            groups,
          )
        } catch (err) {
          setError((err as Error).message)
        }
      }}
    >
      <p>
        Local simulation only.{' '}
        {state.view === 'current'
          ? 'Changing keys, weights or thresholds resets Proposed.'
          : 'Editing Proposed leaves Current unchanged.'}{' '}
        Matching labels group keys on one device.
      </p>
      <div className="thresholds">
        {(['low', 'medium', 'high'] as const).map((key, i) => (
          <label key={key}>
            {['Source · Low', 'Payment · Medium', 'Signer · High'][i]}
            <input
              type="number"
              required
              value={Number.isNaN(draft[key]) ? '' : draft[key]}
              min="0"
              max="255"
              onChange={(e) => setDraft({ ...draft, [key]: e.target.valueAsNumber })}
            />
          </label>
        ))}
      </div>
      <div className="form-grid">
        <b>Signer</b>
        <b>Weight</b>
        <b>Shared device</b>
        <span />
        {draft.signers.map((s, i) => (
          <div className="fields" key={s.id}>
            <label>
              <input
                aria-label={'Name ' + (i + 1)}
                maxLength={24}
                required
                value={s.name}
                onChange={(e) => patch(s, { name: e.target.value })}
              />
              <small title={s.id}>
                {s.master ? 'Master · ' : ''}
                {s.id.startsWith('local-') ? 'Simulated' : shortKey(s.id)}
              </small>
            </label>
            <input
              type="number"
              aria-label={'Weight ' + (i + 1)}
              required
              value={Number.isNaN(s.weight) ? '' : s.weight}
              min={s.master ? 0 : 1}
              max="255"
              onChange={(e) => patch(s, { weight: e.target.valueAsNumber })}
            />
            <input
              aria-label={'Device ' + (i + 1)}
              maxLength={22}
              placeholder="Separate"
              value={groups[s.id] ?? ''}
              onChange={(e) => setGroups({ ...groups, [s.id]: e.target.value })}
            />
            {s.master ? (
              <span />
            ) : (
              <button
                className="icon"
                type="button"
                aria-label={'Remove ' + s.name}
                onClick={() =>
                  setDraft({ ...draft, signers: draft.signers.filter((x) => x !== s) })
                }
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="link"
        disabled={draft.signers.length >= 21 || !!candidate}
        onClick={() =>
          setDraft({
            ...draft,
            signers: [
              ...draft.signers,
              {
                id: 'local-' + crypto.randomUUID(),
                name: nextName(),
                master: false,
                weight: 1,
              },
            ],
          })
        }
      >
        <Plus /> Add simulated signer
      </button>
      {state.view === 'proposed' && state.readAt && draft.signers.length < 21 && (
        <div className="address-entry">
          <label>
            Add a public signer to the draft
            <input
              autoComplete="off"
              spellCheck={false}
              placeholder="Testnet G-address"
              value={candidate}
              onChange={(e) => {
                const v = e.target.value.trim()
                setCandidate(/^s/i.test(v) ? '' : v)
                setError(/^s/i.test(v) ? 'Use a public G-address only.' : '')
              }}
            />
          </label>
          <button
            className="btn"
            disabled={!candidate}
            type="button"
            onClick={async () => {
              const { isPublicAddress } = await import('./addresses')
              if (!isPublicAddress(candidate))
                return setError('Enter a valid Stellar public G-address.')
              if (draft.signers.some((s) => s.id === candidate))
                return setError('That key is already included.')
              setDraft({
                ...draft,
                signers: [
                  ...draft.signers,
                  { id: candidate, name: shortKey(candidate), master: false, weight: 1 },
                ],
              })
              setCandidate('')
              setError('')
            }}
          >
            Add public key
          </button>
        </div>
      )}
      <p>
        Set master weight to 0 to disable it. The account ID stays the same. {active.length} active
        keys.
      </p>
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            setCandidate('')
            setDraft(state.current)
            setGroups(state.groups)
            setError('')
          }}
        >
          Use current policy
        </button>
        <button className="btn primary">Apply locally</button>
      </div>
    </form>
  )
}
export function Details({ state }: { state: Workspace }) {
  const p = state[state.view]
  const result = assess(p, presentIds(p, state.offline))
  return (
    <>
      <p>All operations use one classic account. Key access is assumed.</p>
      <p>
        Source {p.low} · Payments {p.medium} · Signer changes {p.high}. Both actions also require
        the source threshold and at least one signature.
      </p>
      {[result.payment, result.rotation].map((g, i) => (
        <div className="note" key={i}>
          <div className="line">
            <b>{i ? 'Replace signer' : 'Send payment'}</b>
            <Status gate={g} />
          </div>
          <p>
            {g.allowed
              ? 'One signing group is ' + names(p, g.quorum) + '.'
              : g.shortfall + ' more signing weight needed.'}
          </p>
        </div>
      ))}
      <p>
        Keyshift counts up to 20 Ed25519 keys per envelope, highest weight first. Replacing the
        master key sets its weight to 0 and adds a signer. New keys can’t approve themselves.
      </p>
      <p>
        “Allowed” checks signing weight only. Balance, reserve, fees and preconditions still apply.
      </p>
      <a
        href="https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations"
        target="_blank"
        rel="noreferrer"
      >
        Read Stellar operation rules
      </a>
    </>
  )
}
