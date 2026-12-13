import { generatePrivateKey, privateKeyToAddress, signMessage } from 'viem/accounts'
import { isAddress } from 'viem/utils'
import { intent, type Action, type Address, type SignedAction } from './protocol.ts'

export type GuestStore = Pick<Storage, 'getItem' | 'setItem'>
export const checksummed = (to: string) => isAddress(to, { strict: true })

/** The browser owns a separate, unfunded guest identity. Only its signed requests leave the device. */
export function guestFor(store: GuestStore) {
  const slot = 'letsdig.guest.v1'
  if (!store.getItem(slot)) store.setItem(slot, generatePrivateKey())
  const key = store.getItem(slot)
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error('Guest storage unavailable')
  const privateKey = key as Address
  const guest = privateKeyToAddress(privateKey)
  return {
    address: guest,
    async sign(action: Action, contract: Address): Promise<SignedAction> {
      if (action.kind === 'move' && !checksummed(action.to)) throw new TypeError('Bad destination checksum')
      const signature = await signMessage({ privateKey, message: intent(action, contract, guest) })
      return { action, contract, guest, signature }
    },
  }
}
