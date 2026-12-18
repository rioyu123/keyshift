import envelopes from '../proof/envelopes.json'
import outcomes from '../proof/outcomes.json'
import records from '../proof/results.json'
import { horizon, keys } from './model'
import { inspectSignatures } from './checkin'

export const receipts = records.steps.filter((step) => step.status === 'success')
export function verifyArchive() {
  return receipts.map((step) => {
    const envelope = envelopes[step.id as keyof typeof envelopes]
    const signed = inspectSignatures(envelope, step.hash, records.accountId, Object.values(keys))
    const expected = step.signedBy.map((role) => keys[role])
    if (signed.length !== expected.length || signed.some((id) => !expected.includes(id))) {
      throw Error('Signature list differs for ' + step.id + '.')
    }
    return { id: step.id, signed }
  })
}
export async function compareReceipts(signal: AbortSignal) {
  verifyArchive()
  await Promise.all(
    receipts.map(async (step) => {
      const response = await fetch(horizon + '/transactions/' + step.hash, {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal,
      })
      if (!response.ok)
        throw Error(
          'Horizon returned ' +
            response.status +
            ' for ' +
            step.id +
            '. Testnet history may have expired.',
        )
      const row = await response.json()
      if (
        row.hash !== step.hash ||
        row.successful !== true ||
        row.source_account !== records.accountId ||
        row.envelope_xdr !== envelopes[step.id as keyof typeof envelopes] ||
        row.result_xdr !== outcomes[step.id as keyof typeof outcomes] ||
        row.ledger !== step.ledger ||
        row.created_at !== step.closedAt ||
        row.fee_charged !== String(step.feeChargedStroops) ||
        row.source_account_sequence !== String(step.sequence) ||
        row.operation_count !== step.operationCount
      ) {
        throw Error('Unexpected Horizon record for ' + step.id + '. Check the linked transaction.')
      }
    }),
  )
}
