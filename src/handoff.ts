import {
  Account,
  Networks,
  Operation,
  Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk/base'
import handoff from '../proof/handoff.json'
import { verifyPastMessage } from './attendance'
import { inspectSignatures } from './checkin'
import { compileChange } from './plan'
import { checkReturned } from './envelopeReview'
import { horizon } from './model'

export async function verifyTeam(data = handoff) {
  const { keys, signatures, message, draft, setup, swap } = data
  if (keys.length !== 5 || new Set(keys).size !== 5 || signatures.length !== 3)
    throw Error('Unexpected handover participants.')
  const before = {
    low: 1,
    medium: 2,
    high: 3,
    signers: keys
      .slice(0, 4)
      .map((id, i) => ({ id, weight: 1, master: i === 0, name: 'Key ' + (i + 1) })),
  }
  const after = {
    ...before,
    signers: before.signers.map((s, i) => (i === 3 ? { ...s, id: keys[4] } : s)),
  }
  const initial = new Transaction(setup.envelope, Networks.TESTNET)
  const configured = inspectSignatures(setup.envelope, setup.hash, keys[0], [keys[0]])
  if (configured.length !== 1 || !initial.timeBounds || !Number(initial.timeBounds.maxTime))
    throw Error('Unexpected setup signer or time bound.')
  const setupBuilder = new TransactionBuilder(
    new Account(keys[0], (BigInt(initial.sequence) - 1n).toString()),
    {
      fee: '100',
      networkPassphrase: Networks.TESTNET,
      timebounds: { minTime: 0, maxTime: initial.timeBounds.maxTime },
    },
  )
  for (let i = 1; i <= 3; i++) {
    setupBuilder.addOperation(
      Operation.setOptions({
        ...(i === 1 ? { masterWeight: 1, lowThreshold: 1, medThreshold: 2, highThreshold: 3 } : {}),
        signer: { ed25519PublicKey: keys[i], weight: 1 },
      }),
    )
  }
  if (
    Array.from(setupBuilder.build().hash(), (x) => x.toString(16).padStart(2, '0')).join('') !==
    setup.hash
  )
    throw Error('Initial signer policy mismatch.')
  await Promise.all(signatures.map((s, i) => verifyPastMessage(before, message, keys[i], s)))
  const rebuilt = compileChange(before, after, {
    sequence: initial.sequence,
    fee: '100',
    maxTime: draft.maxTime,
  })
  if (
    rebuilt.unsigned !== draft.unsigned ||
    rebuilt.hash !== draft.hash ||
    swap.hash !== draft.hash ||
    draft.source !== rebuilt.source ||
    draft.sequence !== rebuilt.sequence ||
    draft.fee !== rebuilt.fee ||
    draft.network !== Networks.TESTNET ||
    draft.historical !== false ||
    draft.removeSigner !== rebuilt.removeSigner ||
    draft.options.signer.ed25519PublicKey !== keys[4] ||
    draft.options.signer.weight !== 1 ||
    swap.ledger <= setup.ledger
  )
    throw Error('Rebuilt handover differs from the archived draft.')
  const full = checkReturned(before, rebuilt, swap.envelope)
  if (full.ids.length !== 3 || full.ids.some((id, i) => id !== keys[i]))
    throw Error('Incorrect signing team.')
  const tx = new Transaction(swap.envelope, Networks.TESTNET)
  tx.signatures.pop()
  const partial = checkReturned(before, rebuilt, tx.toXDR())
  const timestamp = Date.parse(message.split('\nIssued = ')[1]?.split('\n')[0])
  if (
    !Number.isFinite(timestamp) ||
    timestamp >= draft.maxTime * 1000 ||
    full.shortfall !== 0 ||
    partial.shortfall !== 1
  )
    throw Error('Unexpected challenge time or historical signing weight.')
  return { partial, full }
}

export async function confirmTeam(data = handoff) {
  await verifyTeam(data)
  const signal = AbortSignal.timeout(14000)
  await Promise.all(
    [data.setup, data.swap].map(async (record) => {
      const res = await fetch(horizon + '/transactions/' + record.hash, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal,
      })
      if (!res.ok) throw Error('Couldn’t load the Testnet receipt.')
      const row = await res.json()
      if (
        row.successful !== true ||
        row.ledger !== record.ledger ||
        row.hash !== record.hash ||
        row.envelope_xdr !== record.envelope
      )
        throw Error('The Testnet receipt doesn’t match this handover.')
    }),
  )
}
