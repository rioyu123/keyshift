import { useState } from 'react'
import { names } from './model'
import { checkReturned, checkLive, exampleEnvelope, type Draft, type Stage } from './envelopeReview'
import type { Policy } from './engine'

type Props = { draft: Draft; policy: Policy; stage?: Stage }
export function Returned({ draft, policy, stage }: Props) {
  const [raw, setRaw] = useState('')
  const [result, setResult] = useState<ReturnType<typeof checkReturned>>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function review(text: string) {
    setPending(true)
    setError('')
    setResult(undefined)
    try {
      const r = stage ? checkReturned(policy, draft, text) : await checkLive(policy, draft, text)
      setResult(r)
      setRaw('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="returned">
      <h3>{stage ? 'What if one signature never arrives?' : 'Check a returned envelope'}</h3>
      {stage ? (
        <>
          <p>Compare the same expired transaction with and without its last signature.</p>
          <div className="risk-actions">
            <button className="btn" onClick={() => review(exampleEnvelope(stage, true))}>
              Withhold last signature
            </button>
            <button className="btn" onClick={() => review(exampleEnvelope(stage, false))}>
              Check complete record
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Paste signed Base64 XDR for this draft. Only the public source address goes to Testnet.
            Never enter a secret key.
          </p>
          <label>
            Signed Testnet envelope
            <textarea
              rows={3}
              autoComplete="off"
              spellCheck={false}
              disabled={pending}
              value={raw}
              onChange={(e) => {
                const v = e.target.value.replace(/\s+/g, '')
                setResult(undefined)
                const reject = /^S[A-Z2-7]{55}$/i.test(v) || v.length > 8192
                setRaw(reject ? '' : v)
                setError(
                  reject ? 'Paste only a short signed envelope. Never enter a secret key.' : '',
                )
              }}
            />
          </label>
          <button className="btn" disabled={pending || !raw} onClick={() => review(raw)}>
            {pending ? 'Checking…' : 'Verify returned XDR'}
          </button>
        </>
      )}
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div role="status">
          <p>
            <strong className={result.shortfall || result.redundant.length ? 'bad' : 'ok'}>
              {result.shortfall
                ? 'Short by ' + result.shortfall
                : result.redundant.length
                  ? 'Check for surplus signatures'
                  : 'Required weight met'}{' '}
              · {result.weight}/{result.required}
            </strong>
          </p>
          <p>
            Matched the local transaction bytes. Testnet hash <code>{draft.hash}</code>. Verified{' '}
            {names(policy, result.ids)} against the pre-change policy.
          </p>
          {result.redundant.length > 0 && (
            <p>
              Removing any one of these signatures still leaves enough weight:{' '}
              {names(policy, result.redundant)}. Extra signatures can cause rejection.
            </p>
          )}
          <p>
            {stage
              ? 'Historical example only. No transaction was sent.'
              : 'Policy, sequence and time matched at review. Later ledgers may reject. Weight alone doesn’t guarantee acceptance.'}
          </p>
          <button className="link" onClick={() => setResult(undefined)}>
            Clear result
          </button>
        </div>
      )}
    </section>
  )
}
