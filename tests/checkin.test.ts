import {
  Account,
  Asset,
  BASE_FEE,
  Keypair,
  MuxedAccount,
  Networks,
  Operation,
  SorobanDataBuilder,
  StrKey,
  TransactionBuilder,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk/base'
import { describe, expect, it } from 'vitest'
import { inspectSignatures } from '../src/checkin'

// Isolated fixtures. No network, persistent keys, or Horizon account required.
const owner = Keypair.random()
const signer = Keypair.random()
const other = Keypair.random()
const accountId = owner.publicKey()
const known = [accountId, signer.publicKey()]

function builder(networkPassphrase: string = Networks.TESTNET) {
  return new TransactionBuilder(new Account(accountId, '10'), {
    fee: BASE_FEE,
    networkPassphrase,
  }).setTimeout(0)
}

function payment(source?: string) {
  return Operation.payment({
    ...(source ? { source } : {}),
    destination: other.publicKey(),
    amount: '1',
    asset: Asset.native(),
  })
}

function hash(tx: Transaction): string {
  return Array.from(tx.hash(), (b) => b.toString(16).padStart(2, '0')).join('')
}

function fixture(): Transaction {
  const tx = builder().addOperation(payment()).build()
  tx.sign(signer)
  return tx
}

function replaceSignatures(tx: Transaction, signatures: xdr.DecoratedSignature[]) {
  const envelope = tx.toEnvelope()
  if (envelope.type !== 'envelopeTypeTx') throw new Error('Expected V1 fixture')
  return xdr.TransactionEnvelope.envelopeTypeTx(
    new xdr.TransactionV1Envelope({ tx: envelope.v1.tx, signatures }),
  ).toXdr('base64')
}

describe('historical Testnet signatures', () => {
  it('returns only actual signers in envelope order, even without the master key', () => {
    const tx = fixture()
    expect(inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toEqual([signer.publicKey()])
    tx.sign(owner)
    expect(inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toEqual([
      signer.publicKey(),
      accountId,
    ])
  })

  it('accepts the same explicit operation source and ordinary Ed25519 signer changes', () => {
    const tx = builder()
      .addOperation(payment(accountId))
      .addOperation(
        Operation.setOptions({
          signer: { ed25519PublicKey: signer.publicKey(), weight: 1 },
        }),
      )
      .build()
    tx.sign(owner)
    expect(inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toEqual([accountId])
  })

  it('does not attribute a signature to a different key with the same four-byte hint', () => {
    const tx = fixture()
    const bytes = other.rawPublicKey().slice()
    bytes.set(signer.signatureHint(), 28)
    const lookalike = StrKey.encodeEd25519PublicKey(bytes)
    expect(inspectSignatures(tx.toXdr(), hash(tx), accountId, [lookalike, ...known])).toEqual([
      signer.publicKey(),
    ])
    expect(() =>
      inspectSignatures(tx.toXdr(), hash(tx), accountId, [accountId, lookalike]),
    ).toThrow()
  })

  it('binds signatures to the Testnet hash even when the envelope body is identical', () => {
    const tx = builder(Networks.PUBLIC).addOperation(payment()).build()
    tx.sign(signer)
    expect(() => inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toThrow(/hash/)
    expect(() => inspectSignatures(tx.toXdr(), hash(fixture()), accountId, known)).toThrow(
      /signature/,
    )
  })

  it('rejects mismatched account, hash, or malformed XDR', () => {
    const tx = fixture()
    expect(() => inspectSignatures(tx.toXdr(), hash(tx), other.publicKey(), known)).toThrow(
      /source/,
    )
    for (const expected of ['', 'zz'.repeat(32), '00'.repeat(32), hash(tx).slice(2)]) {
      expect(() => inspectSignatures(tx.toXdr(), expected, accountId, known)).toThrow(/hash/)
    }
    for (const bad of ['not XDR', tx.toXdr() + 'AAAA', tx.toXdr().slice(0, -6)]) {
      expect(() => inspectSignatures(bad, hash(tx), accountId, known)).toThrow(/XDR/)
    }
  })

  it('rejects duplicate, empty, invalid or overlong signer lists', () => {
    const tx = fixture()
    for (const keys of [
      [],
      [...known, accountId],
      [...known, 'not a key'],
      Array(22).fill(accountId),
      new Array<string>(1),
    ]) {
      expect(() => inspectSignatures(tx.toXdr(), hash(tx), accountId, keys)).toThrow()
    }
  })

  it('does not return partial matches for unsigned, unknown, repeated, or altered signatures', () => {
    const tx = fixture()
    const first = tx.signatures[0]!
    const tampered = first.signature.toBytes().slice()
    tampered[0] = tampered[0]! ^ 1
    const invalidSets = [
      [],
      [first, other.signDecorated(tx.hash())],
      [first, first],
      [new xdr.DecoratedSignature({ hint: first.hint, signature: tampered })],
      [new xdr.DecoratedSignature({ hint: owner.signatureHint(), signature: first.signature })],
      [new xdr.DecoratedSignature({ hint: first.hint, signature: new Uint8Array(0) })],
    ]
    for (const signatures of invalidSets) {
      const bytes = replaceSignatures(tx, signatures)
      expect(() => inspectSignatures(bytes, hash(tx), accountId, known)).toThrow(/signature/)
    }
  })

  it('rejects mixed operation sources and muxed accounts', () => {
    const muxed = new MuxedAccount(new Account(accountId, '10'), '42')
    for (const address of [other.publicKey(), muxed.accountId()]) {
      const tx = builder().addOperation(payment()).addOperation(payment(address)).build()
      tx.sign(signer)
      expect(() => inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toThrow(/source/)
    }
    const tx = new TransactionBuilder(muxed, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(payment())
      .setTimeout(0)
      .build()
    tx.sign(signer)
    expect(() => inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toThrow(/source/)
  })

  it('rejects extra signer preconditions and special signer types', () => {
    const extra = builder().addOperation(payment()).setExtraSigners([signer.publicKey()]).build()
    extra.sign(signer)
    expect(() => inspectSignatures(extra.toXdr(), hash(extra), accountId, known)).toThrow(
      /extra signer/,
    )
    const special = builder()
      .addOperation(
        Operation.setOptions({
          signer: { sha256Hash: new Uint8Array(32), weight: 1 },
        }),
      )
      .build()
    special.sign(signer)
    expect(() => inspectSignatures(special.toXdr(), hash(special), accountId, known)).toThrow(
      /Ed25519/,
    )
  })

  it('requires classic operations and rejects Soroban data', () => {
    const operation = builder().addOperation(Operation.restoreFootprint()).build()
    const soroban = builder()
      .addOperation(Operation.restoreFootprint())
      .setSorobanData(new SorobanDataBuilder().build())
      .build()
    for (const tx of [operation, soroban]) {
      tx.sign(signer)
      expect(() => inspectSignatures(tx.toXdr(), hash(tx), accountId, known)).toThrow(/classic/)
    }
  })

  it('does not treat a fee bump or V0 envelope as a V1 transaction', () => {
    const tx = fixture()
    const bump = TransactionBuilder.buildFeeBumpTransaction(other, BASE_FEE, tx, Networks.TESTNET)
    expect(() => inspectSignatures(bump.toXdr(), hash(tx), accountId, known)).toThrow(/V1/)
    const v0 = new xdr.TransactionV0({
      sourceAccountEd25519: owner.rawPublicKey(),
      seqNum: 11n,
      fee: 100,
      timeBounds: null,
      memo: xdr.Memo.memoNone(),
      operations: [payment()],
      ext: xdr.TransactionV0Ext.v0(),
    })
    const old = xdr.TransactionEnvelope.envelopeTypeTxV0(
      new xdr.TransactionV0Envelope({ tx: v0, signatures: [] }),
    )
    expect(() => inspectSignatures(old.toXdr('base64'), hash(tx), accountId, known)).toThrow(/V1/)
  })
})
