import { Timer } from 'lucide-react'
import { Returned } from './Returned'
import { useState, useEffect } from 'react'
import { Download, FileCheck2, ArrowRight } from 'lucide-react'
import {
  original,
  prepared,
  samePolicy,
  names,
  presentIds,
  downloadJson,
  type Workspace,
} from './model'
import { assess } from './engine'
import { previewLive, reconstruct, type compileChange } from './plan'

type Draft = ReturnType<typeof compileChange>
function Artifact({ draft, historical }: { draft: Draft; historical: boolean }) {
  const [copy, setCopy] = useState('')
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    if (historical) return
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, (draft.maxTime + 1) * 1000 - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [draft, historical])
  const elapsed = expired || Math.floor(Date.now() / 1000) > draft.maxTime
  return (
    <div className="artifact">
      <p>
        <b>{historical ? 'Historical replay · expired' : 'Testnet only · unsigned'}</b> · Sequence{' '}
        {draft.sequence} · {draft.fee} stroops
      </p>
      {draft.removeSigner && (
        <p>
          <b>Atomic signer swap</b> · First add{' '}
          <code>{draft.options.signer?.ed25519PublicKey}</code> at weight{' '}
          {draft.options.signer?.weight}. Then remove <code>{draft.removeSigner}</code>. Both
          operations must succeed together.
        </p>
      )}
      <div className="hashline">
        <span>SHA-256</span>
        <code>{draft.hash}</code>
      </div>
      <details>
        <summary>Inspect SetOptions and unsigned XDR</summary>
        <p>
          Source <code>{draft.source}</code>
        </p>
        <pre>{JSON.stringify(draft.options, null, 2)}</pre>
        {draft.removeSigner && (
          <pre>
            {JSON.stringify(
              { signer: { ed25519PublicKey: draft.removeSigner, weight: 0 } },
              null,
              2,
            )}
          </pre>
        )}
        <pre>{draft.unsigned}</pre>
        <p>
          The XDR has no signatures. Stellar envelopes do not store the network name. This digest
          uses the Testnet passphrase.
        </p>
      </details>
      {!historical && (
        <p>
          {elapsed
            ? 'Past the time limit on this device. Build again for fresh bounds.'
            : 'Expires at ' +
              new Date(draft.maxTime * 1000).toLocaleTimeString() +
              '. Recheck every field before signing.'}
        </p>
      )}
      <button
        className="btn"
        disabled={!historical && elapsed}
        onClick={() => {
          if (!historical && Math.floor(Date.now() / 1000) > draft.maxTime) {
            setExpired(true)
            return
          }
          downloadJson(
            historical ? 'keyshift-historical-replay.json' : 'keyshift-testnet-unsigned.json',
            {
              network: 'Test SDF Network ; September 2015',
              historical,
              ...draft,
            },
          )
        }}
      >
        <Download />
        {historical ? 'Save replay' : 'Save unsigned XDR as JSON'}
      </button>
      {!historical && (
        <>
          <button
            className="btn xdr-copy"
            disabled={elapsed}
            onClick={async () => {
              if (Math.floor(Date.now() / 1000) > draft.maxTime) {
                setExpired(true)
                return
              }
              try {
                await navigator.clipboard.writeText(draft.unsigned)
                setCopy('Copied the unsigned envelope. Use only with a Testnet XDR viewer.')
              } catch {
                setCopy('Open Inspect and copy the unsigned envelope manually.')
              }
            }}
          >
            Copy Base64 XDR
          </button>
          {copy && <p role="status">{copy}</p>}
        </>
      )}
    </div>
  )
}

export function Replay({ stage }: { stage: 'rebalance' | 'replace' }) {
  const [replay, setReplay] = useState<ReturnType<typeof reconstruct>>()
  const [error, setError] = useState('')
  return (
    <div className="replay">
      {!replay && (
        <button
          className="link"
          onClick={() => {
            try {
              setReplay(reconstruct(stage))
            } catch (e) {
              setError((e as Error).message)
            }
          }}
        >
          <FileCheck2 /> Rebuild {stage === 'rebalance' ? 'preparation' : 'replacement'} from policy
        </button>
      )}
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
      {replay && (
        <>
          <strong className="ok" role="status">
            Exact match · Ledger {replay.ledger}
          </strong>
          <p>
            Keyshift derived SetOptions from the two policies. The signing bytes and hash match the
            archived transaction. {replay.signedBy.join(' + ')} signed with weight {replay.weight}{' '}
            of {replay.required} required by the old policy.
          </p>
          <Artifact draft={replay.build} historical />
          <Returned
            draft={replay.build}
            policy={stage === 'rebalance' ? original : prepared}
            stage={stage}
          />
        </>
      )}
    </div>
  )
}

export default function ChangeReview({ data }: { data: Workspace }) {
  const [duration, setDuration] = useState<180 | 900>(900)
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof previewLive>>>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const canAuthorize = assess(data.current, presentIds(data.current, data.offline)).rotation.allowed
  const recorded =
    !data.readAt && samePolicy(original, data.current) && samePolicy(prepared, data.proposed)
  if (!recorded && !data.readAt)
    return (
      <p>
        This is a local simulation. Load a Testnet account and edit Proposed to build an unsigned
        change.
      </p>
    )
  return (
    <div className="review">
      <h3>Review the transaction</h3>
      {recorded ? (
        <>
          <p>Compare with the archived Testnet draft signed by Owner and Finance.</p>
          <Replay stage="rebalance" />
        </>
      ) : (
        <>
          <p>Add and remove keys together. The unsigned draft stays in this browser.</p>
          <fieldset disabled={pending} className="draft-duration">
            <legend>
              <Timer aria-hidden /> Draft lifetime
            </legend>
            <div>
              {([900, 180] as const).map((seconds) => (
                <label key={seconds}>
                  <input
                    type="radio"
                    name="lifetime"
                    value={seconds}
                    checked={duration === seconds}
                    onChange={() => {
                      setDuration(seconds)
                      setPlan(undefined)
                      setError('')
                    }}
                  />
                  <span>{seconds / 60} minutes</span>
                </label>
              ))}
            </div>
            <small>Starts at Stellar’s last confirmed ledger time.</small>
          </fieldset>
          <button
            className="btn primary"
            disabled={pending || !canAuthorize}
            onClick={async () => {
              setPending(true)
              setError('')
              setPlan(undefined)
              try {
                setPlan(await previewLive(data, duration))
              } catch (e) {
                setError((e as Error).message)
              } finally {
                setPending(false)
              }
            }}
          >
            {pending ? 'Checking Testnet…' : 'Build unsigned XDR'}
            <ArrowRight />
          </button>
          {!canAuthorize && (
            <p>
              Review missing keys under Current. Restore enough current signing weight first.
              Missing here: {names(data.current, presentIds(data.current, data.offline)) || 'none'}.
            </p>
          )}
          {error && (
            <p role="alert" className="bad">
              {error}
            </p>
          )}
          {plan && (
            <>
              <p role="status">
                <b>Testnet draft built.</b> One possible signing team is{' '}
                {names(data.current, plan.quorum)}. Availability is assumed.
              </p>
              <p>
                At ledger {plan.ledger} the base fee and extra reserve require{' '}
                {plan.reserve.neededStroops} stroops. The snapshot has {plan.reserve.freeStroops}{' '}
                free after reserves and selling liabilities. Fees and balances can change.
              </p>
              <Artifact draft={plan.build} historical={false} />
              <Returned draft={plan.build} policy={data.current} />
            </>
          )}
        </>
      )}
    </div>
  )
}
