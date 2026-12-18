import { Networks } from '@stellar/stellar-sdk/base'

type Wallet = Pick<
  typeof import('@stellar/freighter-api'),
  'getNetwork' | 'requestAccess' | 'signMessage' | 'isConnected'
>
// Only a message generated in the live drill can reach this adapter. The
// caller verifies the returned signature against that exact local message.
export async function signCheckin(message: string, address: string, api?: Wallet) {
  const wallet = api ?? (await import('@stellar/freighter-api'))
  const found = await wallet.isConnected()
  if (!found.isConnected || found.error)
    throw Error('Varial is unavailable. Use an external SEP-0053 signature instead.')
  async function requireTestnet() {
    const net = await wallet.getNetwork()
    if (net.error || net.networkPassphrase !== Networks.TESTNET)
      throw Error('Select Stellar Testnet in Varial first.')
  }
  await requireTestnet()
  const access = await wallet.requestAccess()
  if (access.error || access.address !== address)
    throw Error('Select the same public signer in Varial and Keyshift.')
  await requireTestnet()
  const result = await wallet.signMessage(message, { address, networkPassphrase: Networks.TESTNET })
  if (result.error || !result.signedMessage || result.signerAddress !== address)
    throw Error('A matching message signature was not returned.')
  return typeof result.signedMessage === 'string'
    ? result.signedMessage
    : btoa(String.fromCharCode(...result.signedMessage))
}
