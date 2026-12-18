import { validateChallenge, verifyCheckin } from './attendance'
import { isPublicAddress } from './addresses'
import { checkFresh, fetchAccount } from './model'
import { signCheckin } from './wallet'

export function invitation(account: string, signer: string, message: string) {
  return JSON.stringify({ format: 'keyshift-invite/1', account, signer, message })
}
export function parseInvite(raw: string) {
  if (!raw || raw.length > 1600) throw Error('Expected a short Keyshift invitation.')
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    throw Error('Paste the complete Keyshift invitation.')
  }
  // Canonicalize each string token separately so equivalent escapes work.
  // Whole-object parsing alone would silently collapse duplicate fields.
  const compact = raw.replace(/"(?:[^"\\]|\\.)*"|[\t\n\r ]+/g, (token) =>
    token.startsWith('"') ? JSON.stringify(JSON.parse(token)) : '',
  )
  if (
    !data ||
    data.format !== 'keyshift-invite/1' ||
    typeof data.signer !== 'string' ||
    !isPublicAddress(data.signer) ||
    typeof data.account !== 'string' ||
    !isPublicAddress(data.account) ||
    typeof data.message !== 'string' ||
    Object.keys(data).length !== 4 ||
    JSON.stringify(data) !== compact
  )
    throw Error('Expected an unmodified Testnet invitation.')
  return {
    account: data.account as string,
    signer: data.signer as string,
    message: data.message as string,
  }
}
export async function openInvite(raw: string) {
  const request = parseInvite(raw)
  const policy = await fetchAccount(request.account, AbortSignal.timeout(12000))
  const expires = await validateChallenge(policy, request.message, request.signer)
  return { ...request, expires, policy }
}

export async function respond(
  r: Awaited<ReturnType<typeof openInvite>>,
  api?: Parameters<typeof signCheckin>[2],
) {
  await checkFresh(r.policy, AbortSignal.timeout(12000))
  await validateChallenge(r.policy, r.message, r.signer)
  const response = await signCheckin(r.message, r.signer, api)
  await verifyCheckin(r.policy, r.message, r.signer, response)
  await checkFresh(r.policy, AbortSignal.timeout(12000))
  if (Date.now() >= r.expires) throw Error('Invitation expired. Request a new check-in.')
  return response
}
