import { assess, drill, fromHorizon, validate, type Policy } from './engine'
import records from '../proof/results.json'
import { resilience } from './devices'
import { changes } from './authority'

export const horizon = 'https://horizon-testnet.stellar.org'
export const keys: Record<string, string> = records.signerKeys
export const shortKey = (id: string) => (id.length > 16 ? id.slice(0, 6) + '…' + id.slice(-5) : id)

function snapshot(id: string): Policy {
  const step = records.steps.find((s) => s.id === id)
  if (!step) throw Error('Missing recorded stage.')
  const signers = Object.entries(step.weights)
    .filter(([name, w]) => name === 'Owner' || w > 0)
    .map(([name, weight]) => ({ name, id: keys[name], weight, master: name === 'Owner' }))
  const p = { ...records.thresholds, signers }
  validate(p)
  return p
}

export const original = snapshot('setup')
export const prepared = snapshot('rebalance')
export const replaced = snapshot('replace')
export type Workspace = {
  label: string
  source: 'Demo' | 'Testnet' | 'Custom'
  current: Policy
  proposed: Policy
  offline: string[]
  view: 'current' | 'proposed'
  groups: Record<string, string>
  readAt?: string
}
export const start: Workspace = {
  label: 'Team treasury',
  source: 'Demo',
  current: original,
  proposed: prepared,
  offline: [keys.Owner],
  view: 'current',
  groups: {},
}

export const active = (p: Policy) => p.signers.filter((s) => s.weight > 0)
export function samePolicy(a: Policy, b: Policy) {
  if (
    a.low !== b.low ||
    a.medium !== b.medium ||
    a.high !== b.high ||
    a.signers.length !== b.signers.length
  )
    return false
  return a.signers.every((s) =>
    b.signers.some((t) => s.id === t.id && s.weight === t.weight && s.master === t.master),
  )
}
export function savePolicy(state: Workspace, p: Policy, groups: Workspace['groups']): Workspace {
  validate(p)
  const currentEdit = state.view === 'current'
  const reset = currentEdit && !samePolicy(state.current, p)
  const current = currentEdit ? p : state.current
  // Labels are annotations. Propagate a rename unless the other view has
  // an explicitly different label for the same address.
  const keepProposal = state.proposed.signers.map((s) => {
    const name = p.signers.find((t) => t.id === s.id)?.name
    const old = state.current.signers.find((t) => t.id === s.id)?.name
    return name && old === s.name ? { ...s, name } : s
  })
  const proposed = !currentEdit || reset ? p : { ...state.proposed, signers: keepProposal }
  if (new Set(proposed.signers.map((s) => s.name.toLowerCase())).size !== proposed.signers.length)
    throw Error('That name is already used in Proposed. Choose another name.')
  const ids = new Set([...current.signers, ...proposed.signers].map((s) => s.id))
  return {
    ...state,
    current,
    proposed,
    readAt: reset ? undefined : state.readAt,
    source:
      state.readAt && !reset && samePolicy(current, proposed)
        ? 'Testnet'
        : samePolicy(state[state.view], p)
          ? state.source
          : 'Custom',
    offline: state.offline.filter((id) => ids.has(id)),
    groups: Object.fromEntries(Object.entries(groups).filter(([id, g]) => ids.has(id) && g.trim())),
  }
}
export function gaugeValues(policy: Policy, lost: string[]) {
  const signers = active(policy)
  return {
    total: signers.reduce((sum, s) => sum + s.weight, 0),
    online: signers.reduce((sum, s) => (lost.includes(s.id) ? sum : sum + s.weight), 0),
    usable: assess(policy, lost).available,
  }
}
export const presentIds = (p: Policy, lost: string[]) =>
  lost.filter((id) => p.signers.some((s) => s.weight > 0 && s.id === id))
export const names = (p: Policy, ids: string[]) =>
  ids.map((id) => p.signers.find((s) => s.id === id)?.name).join(' + ')
export function commonLoss(p: Policy, groups: Record<string, string>) {
  const map = new Map<string, string[]>()
  for (const s of active(p)) {
    const g = groups[s.id]?.trim().toLowerCase()
    if (g) map.set(g, [...(map.get(g) ?? []), s.id])
  }
  return [...map.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([label, ids]) => ({ label, ids, ...assess(p, ids) }))
}
export function summarize(p: Policy, lost: string[], groups: Record<string, string>) {
  const offline = presentIds(p, lost)
  return {
    policy: p,
    offline,
    ...assess(p, offline),
    singleLoss: drill(p),
    sharedLoss: commonLoss(p, groups),
    deviceLoss: resilience(p, groups),
  }
}
export function report(state: Workspace) {
  const current = summarize(state.current, state.offline, state.groups)
  const proposed = summarize(state.proposed, state.offline, state.groups)
  return {
    format: 'keyshift/2',
    network: 'Stellar Testnet',
    source: state.source,
    generatedAt: new Date().toISOString(),
    scope:
      'Hypothetical single-source Ed25519 authorization. No check of balances, possession, reserves or fees. New signers are assumed available only after adoption.',
    currentPolicyReadAt: state.readAt,
    canAuthorizePolicyChange: current.rotation.allowed,
    current,
    proposed,
    groups: state.groups,
    examplesOfChangedAuthority: changes(state.current, state.proposed),
    ...(state.source === 'Demo'
      ? {
          demonstrationAccount: records.accountId,
          demonstrationOnly: records.steps.map(({ id, status, ledger, hash, url }) => ({
            id,
            status,
            ledger,
            hash: ledger ? hash : null,
            url,
          })),
        }
      : {}),
  }
}
export function downloadJson(name: string, data: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}

export async function fetchAccount(address: string, signal?: AbortSignal): Promise<Policy> {
  return (await fetchSnapshot(address, signal)).policy
}
export async function fetchSnapshot(address: string, signal?: AbortSignal) {
  const { isPublicAddress } = await import('./addresses')
  if (!isPublicAddress(address))
    throw Error('Enter a valid public G-address. Never paste a secret key.')
  const r = await fetch(horizon + '/accounts/' + address, {
    signal,
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  })
  if (!r.ok)
    throw Error(
      r.status === 404
        ? 'Account not found on Testnet.'
        : 'Testnet Horizon is unavailable. Try again later.',
    )
  const account = await r.json()
  const policy = fromHorizon(account)
  if (policy.signers.some((s) => !isPublicAddress(s.id) || (s.master && s.id !== address)))
    throw Error('Account or signer mismatch.')
  return { policy, account }
}

export async function checkFresh(policy: Policy, signal?: AbortSignal) {
  const address = policy.signers.find((s) => s.master)!.id
  const snapshot = await fetchSnapshot(address, signal)
  if (!samePolicy(policy, snapshot.policy))
    throw Error('Signing policy changed on Testnet. Load the account again before proceeding.')
  return snapshot
}
