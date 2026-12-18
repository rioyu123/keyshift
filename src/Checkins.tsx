import { useEffect, useState } from 'react'
import { Choice } from './Choice'
import { Copy, Check, KeyRound } from 'lucide-react'
import { Keypair } from '@stellar/stellar-sdk/base'
import { assess, type Policy } from './engine'
import { active, checkFresh, shortKey, type Workspace } from './model'
import { createDrill, verifyCheckin } from './attendance'
import { invitation } from './invitation'
import { signCheckin } from './wallet'
import { AttendancePlan } from './AttendancePlan'
import type { Targets } from './limits'
import { Status } from './Diagram'

// Practice keys stay in memory. The function can sign only the challenge
// made here, never caller-supplied bytes or a transaction.
async function begin(policy: Policy, practice: boolean) {
  if (!practice) {
    await checkFresh(policy, AbortSignal.timeout(12000))
    return {
      policy,
      ...(await createDrill(policy)),
      simulate: null,
      originalIds: new Map(policy.signers.map((s) => [s.id, s.id])),
    }
  }
  const originalIds = new Map<string, string>()
  const pairs = new Map<string, Keypair>()
  const signers = policy.signers.map((s) => {
    const key = Keypair.random()
    const id = key.publicKey()
    pairs.set(id, key)
    originalIds.set(id, s.id)
    return { ...s, id }
  })
  const copy = { ...policy, signers }
  const drill = await createDrill(copy)
  const simulate = async (id: string) =>
    btoa(String.fromCharCode(...pairs.get(id)!.signMessage(drill.message)))
  return { policy: copy, ...drill, simulate, originalIds }
}

function SessionTimer({ expires }: { expires: number }) {
  const left = () => Math.max(0, Math.ceil((expires - Date.now()) / 1000))
  const [seconds, setSeconds] = useState(left)
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds(left()), 1000)
    return () => window.clearInterval(timer)
  }, [expires])
  return (
    <p className="session-timer">
      <strong role="timer" aria-label="Time remaining">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} left
      </strong>
      Closing clears all check-ins.
    </p>
  )
}

