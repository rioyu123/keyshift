import { StrKey } from '@stellar/stellar-sdk/base'
export const isPublicAddress = (value: string) => StrKey.isValidEd25519PublicKey(value)
