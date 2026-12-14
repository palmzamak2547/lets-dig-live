import { isDNA, nameOf } from '../core/dna.ts'
import { alloyKey, unpackDNA } from './codec.ts'
import {
  address, blockLink, DAILY_CAP, isAction, landingId, MAX_FLOOR, PAGE_SIZE, tokenLink, txLink,
  validPosition,
  type Action, type Address, type ChainJob, type Checked, type Confirmation, type HallPage,
} from './protocol.ts'

export type Job = ChainJob & { action: Action; contract?: Address; signature?: Address }
export const pending = (job: Job) => job.status === 'pending' || job.status === 'retry'
const positive = (n: number) => Number.isSafeInteger(n) && n > 0
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const digest = (s: string) => typeof s === 'string' && /^0x[0-9a-fA-F]{64}$/.test(s)

export function confirmation(value?: Confirmation, cached = true): Confirmation | undefined {
  if (!value || !digest(value.hash) || !digest(value.blockHash) || !positive(value.block)) return
  const { hash, block, blockHash, tokenId, floor, id, granted, best, to, alloy } = value
  const base = { hash, block, blockHash, url: txLink(hash), cached }
  if (tokenId !== undefined) {
    if (!positive(tokenId) || floor !== undefined || id !== undefined || alloy !== undefined) return
    if (to !== undefined) return address(to) ? { ...base, tokenId, to } : undefined
    return { ...base, tokenId }
  }
  if (to !== undefined) return
  if (alloy !== undefined) {
    if (!/^0x[0-9a-f]{15}$/.test(alloy) || id !== undefined || floor !== undefined) return
    return { ...base, alloy }
  }
  if (floor === undefined || !positive(floor) || floor > MAX_FLOOR) return
  if (id !== undefined) {
    if (!landingId(id) || typeof best !== 'boolean' || granted === undefined ||
      !count(granted) || granted > DAILY_CAP || (granted > 0 && floor < 32)) return
    return { ...base, floor, id, granted, best }
  }
  if (best !== undefined || granted !== undefined) return
  return { ...base, floor }
}

export function forAction(action: Action, value?: Confirmation, cached = true) {
  const receipt = confirmation(value, cached)
  if (!receipt) return
  switch (action.kind) {
    case 'etch': return receipt.tokenId && !receipt.to ? receipt : undefined
    case 'dive': return receipt.floor === action.floor && !receipt.id ? receipt : undefined
    case 'discover': return receipt.alloy === alloyKey(unpackDNA(action.dna)) ? receipt : undefined
    case 'land':
      return receipt.id === action.id && receipt.floor === action.floor &&
        receipt.granted !== undefined && receipt.granted <= action.rare &&
        !(receipt.best && action.lost) ? receipt : undefined
    case 'move':
      return receipt.tokenId === action.tokenId && receipt.to?.toLowerCase() === action.to.toLowerCase() ? receipt : undefined
  }
}

export function revalidate(action: Action, old: Confirmation, proof: Checked | null, guest?: string) {
  if (!proof || !address(proof.guest) || proof.guest.toLowerCase() !== guest?.toLowerCase()) return
  const fresh = forAction(action, proof.receipt, false)
  if (!fresh || fresh.hash !== old.hash || fresh.block !== old.block || fresh.blockHash !== old.blockHash) return
  if (action.kind === 'etch' && proof.dna !== action.dna) return
  if (action.kind === 'land') {
    const l = proof.landing
    if (!l || l.id !== action.id || l.floor !== action.floor || l.x !== action.x || l.y !== action.y ||
      l.lost !== action.lost || l.rare !== action.rare || l.assisted !== false) return
  }
  return fresh
}

export function restoreJob(raw: Job, contract?: Address): Job | undefined {
  if (!raw || !isAction(raw.action) || (raw.contract && (!address(raw.contract) ||
    raw.contract.toLowerCase() !== contract?.toLowerCase()))) return
  const { action, status, reason } = raw
  if (status !== 'rejected' && status !== 'confirmed' && !pending(raw)) return
  const job: Job = { action, contract: raw.contract, status }
  if (action.kind === 'move') {
    // Transfer signatures can only be created from the explicit move() call, never on cache load.
    if (!raw.contract || !raw.signature || !/^0x[0-9a-f]{130}$/i.test(raw.signature)) return
    job.signature = raw.signature
  }
  if (typeof reason === 'string' && /^[a-z-]{1,40}$/.test(reason)) job.reason = reason
  if (status === 'confirmed') {
    const receipt = forAction(action, raw.receipt)
    if (!receipt || !raw.contract) return
    job.receipt = receipt
  }
  return job
}

/** Validate every row and replace untrusted links. A legacy snapshot predates supply and trail data. */
export function pageFor(contract: Address, value?: HallPage, cached = true): HallPage | undefined {
  if (!value || !positive(value.block) || !positive(value.readAt) || !positive(value.pages) ||
    !count(value.page) || value.page >= value.pages) return
  const legacy = cached && value.firsts === undefined && value.markers === undefined && value.supply === undefined
  const firsts = legacy ? [] : value.firsts
  const markers = legacy ? [] : value.markers
  const totalFirsts = legacy ? 0 : value.totalFirsts
  const totalMarkers = legacy ? 0 : value.totalMarkers
  const { totalPicks, totalDives, supply } = value
  const totals = [totalPicks, totalDives, totalFirsts, totalMarkers]
  if (!totals.every(count) || totalDives > 32 ||
    value.pages !== Math.max(1, Math.ceil(Math.max(...totals) / PAGE_SIZE))) return
  if (![value.picks, value.dives, firsts, markers].every((rows, i) =>
    Array.isArray(rows) && rows.length === Math.max(0, Math.min(PAGE_SIZE, totals[i] - value.page * PAGE_SIZE)))) return
  if (supply) {
    if (!count(supply.day) || supply.cap !== DAILY_CAP || !count(supply.remaining) || supply.remaining > supply.cap) return
  } else if (!cached || totalFirsts || totalMarkers) return
  for (const row of [...value.picks, ...value.dives, ...firsts, ...markers]) {
    if (!row || !address(row.owner) || !positive(row.block) || row.block > value.block) return
    row.url = blockLink(row.block)
  }
  for (const pick of value.picks) {
    if (!positive(pick.tokenId) || !isDNA(pick.dna)) return
    let allowed = false
    for (let i = 0; i < 32; i++) {
      const name = nameOf(pick.dna, i)
      if (name.en !== pick.name?.en) continue
      // Existing records retain their immutable Thai inscription. Only these
      // two exact aliases are valid, and only for the same ore and English name.
      allowed = name.th === pick.name.th ||
        name.en === 'Rainfall' && pick.name.th === 'สายฝนแห่งสายฝน' ||
        name.en === 'Lightweaver' && pick.name.th === 'ผู้ทอแสงแห่งแสง'
      break
    }
    if (!allowed) return
    pick.url = tokenLink(contract, pick.tokenId)
  }
  if (value.dives.some(row => !positive(row.floor) || row.floor > MAX_FLOOR)) return
  if (firsts.some(row => !isDNA(row.dna))) return
  if (markers.some(row => !validPosition(row) || !count(row.granted) ||
    row.granted > DAILY_CAP || (row.floor < 32 && row.granted > 0))) return
  return { ...value, cached, firsts, markers, totalFirsts, totalMarkers }
}
