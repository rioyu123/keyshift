import {
  Account,
  Networks,
  Operation,
  StrKey,
  Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk/base'
import { assess, type Policy } from './engine'
import {
  checkFresh,
  horizon,
  original,
  prepared,
  replaced,
  samePolicy,
  presentIds,
  type Workspace,
} from './model'
import { inspectSignatures } from './checkin'
import records from '../proof/results.json'
import envelopes from '../proof/envelopes.json'

const master = (p: Policy) => p.signers.find((s) => s.master)!
const weight = (p: Policy, id: string) => p.signers.find((s) => s.id === id)?.weight ?? 0
export type Inputs = { sequence: string; fee: string; maxTime: number }
function describeChange(before: Policy, after: Policy) {
  const old = assess(before, [])
  const next = assess(after, [])
  if (!old.rotation.allowed) throw Error('The existing policy cannot authorize signer changes.')
  if (!next.rotation.allowed || !next.payment.allowed)
    throw Error('The resulting policy would block payments or future signer changes.')
  if (master(before).id !== master(after).id) throw Error('The account ID must stay the same.')
  if (samePolicy(before, after)) throw Error('No key, weight or threshold has changed.')
  for (const s of [...before.signers, ...after.signers]) {
    if (!StrKey.isValidEd25519PublicKey(s.id))
      throw Error('Replace simulated keys with public Testnet addresses before building a draft.')
    if (!s.master && !s.weight) throw Error('Remove disabled non-master signers from the policy.')
  }
  const ids = new Set(
    [...before.signers, ...after.signers].filter((s) => !s.master).map((s) => s.id),
  )
  const changed = [...ids].filter((id) => weight(before, id) !== weight(after, id))
  // For an ordinary replacement the new signer must fit before the old
  // signer is removed. Keep every other weight and threshold unchanged.
  const added = changed.find((id) => !weight(before, id))
  const removed = changed.find((id) => !weight(after, id))
  const swap =
    changed.length === 2 &&
    added &&
    removed &&
    before.low === after.low &&
    before.medium === after.medium &&
    before.high === after.high &&
    master(before).weight === master(after).weight
  if (changed.length > 1 && !swap)
    throw Error(
      'Review one non-master change or a single replacement with all other weights and thresholds unchanged.',
    )
  if (swap && before.signers.length >= 21)
    throw Error('No free signer slot for an add-first replacement.')
  const id = swap ? added : changed[0]
  const remove = swap ? removed : undefined
  const options = {
    ...(master(before).weight !== master(after).weight
      ? { masterWeight: master(after).weight }
      : {}),
    ...(before.low !== after.low ? { lowThreshold: after.low } : {}),
    ...(before.medium !== after.medium ? { medThreshold: after.medium } : {}),
    ...(before.high !== after.high ? { highThreshold: after.high } : {}),
    ...(id ? { signer: { ed25519PublicKey: id, weight: weight(after, id) } } : {}),
  }
  return { options, remove }
}

export function compileChange(before: Policy, after: Policy, meta: Inputs) {
  const { options, remove } = describeChange(before, after)
  const source = master(before).id
  const builder = new TransactionBuilder(new Account(source, meta.sequence), {
    fee: meta.fee,
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: meta.maxTime },
  }).addOperation(Operation.setOptions(options))
  if (remove)
    builder.addOperation(Operation.setOptions({ signer: { ed25519PublicKey: remove, weight: 0 } }))
  const tx = builder.build()
  const hash = Array.from(tx.hash(), (x) => x.toString(16).padStart(2, '0')).join('')
  return {
    source,
    options,
    ...(remove ? { removeSigner: remove } : {}),
    sequence: tx.sequence,
    fee: tx.fee,
    maxTime: meta.maxTime,
    hash,
    unsigned: tx.toXDR(),
  }
}