export default function Checkins({ state, goals }: { state: Workspace; goals: Targets }) {
  const [session, setSession] = useState<Awaited<ReturnType<typeof begin>>>()
  const [checked, setChecked] = useState<string[]>([])
  const [signer, setSigner] = useState('')
  const [signature, setSignature] = useState('')
  const [fault, setFault] = useState('')
  const [inspectInvitation, setInspectInvitation] = useState(false)
  const [shared, setShared] = useState('')
  const [copied, setCopied] = useState(false)
  const [refreshed, setRefreshed] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const practice = !state.readAt || state.view !== 'current'
  useEffect(() => {
    setChecked([])
    setSignature('')
    setCopied(false)
    setShared('')
    setSession(undefined)
    setFault('')
    setRefreshed('')
    let cancelled = false
    let timer: number
    begin(state[state.view], practice)
      .then((s) => {
        if (cancelled) return
        setSession(s)
        setSigner(active(s.policy)[0]?.id ?? '')
        timer = window.setTimeout(
          () => {
            setSession(undefined)
            setFault('This session expired. Reopen to start another.')
          },
          Math.max(0, s.expires - Date.now()),
        )
      })
      .catch((err) => {
        if (!cancelled) setFault(err.message)
      })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [state, practice])
  if (!session) return <p role="status">{fault || 'Creating a one-time message…'}</p>
  const { policy, message, expires, simulate } = session
  const signers = active(policy)
  const unverified = signers.filter((s) => !checked.includes(s.id)).map((s) => s.id)
  const result = assess(policy, unverified)
  const essential = signers.filter(
    (s) => checked.includes(s.id) && !assess(policy, [...unverified, s.id]).rotation.allowed,
  )
  async function add(id: string, wallet = false) {
    if (busy || checked.includes(id)) return
    setBusy(true)
    setFault('')
    try {
      const proof = simulate
        ? await simulate(id)
        : wallet
          ? await signCheckin(message, id)
          : signature.trim()
      await verifyCheckin(policy, message, id, proof)
      if (!practice) {
        try {
          await checkFresh(policy, AbortSignal.timeout(12000))
          setRefreshed(new Date().toLocaleTimeString())
        } catch {
          setSession(undefined)
          throw Error(
            'Could not confirm the same signing policy on Testnet. Check-ins cleared. Reload this account and start again.',
          )
        }
      }
      if (Date.now() >= expires) throw Error('Check-in expired.')
      setChecked((list) => (list.includes(id) ? list : [...list, id]))
      setSignature('')
      setSigner(signers.find((s) => s.id !== id && !checked.includes(s.id))?.id ?? '')
    } catch (e) {
      setFault((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <p>
        {practice
          ? 'Temporary keys don’t prove access. Load a Testnet account in Current for a live check.'
          : 'Verify the message before signing. No transaction. Never enter a secret key.'}
      </p>
      {!practice && (
        <p className="live-account">
          <b>Testnet · {shortKey(policy.signers.find((s) => s.master)!.id)}</b>
          <br />
          Match the public key. Names are local.
        </p>
      )}
      {!practice && (
        <p>
          Horizon rechecks policy after each valid signature.{' '}
          {refreshed && 'Last confirmed at ' + refreshed + '.'}
        </p>
      )}
      <SessionTimer expires={expires} />
      <details open={!practice}>
        <summary>One-time message</summary>
        <pre>{message}</pre>
        <button
          className="link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message)
              setCopied(true)
            } catch {
              setFault('Select the message and copy it manually.')
            }
          }}
        >
          <Copy />
          {copied ? 'Copied' : 'Copy message'}
        </button>
      </details>
      {signers.map((s) => (
        <div key={s.id} className="line checkin">
          <div>
            <b>{s.name}</b> · Weight {s.weight}
            <small title={s.id}>{shortKey(s.id)}</small>
          </div>
          {checked.includes(s.id) ? (
            <b className="ok">
              <Check /> Verified
            </b>
          ) : practice ? (
            <button disabled={busy} className="btn" onClick={() => add(s.id)}>
              Try {s.name}
            </button>
          ) : (
            <span>Waiting</span>
          )}
        </div>
      ))}
      {!practice && signer && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void add(signer)
          }}
        >
          <Choice
            label="Signer"
            icon={KeyRound}
            value={signer}
            disabled={busy}
            onChange={(id) => {
              setShared('')
              setSigner(id)
              setSignature('')
            }}
            options={signers
              .filter((s) => !checked.includes(s.id))
              .map((s) => ({ value: s.id, label: s.name, address: s.id }))}
          />
          <details className="invite">
            <summary>Invite this signer on another device</summary>
            <p>
              Share privately. Open simulator → Load account → Join a check-in. Verify the account
              together. Return the Base64 signature privately.
            </p>
            <button
              className="link inspect-invitation"
              type="button"
              aria-expanded={inspectInvitation}
              aria-controls="invite-payload"
              onClick={() => setInspectInvitation(!inspectInvitation)}
            >
              {inspectInvitation ? 'Hide invitation' : 'View invitation'}
            </button>
            <pre hidden={!inspectInvitation} id="invite-payload">
              {invitation(policy.signers.find((s) => s.master)!.id, signer, message)}
            </pre>
            <button
              className="btn copy-invite"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    invitation(policy.signers.find((s) => s.master)!.id, signer, message),
                  )
                  setShared(signer)
                } catch {
                  setInspectInvitation(true)
                  setFault('Copy the invitation manually.')
                }
              }}
            >
              {shared === signer ? 'Invitation copied' : 'Copy invitation'}
            </button>
          </details>
          <button type="button" className="btn" disabled={busy} onClick={() => add(signer, true)}>
            Sign message with Varial
          </button>
          <p>Formerly Freighter. Use Testnet and verify the full message.</p>
          <label>
            SEP-0053 signature
            <input
              disabled={busy}
              autoComplete="off"
              spellCheck={false}
              value={signature}
              placeholder="Base64 signature only"
              onChange={(e) => {
                const v = e.target.value.trim()
                if (/^S[A-Z2-7]{55}$/i.test(v)) {
                  setSignature('')
                  setFault('Never paste a secret key.')
                } else {
                  setSignature(v)
                  setFault('')
                }
              }}
            />
          </label>
          <button className="btn primary" disabled={!signature || busy}>
            {busy ? 'Verifying…' : 'Verify signature'}
          </button>
        </form>
      )}
      {fault && (
        <p role="alert" className="bad">
          {fault}
        </p>
      )}
      <section className="note" role="status" data-verified={checked.length}>
        <h3>
          {practice ? 'Practice' : 'Verified'} weight · {result.available}
        </h3>
        <div className="line">
          Payment <Status gate={result.payment} />
        </div>
        <div className="line">
          Replace signer <Status gate={result.rotation} />
        </div>
        {result.rotation.allowed ? (
          <p>
            {essential.length
              ? 'With just these check-ins, losing any one of these keys would block replacement — ' +
                essential.map((s) => s.name).join(', ') +
                '.'
              : 'The checked keys can still authorize a replacement after any one of them goes missing.'}
          </p>
        ) : (
          <p>Still need {result.rotation.shortfall} more weight to change signers.</p>
        )}
      </section>
      {checked.length > 0 && (
        <AttendancePlan
          state={state}
          present={checked.map((id) => session.originalIds.get(id)!)}
          goals={goals}
          practice={practice}
        />
      )}
      <p>Access check only. No transaction. Rehearsal unchanged.</p>
    </>
  )
}
