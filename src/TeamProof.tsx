import { useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import release from '../proof/handoff-release.json'
import original from '../proof/handoff.json'
import { horizon, downloadJson } from './model'
import { confirmTeam, verifyTeam } from './handoff'

export function TeamProof() {
  const [latest, setLatest] = useState(false)
  return (
    <section className="note handover">
      <div className="line">
        <h3>Three keys, one signer swap</h3>
        <button className="link" onClick={() => setLatest(!latest)}>
          {latest ? 'View first run' : 'View second run'}
        </button>
      </div>
      <Recording key={String(latest)} sample={latest ? release : original} />
    </section>
  )
}

function Recording({ sample }: { sample: typeof original }) {
  const [proof, setProof] = useState<Awaited<ReturnType<typeof verifyTeam>>>()
  const [fault, setFault] = useState('')
  const [busy, setBusy] = useState(false)
  const [online, setOnline] = useState(false)
  async function run() {
    setFault('')
    setBusy(true)
    try {
      if (proof) {
        setOnline(false)
        await confirmTeam(sample)
        setOnline(true)
      } else setProof(await verifyTeam(sample))
    } catch (e) {
      setFault((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="line">
        <strong>{sample === release ? 'Second run' : 'First run'} · Testnet</strong>
        <button
          className="link"
          onClick={() =>
            downloadJson(sample === release ? 'handoff-release.json' : 'handoff.json', sample)
          }
        >
          <Download /> Save handover proof
        </button>
      </div>
      <p>Automated Testnet drill · Four sessions, temporary keys, no user wallet.</p>
      <div className="risk-actions">
        <a href={horizon + '/transactions/' + sample.setup.hash} target="_blank" rel="noreferrer">
          Setup · {sample.setup.ledger} <ExternalLink />
        </a>
        <a href={horizon + '/transactions/' + sample.swap.hash} target="_blank" rel="noreferrer">
          Swap · {sample.swap.ledger} <ExternalLink />
        </a>
      </div>
      {proof && (
        <div role="status">
          <div className="metrics">
            <div>
              <b>3</b>
              <span>Archived message signatures verified</span>
            </div>
            <div>
              <b>
                {proof.partial.weight} / {proof.partial.required}
              </b>
              <span>Without the final signature</span>
            </div>
            <div>
              <b>
                {proof.full.weight} / {proof.full.required}
              </b>
              <span>Weight on the returned swap</span>
            </div>
          </div>
          <p className="ok">Rebuilt swap matches the signed bytes.</p>
          <p>
            Past signatures don’t prove current access. Only Setup and Swap have ledger receipts.
          </p>
        </div>
      )}
      {fault && (
        <p role="alert" className="bad">
          {fault}
        </p>
      )}
      {online && (
        <p role="status" className="ok">
          Both handover receipts match Horizon.
        </p>
      )}
      <button className="btn" disabled={busy} onClick={run}>
        {busy ? 'Checking…' : proof ? 'Compare both receipts' : 'Verify handover offline'}
      </button>
    </>
  )
}