// Only envelope metadata is reused. The operation is derived from two policy
// snapshots. Compare the actual transaction body, which also commits to source,
// sequence, fee and bounds. Signature bytes are verified separately.
export function reconstruct(stage: 'rebalance' | 'replace') {
  const before = stage === 'rebalance' ? original : prepared
  const after = stage === 'rebalance' ? prepared : replaced
  const row = records.steps.find((s) => s.id === stage)!
  const recorded = new Transaction(envelopes[stage], Networks.TESTNET)
  const previous = records.steps.find(
    (s) => s.id === (stage === 'rebalance' ? 'payment' : 'rebalance'),
  )!
  const build = compileChange(before, after, {
    sequence: previous.sequence,
    fee: recorded.fee,
    maxTime: Number(recorded.timeBounds!.maxTime),
  })
  const recomputed = new Transaction(build.unsigned, Networks.TESTNET)
  const body = recorded.signatureBase()
  const bytes = recomputed.signatureBase()
  if (
    build.hash !== row.hash ||
    body.length !== bytes.length ||
    !bytes.every((b, i) => b === body[i])
  )
    throw Error('Rebuilt transaction does not match the record.')
  const signed = inspectSignatures(
    envelopes[stage],
    row.hash,
    build.source,
    before.signers.map((s) => s.id),
  )
  const auth = assess(
    before,
    before.signers.filter((s) => !signed.includes(s.id)).map((s) => s.id),
  )
  if (!auth.rotation.allowed) throw Error('Historical signers fall short under the old policy.')
  return {
    build,
    weight: auth.available,
    required: auth.rotation.required,
    ledger: row.ledger,
    signedBy: before.signers.filter((s) => signed.includes(s.id)).map((s) => s.name),
  }
}

function stroops(v: unknown) {
  if (typeof v !== 'string' || !/^\d+\.\d{7}$/.test(v))
    throw Error('Missing native balance or selling liabilities.')
  return BigInt(v.replace('.', ''))
}
function count(n: unknown) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0)
    throw Error('Horizon returned incomplete reserve data.')
  return BigInt(n)
}
type Balance = { asset_type: string; balance: string; selling_liabilities: string }
type Entry = {
  balances: Balance[]
  subentry_count: number
  num_sponsored: number
  num_sponsoring: number
}
export function reserveCheck(account: Entry, base: number, fee: number, add: boolean) {
  const native = account.balances.find((b) => b.asset_type === 'native')
  if (!native || base <= 0 || fee <= 0) throw Error('Missing reserve or fee information.')
  const units =
    2n +
    count(account.subentry_count) +
    count(account.num_sponsoring) -
    count(account.num_sponsored)
  if (units < 0n) throw Error('Invalid reserve units.')
  if (add && account.subentry_count >= 1000) throw Error('No subentry slots remain.')
  const available =
    stroops(native.balance) - stroops(native.selling_liabilities) - units * count(base)
  const needed = count(fee) + (add ? count(base) : 0n)
  if (available < needed)
    throw Error(
      'Insufficient free XLM for this unsponsored change at the base fee. Short by ' +
        String(needed - available) +
        ' stroops.',
    )
  return {
    freeStroops: String(available),
    neededStroops: String(needed),
    newReserveStroops: add ? String(base) : '0',
  }
}

export async function readLedger(signal: AbortSignal) {
  const response = await fetch(horizon + '/ledgers?order=desc&limit=1', {
    signal,
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw Error('Couldn’t check the Testnet base reserve.')
  const ledger = (await response.json())._embedded.records[0]
  const closed = Date.parse(ledger.closed_at)
  if (!Number.isFinite(closed) || Math.abs(closed - Date.now()) > 90000)
    throw Error(
      'Ledger time differs from the local clock. Check Testnet for delays and verify your device time.',
    )
  return { ledger, closed }
}

export async function previewLive(state: Workspace, duration: 180 | 900 = 900) {
  if (!state.readAt) throw Error('Load a Testnet account before preparing a live draft.')
  const before = state.current,
    after = state.proposed
  const auth = assess(before, presentIds(before, state.offline))
  if (!auth.rotation.allowed)
    throw Error('The available current keys cannot authorize this change.')
  const future = assess(after, presentIds(after, state.offline))
  if (!future.rotation.allowed || !future.payment.allowed)
    throw Error('The available proposed keys would lack payment or signer authority.')
  describeChange(before, after)
  const signal = AbortSignal.timeout(15000)
  const [{ account }, { ledger, closed }] = await Promise.all([
    checkFresh(before, signal),
    readLedger(signal),
  ])
  const fee = ledger.base_fee_in_stroops
  const build = compileChange(before, after, {
    sequence: account.sequence,
    fee: String(fee),
    maxTime: Math.floor(closed / 1000) + duration,
  })
  const add = after.signers.some((s) => !s.master && !weight(before, s.id))
  const reserve = reserveCheck(account, ledger.base_reserve_in_stroops, Number(build.fee), add)
  return { build, reserve, ledger: ledger.sequence, quorum: auth.rotation.quorum }
}
