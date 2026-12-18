import { Keypair, StrKey } from '@stellar/stellar-sdk/base'
import { validate } from './engine'
import type { Policy } from './engine'

const DURATION = 15 * 60 * 1000
const NETWORK = 'Stellar Testnet'

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

// This commitment intentionally excludes display names and signer order.
// Including the account ID separately binds the master role even when disabled.
async function policyBinding(policy: Policy) {
  validate(policy)
  const master = policy.signers.find((s) => s.master)
  if (!master) throw new Error('The account needs a master key.')
  const accountId = master.id
  const signers = policy.signers
    .map(({ id, weight }) => {
      if (
        id.length !== 56 ||
        !StrKey.isValidEd25519PublicKey(id) ||
        Keypair.fromPublicKey(id).publicKey() !== id
      ) {
        throw new Error('A live drill requires valid Stellar G-addresses for every key.')
      }
      return [id, weight] as const
    })
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  if (!globalThis.crypto?.subtle) throw new Error('Open Keyshift over HTTPS or localhost.')
  const bytes = new TextEncoder().encode(
    JSON.stringify({
      network: NETWORK,
      accountId,
      low: policy.low,
      medium: policy.medium,
      high: policy.high,
      signers,
    }),
  )
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return { accountId, digest: hex(new Uint8Array(hash)), signers }
}

function render(accountId: string, digest: string, nonce: string, issued: number): string {
  return [
    'Keyshift signer check-in v1',
    'I confirm access to this signer key now, for this drill only.',
    'This off-chain message authorizes no transaction, payment or account change.',
    'Network = ' + NETWORK,
    'Account = ' + accountId,
    'Policy SHA-256 = ' + digest,
    'Nonce = ' + nonce,
    'Issued = ' + new Date(issued).toISOString(),
    'Expires = ' + new Date(issued + DURATION).toISOString(),
  ].join('\n')
}

export async function createDrill(policy: Policy): Promise<{ message: string; expires: number }> {
  const { accountId, digest } = await policyBinding(policy)
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)))
  const issued = Date.now()
  return { message: render(accountId, digest, nonce, issued), expires: issued + DURATION }
}

function parseSignature(base64: string): Uint8Array {
  // A 64-byte signature ends with a single byte and two padding characters.
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]{85}[AQgw]==$/.test(base64)) {
    throw new Error('Use a 64-byte SEP-0053 signature in standard Base64.')
  }
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

async function boundMessage(policy: Policy, message: string, key: string): Promise<number> {
  if (typeof message !== 'string' || message.length > 640) {
    throw new Error('Invalid check-in message.')
  }
  const fields =
    /\nNonce = ([0-9a-f]{32})\nIssued = (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)\n/.exec(
      message,
    )
  if (!fields?.[1] || !fields[2]) throw new Error('Invalid check-in nonce or time.')
  const issued = Date.parse(fields[2])
  const { accountId, digest, signers } = await policyBinding(policy)
  if (!Number.isFinite(issued) || message !== render(accountId, digest, fields[1], issued)) {
    throw new Error('Check-in does not match this Testnet account, policy or time window.')
  }
  if (!signers.some(([id, weight]) => id === key && weight > 0)) {
    throw new Error('Select an active signer on this account.')
  }
  return issued + DURATION
}

export async function validateChallenge(policy: Policy, message: string, key: string) {
  const expires = await boundMessage(policy, message, key)
  const now = Date.now()
  if (now < expires - DURATION) throw Error('This check-in has not started yet.')
  if (now >= expires) throw Error('This check-in has expired. Start a new drill.')
  return expires
}

// For the bundled historical evidence only. Never update a live session.
export async function verifyPastMessage(
  policy: Policy,
  message: string,
  key: string,
  signature: string,
) {
  await boundMessage(policy, message, key)
  if (!Keypair.fromPublicKey(key).verifyMessage(message, parseSignature(signature)))
    throw Error('Invalid historical signature.')
}

/** The coordinator always supplies its own current message and counts each key once. */
export async function verifyCheckin(
  policy: Policy,
  message: string,
  key: string,
  signatureBase64: string,
) {
  await validateChallenge(policy, message, key)
  const signature = parseSignature(signatureBase64)
  // SEP-0053 v1: the SDK hashes the prefixed UTF-8 message exactly once.
  if (!Keypair.fromPublicKey(key).verifyMessage(message, signature)) {
    throw new Error('Signature does not match this signer and check-in message.')
  }
}
