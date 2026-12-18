import { afterEach, describe, expect, it, vi } from 'vitest'
import { Keypair, StrKey } from '@stellar/stellar-sdk/base'
import { createDrill, verifyCheckin } from '../src/attendance'
import type { Policy } from '../src/engine'

// Public vectors from SEP-0053 v1.0.0, including the binary example.
// https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md#test-cases
const publicKey = 'GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L'
function decode(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}

describe('SDK SEP-0053 compatibility', () => {
  it.each([
    [
      'Hello, World!',
      'fO5dbYhXUhBMhe6kId/cuVq/AfEnHRHEvsP8vXh03M1uLpi5e46yO2Q8rEBzu3feXQewcQE5GArp88u6ePK6BA==',
    ],
    [
      'こんにちは、世界！',
      'CDU265Xs8y3OWbB/56H9jPgUss5G9A0qFuTqH2zs2YDgTm+++dIfmAEceFqB7bhfN3am59lCtDXrCtwH2k1GBA==',
    ],
    [
      decode('2zZDP1sa1BVBfLP7TeeMk3sUbaxAkUhBhDiNdrksaFo='),
      'VA1+7hefNwv2NKScH6n+Sljj15kLAge+M2wE7fzFOf+L0MMbssA1mwfJZRyyrhBORQRle10X1Dxpx+UOI4EbDQ==',
    ],
  ] as const)('verifies public reference case %#', (message, signature) => {
    expect(Keypair.fromPublicKey(publicKey).verifyMessage(message, decode(signature))).toBe(true)
  })
})

// Test-only ephemeral WebCrypto signer, independent of the Stellar SDK's signing code.
async function fixture() {
  const pair = (await crypto.subtle.generateKey('Ed25519', false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const raw = await crypto.subtle.exportKey('raw', pair.publicKey)
  const id = StrKey.encodeEd25519PublicKey(new Uint8Array(raw))
  const policy: Policy = {
    low: 1,
    medium: 2,
    high: 3,
    signers: [
      { id: publicKey, name: 'Office', master: true, weight: 2 },
      { id, name: 'Travel', master: false, weight: 1 },
    ],
  }
  const sign = async (message: string, prefix = 'Stellar Signed Message:\n') => {
    const bytes = new TextEncoder().encode(prefix + message)
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    const sig = await crypto.subtle.sign('Ed25519', pair.privateKey, hash)
    return btoa(String.fromCharCode(...new Uint8Array(sig)))
  }
  const { message, expires } = await createDrill(policy)
  return { policy, id, sign, message, expires, signature: await sign(message) }
}

afterEach(() => vi.useRealTimers())

describe('live signer check-in', () => {
  it('binds the account, policy, Testnet and a fresh 128-bit nonce', async () => {
    const { policy, id, message, signature } = await fixture()
    expect(message).toContain('Stellar Testnet')
    expect(message).toContain('authorizes no transaction')
    expect(message).toContain('Account = ' + publicKey)
    expect(message).toMatch(/Policy SHA-256 = [0-9a-f]{64}\n/)
    expect(message).toMatch(/Nonce = [0-9a-f]{32}\n/)
    await expect(verifyCheckin(policy, message, id, signature)).resolves.toBeUndefined()
    const next = await createDrill(policy)
    expect(next.message.match(/Nonce = .*/)?.[0]).not.toBe(message.match(/Nonce = .*/)?.[0])
    await expect(verifyCheckin(policy, next.message, id, signature)).rejects.toThrow()
  })

  it('ignores signer order and labels while binding every weight and threshold', async () => {
    const { policy, id, message, signature } = await fixture()
    const renamed = policy.signers.map((s) => ({ ...s, name: 'Different' })).reverse()
    await expect(
      verifyCheckin({ ...policy, signers: renamed }, message, id, signature),
    ).resolves.toBeUndefined()
    for (const changed of [
      { ...policy, low: 0 },
      { ...policy, medium: 3 },
      { ...policy, high: 4 },
      { ...policy, signers: renamed.map((s) => ({ ...s, master: !s.master })) },
      { ...policy, signers: renamed.map((s) => ({ ...s, weight: s.master ? 1 : s.weight })) },
    ]) {
      await expect(verifyCheckin(changed, message, id, signature)).rejects.toThrow(/policy/)
    }
  })

  it('enforces the exact fifteen-minute interval including the exclusive end', async () => {
    const now = Date.UTC(2026, 11, 17, 8, 0, 0, 321)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    const { policy, id, message, signature, expires } = await fixture()
    expect(expires).toBe(now + 900000)
    const check = () => verifyCheckin(policy, message, id, signature)
    await expect(check()).resolves.toBeUndefined()
    vi.setSystemTime(now - 1)
    await expect(check()).rejects.toThrow(/started/)
    vi.setSystemTime(expires - 1)
    await expect(check()).resolves.toBeUndefined()
    vi.setSystemTime(expires)
    await expect(check()).rejects.toThrow(/expired/)
  })

  it('rejects malformed messages even when signed correctly', async () => {
    const { policy, id, message, sign, expires } = await fixture()
    for (const altered of [
      message.replace('Testnet', 'Mainnet'),
      message.replace('Account = ' + publicKey, 'Account = ' + id),
      message.replace('Nonce = ', 'Nonce = 0'),
      message.replace(/Issued = \d{4}-\d\d/, 'Issued = 2026-13'),
      message.replace(new Date(expires).toISOString(), new Date(expires + 1).toISOString()),
      message.replace('no transaction', 'a transaction'),
      message + '\n',
      message.replaceAll('\n', '\r\n'),
      'Hello, World!',
    ]) {
      await expect(verifyCheckin(policy, altered, id, await sign(altered))).rejects.toThrow()
    }
  })

  it('requires a live signer, valid policy addresses and a matching signature', async () => {
    const { policy, id, message, sign, signature } = await fixture()
    await expect(verifyCheckin(policy, message, publicKey, signature)).rejects.toThrow(/Signature/)
    await expect(
      verifyCheckin(policy, message, Keypair.random().publicKey(), signature),
    ).rejects.toThrow(/active/)
    const disabled = {
      ...policy,
      signers: policy.signers.map((s) => (s.id === id ? { ...s, weight: 0 } : s)),
    }
    const again = await createDrill(disabled)
    await expect(
      verifyCheckin(disabled, again.message, id, await sign(again.message)),
    ).rejects.toThrow(/active/)
    for (const badId of ['demo', publicKey.slice(0, -1) + 'A', publicKey.toLowerCase()]) {
      const signers = policy.signers.map((s) => (s.master ? { ...s, id: badId } : s))
      await expect(createDrill({ ...policy, signers })).rejects.toThrow(/G-addresses/)
    }
  })

  it('rejects unprefixed hashes, malformed Base64 and noncanonical padding', async () => {
    const { policy, id, message, sign, signature } = await fixture()
    await expect(verifyCheckin(policy, message, id, await sign(message, ''))).rejects.toThrow(
      /Signature/,
    )
    const alias = signature.slice(0, 85) + 'B=='
    for (const invalid of [signature + '\n', signature.slice(2), '', alias, 'A'.repeat(88)]) {
      await expect(verifyCheckin(policy, message, id, invalid)).rejects.toThrow(/Base64/)
    }
  })
})
