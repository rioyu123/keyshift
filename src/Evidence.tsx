import { useEffect, useState } from 'react'
import { Copy, Check, ArrowRight, ExternalLink, RefreshCw, FileCheck2 } from 'lucide-react'
import { TeamProof } from './TeamProof'
import { Replay } from './ChangeReview'
import records from '../proof/results.json'
import { shortKey, horizon } from './model'
import { compareReceipts, verifyArchive, receipts } from './archive'

function ReceiptLink({ hash, url }: { hash: string; url: string }) {
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(''), 2400)
    return () => window.clearTimeout(timer)
  }, [feedback])
  return (
    <div className="receipt-id">
      <a
        className="hash"
        href={url}
        title={hash}
        aria-label={'View transaction ' + hash.slice(0, 12) + '…' + hash.slice(-10) + ' on Testnet'}
        aria-description={hash}
        target="_blank"
        rel="noreferrer"
      >
        {hash.slice(0, 12)}…{hash.slice(-10)} <ExternalLink />
      </a>
      <button
        className="copy-hash"
        type="button"
        aria-label={'Copy transaction hash ' + hash}
        title="Copy full transaction hash"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(hash)
            setFeedback('Copied')
          } catch {
            setFeedback(hash)
          }
        }}
      >
        {feedback === 'Copied' ? <Check /> : <Copy />}
      </button>
      <span role="status">{feedback}</span>
    </div>
  )
}

export default function Evidence({ replay }: { replay: () => void }) {
  const [local, setLocal] = useState('')
  const [online, setOnline] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    try {
      const results = verifyArchive()
      setLocal(
        results.reduce((n, row) => n + row.signed.length, 0) +
          ' signatures verified across ' +
          results.length +
          ' archived transactions.',
      )
    } catch (e) {
      setLocal('Verification failed. ' + (e as Error).message)
    }
  }, [])
  async function compare() {
    setBusy(true)
    setOnline('')
    try {
      await compareReceipts(AbortSignal.timeout(16000))
      setOnline(
        'All ' +
          receipts.length +
          ' receipts match Stellar Testnet Horizon, including the signature lists and results.',
      )
    } catch (err) {
      setOnline('Could not confirm all receipts. ' + (err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="intro">
        <div>
          <h1>Testnet evidence</h1>
          <p>
            Original drill · {receipts.length} confirmed transactions and{' '}
            {records.steps.length - receipts.length} rejected request.
          </p>
        </div>
        <button className="btn" onClick={replay}>
          Reset to this demo <ArrowRight />
        </button>
      </div>
      <section className="note verification-strip">
        <div className="line">
          <h3 className={local.includes('failed') ? 'bad' : ''}>
            <FileCheck2 />
            {local || 'Checking saved envelopes…'}
          </h3>
          <button className="btn" disabled={busy || local.includes('failed')} onClick={compare}>
            <RefreshCw className={busy ? 'spinning' : ''} />
            {busy ? 'Checking…' : 'Compare with Horizon'}
          </button>
        </div>
        <p>Local signature check. Only the network confirms inclusion. Testnet can reset.</p>
        {online && (
          <p role="status" className={online.startsWith('All') ? 'ok' : 'bad'}>
            {online}
          </p>
        )}
      </section>
      <TeamProof />
      <div className="line evidence-line">
        <h2>December 17, 2026</h2>
        <a href={horizon + '/accounts/' + records.accountId} target="_blank" rel="noreferrer">
          {shortKey(records.accountId)} <ExternalLink />
        </a>
      </div>
      <ol className="history">
        {records.steps.map((s, i) => (
          <li key={s.id}>
            <div className="count">{i + 1}</div>
            <div>
              <h3>{s.title}</h3>
              <p>
                {s.ledger ? 'Signed by ' : 'Attempted by '}
                {s.signedBy.join(' + ')} ·{' '}
                {s.ledger
                  ? s.feeChargedStroops + ' stroops in fees'
                  : 'op_bad_auth · No fee or sequence consumed'}
              </p>
              {s.ledger && s.url ? (
                <ReceiptLink hash={s.hash} url={s.url} />
              ) : (
                <p>Rejected before inclusion. No ledger receipt.</p>
              )}
            </div>
            <b className={s.ledger ? 'ok' : 'bad'}>
              {s.ledger ? 'Ledger ' + s.ledger : 'Off-ledger'}
            </b>
          </li>
        ))}
      </ol>
      <section className="note">
        <h3>Rebuild the two changes</h3>
        <p>Compare reconstructed transactions with the signed Testnet archive.</p>
        <Replay stage="rebalance" />
        <Replay stage="replace" />
        <details className="compact-info">
          <summary>Why the order matters</summary>
          <p>
            Finance and Backup reached the payment threshold of 2. Adding a signer needed 3. Owner
            had to come back to authorize the change with Finance. Only then could the three other
            keys disable the master and add Replacement without Owner. The account ID stayed the
            same.
          </p>
        </details>
        <button className="link" onClick={replay}>
          Reset to the original policy <ArrowRight />
        </button>
      </section>
    </>
  )
}
