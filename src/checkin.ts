import { Keypair, Networks, StrKey, Transaction, xdr } from '@stellar/stellar-sdk/base'

function ordinaryKey(id: string): Keypair {
  if (typeof id !== 'string' || !StrKey.isValidEd25519PublicKey(id)) {
    throw new Error('Only Stellar G-addresses are supported.')
  }
  const key = Keypair.fromPublicKey(id)
  if (key.publicKey() !== id) throw new Error('Use the canonical Stellar address.')
  return key
}

/**
 * Verify all signatures on a classic Testnet transaction, or reject the whole
 * envelope. The transaction hash excludes its signatures. The caller must get
 * confirmation and the original envelope from Horizon, not a user-supplied
 * signature list. This is evidence of past signing, not current key access.
 */
export function inspectSignatures(
  envelopeXdr: string,
  expectedHash: string,
  accountId: string,
  knownPublicKeys: string[],
): string[] {
  ordinaryKey(accountId)
  if (
    !Array.isArray(knownPublicKeys) ||
    knownPublicKeys.length < 1 ||
    knownPublicKeys.length > 21
  ) {
    throw new Error('Supply between 1 and 21 known account keys.')
  }
  const keys = Array.from(knownPublicKeys, ordinaryKey)
  if (new Set(knownPublicKeys).size !== keys.length) throw new Error('Duplicate known key.')
  if (typeof expectedHash !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedHash)) {
    throw new Error('Expected a 64-digit hexadecimal transaction hash.')
  }

  let envelope: xdr.TransactionEnvelope
  try {
    envelope = xdr.TransactionEnvelope.fromXdr(envelopeXdr, 'base64')
    if (envelope.toXdr('base64') !== envelopeXdr) throw new Error()
  } catch {
    throw new Error('Invalid or noncanonical Stellar envelope XDR.')
  }
  if (envelope.type !== 'envelopeTypeTx') {
    throw new Error('Only ordinary V1 transactions are supported.')
  }
  const { tx, signatures } = envelope.v1
  if (tx.ext.type !== 'v0' || !tx.operations.length) {
    throw new Error('Expected a nonempty classic transaction.')
  }
  if (tx.cond.type === 'precondV2' && tx.cond.v2.extraSigners.length) {
    throw new Error('Transactions with extra signer preconditions are unsupported.')
  }
  for (const { sourceAccount, body } of tx.operations) {
    if (sourceAccount && !sourceAccount.equals(tx.sourceAccount)) {
      throw new Error('All operations must use the same source account.')
    }
    if (
      body.type === 'invokeHostFunction' ||
      body.type === 'extendFootprintTtl' ||
      body.type === 'restoreFootprint'
    ) {
      throw new Error('Soroban operations are outside this classic account check.')
    }
    if (
      body.type === 'setOptions' &&
      body.setOptionsOp.signer &&
      body.setOptionsOp.signer.key.type !== 'signerKeyTypeEd25519'
    ) {
      throw new Error('Only ordinary Ed25519 signer changes are supported.')
    }
  }

  const transaction = new Transaction(envelope, Networks.TESTNET)
  if (transaction.source !== accountId)
    throw new Error('Transaction source does not match the account.')
  const digest = transaction.hash()
  const hashHex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
  if (hashHex !== expectedHash.toLowerCase()) {
    throw new Error('Transaction hash does not match this Testnet transaction.')
  }
  if (!signatures.length) throw new Error('No signatures found.')

  const verified = new Set<string>()
  for (const { hint, signature } of signatures) {
    const hintBytes = hint.toBytes()
    // A hint is just four bytes. Try every colliding key, never count a hint alone.
    const matches = keys.filter(
      (key) =>
        key.signatureHint().every((byte, index) => byte === hintBytes[index]) &&
        key.verify(digest, signature),
    )
    const key = matches[0]
    if (!key || matches.length !== 1) {
      throw new Error('Unknown, invalid or ambiguous signature. No check-ins recorded.')
    }
    const id = key.publicKey()
    if (verified.has(id)) throw new Error('Duplicate signature. No check-ins recorded.')
    verified.add(id)
  }
  return [...verified]
}
