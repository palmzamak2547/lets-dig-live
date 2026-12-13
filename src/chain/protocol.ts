import type { DNA } from '../core/dna.ts'
import { FLOORS } from '../core/mine.ts'
import { unpackDNA } from './codec.ts'

export const NETWORK = 25925
export const EXPLORER = 'https://testnet.kubscan.com'
export const PAGE_SIZE = 8
export const MAX_FLOOR = FLOORS

export type Address = `0x${string}`
export type Action =
  | { kind: 'etch'; dna: string; reroll: number }
  | { kind: 'dive'; floor: number; assisted: false }
export type SignedAction = {
  action: Action
  contract: Address
  guest: Address
  signature: Address
}

export type Confirmation = {
  hash: string
  block: number
  blockHash: string
  url: string
  cached: boolean
  tokenId?: number
  floor?: number
}
export type ChainJob = {
  status: 'pending' | 'retry' | 'rejected' | 'confirmed'
  reason?: string
  receipt?: Confirmation
}
export type HallPick = {
  tokenId: number
  owner: string
  dna: DNA
  name: { en: string; th: string }
  block: number
  url: string
}
export type HallDive = { owner: string; floor: number; block: number; url: string }
export type HallPage = {
  picks: HallPick[]
  dives: HallDive[]
  page: number
  pages: number
  totalPicks: number
  totalDives: number
  cached: boolean
  block: number
  readAt: number
}
export type NetworkState = {
  status: 'checking' | 'online' | 'disabled' | 'offline'
  reason?: string
  contract?: Address
  hall?: HallPage
  canonical?: Record<string, string>
}
export type ChainState = NetworkState & {
  address?: Address
  pending: number
  lastEtch?: Confirmation
  lastDive?: Confirmation
}

export function address(value: unknown): value is Address {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0+$/.test(value)
}

export function isAction(value: unknown): value is Action {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3) return false
  const candidate = value as Action
  if (candidate.kind === 'dive') {
    return candidate.assisted === false && Number.isInteger(candidate.floor) &&
      candidate.floor > 0 && candidate.floor <= MAX_FLOOR
  }
  if (candidate.kind !== 'etch' || !Number.isSafeInteger(candidate.reroll) || candidate.reroll < 0 ||
    typeof candidate.dna !== 'string') return false
  try { unpackDNA(candidate.dna); return true } catch { return false }
}

/** EIP-191 signs one operation for one contract and guest. No arbitrary bytes from a page. */
export function intent(action: Action, contract: Address, guest: Address): string {
  if (!isAction(action) || !address(contract) || !address(guest)) throw new TypeError('Invalid chain intent')
  const request = action.kind === 'etch'
    ? ['etch', action.dna, action.reroll]
    : ['dive', action.floor, 'unassisted']
  return ["Let's Dig", 'v1', NETWORK, contract.toLowerCase(), guest.toLowerCase(), ...request].join('|')
}

export function tokenLink(contract: Address, id: number) {
  return EXPLORER + '/token/' + contract + '/instance/' + id
}
export function blockLink(block: number) { return EXPLORER + '/block/' + block }
export function txLink(hash: string) { return EXPLORER + '/tx/' + hash }
