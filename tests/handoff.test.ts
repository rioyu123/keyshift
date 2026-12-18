import { afterEach, it, expect, vi } from 'vitest'
import { Keypair, Networks } from '@stellar/stellar-sdk/base'
import { createDrill, verifyCheckin } from '../src/attendance'
import { invitation, openInvite, parseInvite, respond } from '../src/invitation'
import { verifyTeam } from '../src/handoff'
import release from '../proof/handoff-release.json'
import sample from '../proof/handoff.json'
import { assess } from '../src/engine'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('replays archived Testnet evidence while refusing the old challenge as live', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2027-01-01T00:00:00Z'))
  const result = await verifyTeam()
  expect(result.partial.shortfall).toBe(1)
  expect(result.full.shortfall).toBe(0)
  const policy = {
    low: 1,
    medium: 2,
    high: 3,
    signers: sample.keys.slice(0, 4).map((id, i) => ({ name: id, id, weight: 1, master: i === 0 })),
  }
  await expect(
    verifyCheckin(policy, sample.message, sample.keys[0], sample.signatures[0]),
  ).rejects.toThrow('expired')
})
it('replays the independent second recording', async () => {
  const second = await verifyTeam(release)
  expect(second.partial.weight).toBe(2)
  expect(second.full.weight).toBe(3)
  await expect(verifyTeam({ ...release, setup: sample.setup })).rejects.toThrow()
})

it('accepts pretty printing without silently changing the message or accepting duplicate fields', () => {
  const raw = invitation(sample.keys[0], sample.keys[1], 'A  B\nC " D')
  expect(parseInvite(JSON.stringify(JSON.parse(raw), null, 2))).toEqual(parseInvite(raw))
  const { format, account, signer, message } = JSON.parse(raw)
  expect(parseInvite(JSON.stringify({ account, format, message, signer }, null, 2))).toEqual(
    parseInvite(raw),
  )
  expect(() =>
    parseInvite(JSON.stringify({ format, account, message, signer, extra: 'ignored' })),
  ).toThrow()
  expect(parseInvite(raw).message).toBe('A  B\nC " D')
  expect(() => parseInvite(raw.replace('{', '{"format":"keyshift-invite/1",'))).toThrow()
})

it('accepts equivalent escapes and still rejects repeated invitation fields', () => {
  const raw = invitation(sample.keys[0], sample.keys[1], sample.message)
  const escaped = raw.replaceAll('\\n', '\\u000a').replaceAll('/', '\\/')
  expect(escaped).not.toBe(raw)
  expect(parseInvite(escaped)).toEqual(parseInvite(raw))
  expect(() => parseInvite(escaped.replace('{', '{"\\u0066ormat":"keyshift-invite/1",'))).toThrow()
})

it('refuses mismatched check-in or swap material', async () => {
  const bad = structuredClone(sample)
  bad.signatures[1] = bad.signatures[0]
  await expect(verifyTeam(bad)).rejects.toThrow()
  const altered = structuredClone(sample)
  altered.draft.removeSigner = altered.keys[1]
  await expect(verifyTeam(altered)).rejects.toThrow()
  await expect(verifyTeam({ ...sample, swap: sample.setup })).rejects.toThrow()
})
it('checks invitations, recipient key, response and policy drift', async () => {
  const pair = Keypair.random()
  const id = pair.publicKey()
  const policy = {
    low: 0,
    medium: 0,
    high: 0,
    signers: [{ name: 'Master', id, weight: 1, master: true }],
  }
  expect(assess(policy, [id]).payment.allowed).toBe(false)
  const { message } = await createDrill(policy)
  const raw = invitation(id, id, message)
  expect(parseInvite(raw + ' \n')).toEqual(parseInvite(raw))
  let weight = 1
  const fetch = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      account_id: id,
      thresholds: { low_threshold: 0, med_threshold: 0, high_threshold: 0 },
      signers: [{ key: id, type: 'ed25519_public_key', weight }],
    }),
  }))
  vi.stubGlobal('fetch', fetch)
  await expect(openInvite(invitation(id, sample.keys[1], message))).rejects.toThrow(/active/)
  await expect(openInvite(invitation(id, id, message + '\n'))).rejects.toThrow()
  const r = await openInvite(raw)
  const api = {
    getNetwork: async () => ({ network: 'TESTNET', networkPassphrase: Networks.TESTNET }),
    requestAccess: async () => ({ address: id }),
    isConnected: async () => ({ isConnected: true }),
    signMessage: vi.fn(async (text: string) => ({
      signedMessage: btoa(String.fromCharCode(...pair.signMessage(text))),
      signerAddress: id,
    })),
  }
  const answer = await respond(r, api)
  await verifyCheckin(policy, message, id, answer)
  weight = 2
  await expect(respond(r, api)).rejects.toThrow(/policy changed/)
  expect(api.signMessage).toHaveBeenCalledTimes(1)
})
