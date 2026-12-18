import { useState, useEffect } from 'react'
import { openInvite, respond } from './invitation'
export default function JoinDrill() {
  const [raw, setRaw] = useState('')
  const [request, setRequest] = useState<Awaited<ReturnType<typeof openInvite>>>()
  const [answer, setAnswer] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!request) return
    const timer = setTimeout(
      () => {
        setRequest(undefined)
        setAnswer('')
        setRaw('')
        setCopied(false)
        setError('Invitation expired. Request a new check-in.')
      },
      Math.max(0, request.expires - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [request])
  async function run() {
    setPending(true)
    setError('')
    try {
      if (request) setAnswer(await respond(request))
      else setRequest(await openInvite(raw))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="invitation">
      {!request ? (
        <>
          <p>
            Paste the coordinator’s invitation. Only the public address goes to Testnet Horizon.
            Never paste a secret key.
          </p>
          <label>
            Check-in invitation
            <textarea
              rows={4}
              spellCheck={false}
              autoComplete="off"
              disabled={pending}
              value={raw}
              onChange={(e) => {
                const value = e.target.value.trim()
                const bad = /^s/i.test(value) || value.length > 1600
                setRaw(bad ? '' : value)
                setError(bad ? 'Paste a Keyshift invitation only.' : '')
              }}
            />
          </label>
          <button className="btn primary" onClick={run} disabled={!raw || pending}>
            Check invitation
          </button>
        </>
      ) : (
        <>
          <h3>Testnet policy matched</h3>
          <p>
            Confirm the account, signer and request over a trusted channel. A match doesn’t identify
            the sender.
          </p>
          <p>
            Your signer <code>{request.signer}</code>
          </p>
          <p>
            Thresholds · Source {request.policy.low} · Payment {request.policy.medium} · Signer
            change {request.policy.high}
          </p>
          <pre>{request.message}</pre>
          {!answer ? (
            <>
              <p>
                Sign this exact message with Varial or another SEP-0053 tool. Return the Base64
                signature privately.
              </p>
              <button disabled={pending} className="btn primary" onClick={run}>
                Sign check-in with Varial
              </button>
            </>
          ) : (
            <>
              <p>
                Verified. Return this signature only to your coordinator before the invitation
                expires.
              </p>
              <pre>{answer}</pre>
              <button
                className="btn"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(answer)
                    setCopied(true)
                  } catch {
                    setError('Copy the Base64 signature manually.')
                  }
                }}
              >
                {copied ? 'Copied' : 'Copy reply'}
              </button>
            </>
          )}
        </>
      )}
      {pending && <p role="status">Checking…</p>}
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
    </div>
  )
}
