import type { DNA } from '../core/dna.ts'
import { FLOORS } from '../core/mine.ts'
import { unpackDNA } from './codec.ts'

export const NETWORK = 25925
export const EXPLORER = 'https://testnet.kubscan.com'
export const PAGE_SIZE = 8
export const MAX_FLOOR = FLOORS
export const DAILY_CAP = 144
export const MAX_CHECKS = 8

export type Address = `0x${string}`
export type Landing = {
  id: string
  x: number
  y: number
  floor: number
  lost: boolean
  rare: number
  assisted: false
}
export type Action =
  | { kind: 'etch'; dna: string; reroll: number }
  | { kind: 'dive'; floor: number; assisted: false }
  | { kind: 'discover'; dna: string; assisted: false }
  | ({ kind: 'land' } & Landing)
  | { kind: 'move'; tokenId: number; dna: string; to: Address }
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
  id?: string
  granted?: number
  best?: boolean
  to?: string
  alloy?: string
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
export type HallFirst = { owner: string; dna: DNA; block: number; url: string }
export type HallMarker = HallDive & { x: number; y: number; lost: boolean; granted: number }
export type Supply = { day: number; cap: number; remaining: number }
export type HallPage = {
  picks: HallPick[]
  dives: HallDive[]
  page: number
  pages: number
  totalPicks: number
  totalDives: number
  totalFirsts: number
  totalMarkers: number
  firsts: HallFirst[]
  markers: HallMarker[]
  supply?: Supply
  cached: boolean
  block: number
  readAt: number
}
/** Read-only evidence for a restored job. Never return a guest signature or raw transaction. */
export type Checked = { guest: Address; receipt: Confirmation; dna?: string; landing?: Landing }
export type NetworkState = {
  status: 'checking' | 'online' | 'disabled' | 'offline'
  reason?: string
  contract?: Address
  hall?: HallPage
  canonical?: Record<string, string>
  checked?: Record<string, Checked | null>
}
export type ChainState = NetworkState & {
  main?: import('./main-song.ts').MainView
  observedBlock?: number
  song?: import('./song.ts').BlockSong
  address?: Address
  pending: number
  lastEtch?: Confirmation
  lastDive?: Confirmation
}

export function address(value: unknown): value is Address {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0+$/.test(value)
}

export function landingId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{32}$/.test(value) && !/^0+$/.test(value)
}

export function validPosition({ x, y, floor, lost }: Pick<Landing, 'x' | 'y' | 'floor' | 'lost'>) {
  return Number.isInteger(x) && x >= -5 && x <= 5 && Number.isInteger(y) && y >= 0 && y <= 215 &&
    Number.isInteger(floor) && floor >= Math.floor(y / 6) + 1 && floor <= MAX_FLOOR && typeof lost === 'boolean'
}

export function isAction(value: unknown): value is Action {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Action
  if (candidate.kind === 'land') {
    return Object.keys(value).length === 8 && candidate.assisted === false && landingId(candidate.id) &&
      validPosition(candidate) && Number.isInteger(candidate.rare) && candidate.rare >= 0 &&
      candidate.rare <= 65535 && (candidate.rare === 0 || candidate.floor >= 32)
  }
  if (candidate.kind === 'move') {
    if (Object.keys(value).length !== 4 || !Number.isSafeInteger(candidate.tokenId) || candidate.tokenId <= 0 ||
      !address(candidate.to) || typeof candidate.dna !== 'string') return false
    try { unpackDNA(candidate.dna); return true } catch { return false }
  }
  if (Object.keys(value).length !== 3) return false
  if (candidate.kind === 'dive') {
    return candidate.assisted === false && Number.isInteger(candidate.floor) &&
      candidate.floor > 0 && candidate.floor <= MAX_FLOOR
  }
  if (candidate.kind !== 'etch' && candidate.kind !== 'discover') return false
  if (typeof candidate.dna !== 'string') return false
  if (candidate.kind === 'discover' ? candidate.assisted !== false :
    !Number.isSafeInteger(candidate.reroll) || candidate.reroll < 0) return false
  try { unpackDNA(candidate.dna); return true } catch { return false }
}

/** EIP-191 signs one operation for one contract and guest. No arbitrary bytes from a page. */
export function intent(action: Action, contract: Address, guest: Address): string {
  if (!isAction(action) || !address(contract) || !address(guest)) throw new TypeError('Invalid chain intent')
  let request: (string | number)[]
  switch (action.kind) {
    case 'etch': request = ['etch', action.dna, action.reroll]; break
    case 'dive': request = ['dive', action.floor, 'unassisted']; break
    case 'discover': request = ['discover', action.dna, 'unassisted']; break
    case 'land':
      request = ['land', action.id, action.x, action.y, action.floor, Number(action.lost), action.rare, 'unassisted']
      break
    case 'move':
      if (action.to.toLowerCase() === guest.toLowerCase() || action.to.toLowerCase() === contract.toLowerCase()) {
        throw new TypeError('Invalid destination')
      }
      request = ['move', action.tokenId, BigInt(action.dna).toString(), action.to.toLowerCase()]
      break
  }
  return ["Let's Dig", 'v1', NETWORK, contract.toLowerCase(), guest.toLowerCase(), ...request].join('|')
}

export function tokenLink(contract: Address, id: number) {
  return EXPLORER + '/token/' + contract + '/instance/' + id
}
export function blockLink(block: number) { return EXPLORER + '/block/' + block }
export function txLink(hash: string) { return EXPLORER + '/tx/' + hash }
