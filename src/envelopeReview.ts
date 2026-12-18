import { Networks, Transaction } from '@stellar/stellar-sdk/base'
import { inspectSignatures } from './checkin'
import { assess, type Policy } from './engine'
import { checkFresh, active } from './model'
import { readLedger, type compileChange } from './plan'
import archive from '../proof/envelopes.json'

export type Draft = ReturnType<typeof compileChange>
export type Stage = 'rebalance' | 'replace'

export function exampleEnvelope(stage: Stage, partial: boolean) {
  const tx = new Transaction(archive[stage], Networks.TESTNET)
  if (partial) tx.signatures.pop()
  return tx.toXDR()
}

// The expected body is always built by this app from the two policies.
// Never take a hash, threshold, signer list or endpoint from the pasted text.
export function checkReturned(policy: Policy, draft: Draft, encoded: string) {
  if (!encoded || encoded.length > 8192)
    throw Error('Expected a signed Testnet envelope of at most 8192 characters.')
  const ids = inspectSignatures(
    encoded,
    draft.hash,
    draft.source,
    active(policy).map((s) => s.id),
  )
  const original = new Transaction(draft.unsigned, Networks.TESTNET).signatureBase()
  const returned = new Transaction(encoded, Networks.TESTNET).signatureBase()
  if (original.length !== returned.length || original.some((b, i) => b !== returned[i]))
    throw Error('Signed bytes differ from the local draft.')
  const missing = active(policy)
    .filter((s) => !ids.includes(s.id))
    .map((s) => s.id)
  const result = assess(policy, missing)
  const redundant = ids.filter((id) => assess(policy, [...missing, id]).rotation.allowed)
  return {
    ids,
    weight: result.available,
    required: result.rotation.required,
    shortfall: result.rotation.shortfall,
    redundant,
  }
}

export async function checkLive(policy: Policy, draft: Draft, encoded: string) {
  const local = checkReturned(policy, draft, encoded)
  const signal = AbortSignal.timeout(12000)
  const [{ account }, { closed }] = await Promise.all([
    checkFresh(policy, signal),
    readLedger(signal),
  ])
  // The protocol's upper bound is inclusive. For a pending handoff, require
  // positive time remaining instead of relying on another close in that second.
  if (Math.floor(closed / 1000) >= draft.maxTime)
    throw Error('The latest ledger has reached the draft deadline. Rebuild before signing.')
  if (!/^\d+$/.test(account.sequence) || BigInt(account.sequence) + 1n !== BigInt(draft.sequence))
    throw Error('The account sequence has changed. Rebuild before collecting signatures.')
  return { ...local, reviewedClose: new Date(closed).toISOString() }
}
