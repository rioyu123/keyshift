/** Authorization for classic Stellar accounts, one transaction/operation source,
 * ordinary Ed25519 keys and no extra signers. Balances and fees are separate. */
export type Signer = {
  id: string
  name: string
  weight: number
  master: boolean
}

export type Policy = {
  low: number
  medium: number
  high: number
  signers: Signer[]
}

export type Gate = {
  required: number
  allowed: boolean
  shortfall: number
  quorum: string[]
}

export type Assessment = {
  /** Maximum weight usable by one envelope, even on a 21-key account. */
  available: number
  payment: Gate
  rotation: Gate
}

const MAX_ADDITIONAL_SIGNERS = 20
const MAX_SIGNATURES = 20

function byte(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 255) {
    throw new Error(`${field} must be an integer from 0 to 255.`)
  }
  return value
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validate(policy: Policy): void {
  if (!record(policy)) throw new Error('Expected an account policy.')
  byte(policy.low, 'Low threshold')
  byte(policy.medium, 'Medium threshold')
  byte(policy.high, 'High threshold')

  const signers = policy.signers
  if (
    !Array.isArray(signers) ||
    signers.length < 1 ||
    signers.length > MAX_ADDITIONAL_SIGNERS + 1
  ) {
    throw new Error('Include the master key and up to 20 additional signers.')
  }
  const ids = new Set<string>()
  let masters = 0
  for (const signer of signers) {
    if (!record(signer) || typeof signer.master !== 'boolean' || typeof signer.name !== 'string') {
      throw new Error('Each signer needs a name and a master key flag.')
    }
    if (typeof signer.id !== 'string' || !signer.id || signer.id !== signer.id.trim()) {
      throw new Error('Each signer needs a nonempty ID without surrounding spaces.')
    }
    if (ids.has(signer.id)) throw new Error('Duplicate signer ID.')
    ids.add(signer.id)
    byte(signer.weight, 'Signer weight')
    if (signer.master) masters++
  }
  if (masters !== 1) throw new Error('Include exactly one master key, even when disabled.')
  // A badly configured account can be real. Show its failures in the drill.
}

function gate(ordered: Signer[], available: number, required: number): Gate {
  const shortfall = Math.max(0, required - available)
  const quorum: string[] = []
  if (shortfall === 0) {
    // For any k, no k keys outweigh the first k in this order. Stop as soon as
    // authorization is met. A surplus signature can cause txBAD_AUTH_EXTRA.
    let weight = 0
    for (const signer of ordered) {
      quorum.push(signer.id)
      weight += signer.weight
      if (weight >= required) break
    }
  }
  return { required, allowed: shortfall === 0, shortfall, quorum }
}

function assessValid(policy: Policy, absent: Set<string>): Assessment {
  const ordered = policy.signers
    .filter((s) => s.weight > 0 && !absent.has(s.id))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, MAX_SIGNATURES)
  const available = ordered.reduce((sum, s) => sum + s.weight, 0)
  // The source must clear low even if an operation's threshold is smaller.
  // Stellar still requires a matching signature at a configured threshold of 0.
  const source = Math.max(1, policy.low)
  return {
    available,
    payment: gate(ordered, available, Math.max(source, policy.medium)),
    rotation: gate(ordered, available, Math.max(source, policy.high)),
  }
}

export function assess(policy: Policy, lost: string[]): Assessment {
  validate(policy)
  if (!Array.isArray(lost)) throw new Error('Expected a list of missing signer IDs.')
  const known = new Set(policy.signers.map((s) => s.id))
  const absent = new Set<string>()
  for (const id of lost) {
    if (!known.has(id)) throw new Error('Unknown missing signer ID.')
    if (absent.has(id)) throw new Error('Duplicate missing signer ID.')
    absent.add(id)
  }
  return assessValid(policy, absent)
}

export function drill(policy: Policy): Array<Assessment & { lostId: string }> {
  validate(policy)
  return policy.signers
    .filter((s) => s.weight > 0)
    .map((s) => ({ lostId: s.id, ...assessValid(policy, new Set([s.id])) }))
}

// Horizon returns raw G-addresses. The calling boundary validates the StrKey
// checksum and the requested account against its trusted network endpoint.
function accountKey(value: unknown): string {
  if (typeof value !== 'string' || !/^G[A-D][A-Z2-7]{54}$/.test(value)) {
    throw new Error('Expected a classic Stellar G-address.')
  }
  return value
}

export function fromHorizon(data: unknown): Policy {
  if (!record(data) || !record(data.thresholds) || !Array.isArray(data.signers)) {
    throw new Error('Expected a Horizon account with thresholds and signers.')
  }
  if (data.signers.length > MAX_ADDITIONAL_SIGNERS + 1) {
    throw new Error('Horizon returned more than 21 keys.')
  }
  const account = accountKey(data.account_id)
  const thresholds = data.thresholds
  let number = 0
  const signers = data.signers.map((item: unknown): Signer => {
    if (!record(item) || item.type !== 'ed25519_public_key') {
      throw new Error('This drill supports only Ed25519 public key signers.')
    }
    const id = accountKey(item.key)
    // Horizon can append a disabled master at the end of the list.
    const master = id === account
    const weight = byte(item.weight, 'Horizon signer weight')
    if (!master && weight === 0) {
      throw new Error('A Horizon non-master signer must have positive weight.')
    }
    return { id, name: master ? 'Master' : `Signer ${++number}`, weight, master }
  })
  const policy = {
    low: byte(thresholds.low_threshold, 'Low threshold'),
    medium: byte(thresholds.med_threshold, 'Medium threshold'),
    high: byte(thresholds.high_threshold, 'High threshold'),
    signers,
  }
  validate(policy)
  return policy
}
