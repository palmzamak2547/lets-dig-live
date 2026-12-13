import { isDNA, nameOf, type DNA } from '../core/dna.ts'
import { packDNA } from './codec.ts'
import type { guestFor, GuestStore } from './guest.ts'
import {
  address, blockLink, isAction, tokenLink, txLink,
  type Action, type Address, type ChainJob, type ChainState, type Confirmation, type HallPage, type NetworkState,
} from './protocol.ts'

export { packDNA, sigil, unpackDNA } from './codec.ts'
export { EXPLORER, NETWORK, PAGE_SIZE } from './protocol.ts'
export type { ChainState, ChainJob, Confirmation, HallPage, HallPick, HallDive } from './protocol.ts'

type Job = ChainJob & { action: Action; contract?: Address }
type Cache = Pick<ChainState, 'address' | 'contract' | 'hall' | 'lastEtch' | 'lastDive'> & { jobs: Job[] }
const CACHE = 'letsdig.hall.v1'
const pending = (job: Job) => job.status === 'pending' || job.status === 'retry'
const positive = (n: number) => Number.isSafeInteger(n) && n > 0

function confirmation(value?: Confirmation, cached = true): Confirmation | undefined {
  if (!value || !/^0x[0-9a-fA-F]{64}$/.test(value.hash) ||
    !/^0x[0-9a-fA-F]{64}$/.test(value.blockHash) || !positive(value.block)) return
  const { hash, block, blockHash, tokenId, floor } = value
  if (tokenId && !positive(tokenId) || floor && !positive(floor)) return
  return { hash, block, blockHash, tokenId, floor, url: txLink(hash), cached }
}

/** Reconstruct URLs and permit only the 32 generated names, including from the offline cache. */
function pageFor(contract: Address, value?: HallPage, cached = true): HallPage | undefined {
  if (!value || !Array.isArray(value.picks) || !Array.isArray(value.dives) ||
    !positive(value.block) || !positive(value.pages) || !Number.isSafeInteger(value.page) ||
    value.page < 0 || value.page >= value.pages) return
  for (const pick of value.picks) {
    if (!positive(pick.tokenId) || !address(pick.owner) || !isDNA(pick.dna) || !positive(pick.block)) return
    let allowed = false
    for (let i = 0; i < 32; i++) {
      const name = nameOf(pick.dna, i)
      if (name.en === pick.name?.en && name.th === pick.name?.th) { allowed = true; break }
    }
    if (!allowed) return
    pick.url = tokenLink(contract, pick.tokenId)
  }
  for (const row of value.dives) {
    if (!address(row.owner) || !positive(row.floor) || !positive(row.block)) return
    row.url = blockLink(row.block)
  }
  return { ...value, cached }
}

/** One gate for storage, guest identity, retries and all chain interaction. No RPC or secrets in the game. */
export class ChainClient {
  readonly state: ChainState = { status: 'checking', pending: 0 }
  private jobs: Job[] = []
  private store?: GuestStore
  private guest?: ReturnType<typeof guestFor>
  private onChange: () => void
  private request: typeof fetch
  private timer?: ReturnType<typeof setInterval>
  private running?: Promise<void>
  private repeat = false
  private expedited = false
  private page = 0
  private stopped = false
  private abort = new AbortController()

  constructor(onChange = () => {}, store?: GuestStore, request: typeof fetch = fetch) {
    this.onChange = onChange
    // Calling window.fetch as an instance method otherwise fails Chrome's receiver check.
    this.request = request.bind(globalThis)
    try {
      this.store = store ?? localStorage
      const cached = JSON.parse(this.store.getItem(CACHE) ?? 'null') as Cache | null
      if (!cached) return
      if (address(cached.address)) this.state.address = cached.address
      if (address(cached.contract)) {
        this.state.contract = cached.contract
        this.state.hall = pageFor(cached.contract, cached.hall)
        this.state.lastEtch = confirmation(cached.lastEtch)
        this.state.lastDive = confirmation(cached.lastDive)
      }
      if (Array.isArray(cached.jobs)) {
        this.jobs = cached.jobs.filter(job => job && isAction(job.action) &&
          (!job.contract || address(job.contract)) && (pending(job) || job.status === 'rejected' ||
            (job.status === 'confirmed' && confirmation(job.receipt)))).map(job => ({
          ...job, receipt: confirmation(job.receipt),
        }))
        this.state.pending = this.jobs.filter(pending).length
      }
    } catch { /* A damaged cache must never prevent the mine from opening. */ }
  }

  start() {
    if (this.timer) return
    this.stopped = false
    this.abort = new AbortController()
    this.timer = setInterval(() => void this.refresh(this.page), 18_000)
    globalThis.addEventListener?.('online', this.retry)
    void this.refresh()
  }

  stop() {
    this.stopped = true
    clearInterval(this.timer)
    this.timer = undefined
    this.abort.abort()
    globalThis.removeEventListener?.('online', this.retry)
  }

  getEtch(dna: DNA): ChainJob | undefined {
    const packed = packDNA(dna)
    return this.jobs.find(job => job.action.kind === 'etch' && job.action.dna === packed)
  }

  etch(dna: DNA, reroll = 0): boolean {
    if (!isDNA(dna) || this.getEtch(dna)) return false
    return this.enqueue({ kind: 'etch', dna: packDNA(dna), reroll })
  }

  record(floor: number, assisted: boolean): boolean {
    if (assisted !== false || this.jobs.some(job =>
      job.action.kind === 'dive' && job.action.floor >= floor && job.status !== 'rejected')) return false
    return this.enqueue({ kind: 'dive', floor, assisted })
  }

  private enqueue(action: Action): boolean {
    if (!isAction(action)) return false
    this.jobs.push({ action, contract: this.state.contract, status: 'pending' })
    // A recent live read already resolved the destination. Don't make an extra Hall round trip first.
    this.expedited = this.state.status === 'online' && !!this.state.hall &&
      Date.now() - this.state.hall.readAt < 25_000
    this.save()
    this.retry()
    return true
  }

  retry = () => { void this.refresh(this.page) }

  async refresh(page = 0): Promise<void> {
    if (this.stopped) return
    this.page = Number.isSafeInteger(page) && page >= 0 ? page : 0
    if (this.running) { this.repeat = true; return this.running }
    this.running = (async () => {
      do {
        this.repeat = false
        await this.sync()
      } while (this.repeat && !this.stopped)
    })()
    try { await this.running } finally { this.running = undefined }
  }

  private async fetchJSON<T>(path: string, body?: object) {
    const signal = AbortSignal.any([this.abort.signal, AbortSignal.timeout(body ? 16_000 : 8_000)])
    const response = await this.request('/api/chain/' + path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal,
      cache: 'no-store',
    })
    if (!response.ok) throw new Error('Chain unavailable')
    return await response.json() as T
  }

  private async readHall() {
    const check = [this.state.lastEtch?.block, this.state.lastDive?.block].filter(Boolean).join(',')
    const anchor = this.page && this.state.hall ? this.state.hall.block : 0
    const remote = await this.fetchJSON<NetworkState>('hall?page=' + this.page + '&check=' + check + '&anchor=' + anchor)
    if (!['online', 'disabled', 'offline'].includes(remote.status)) throw new Error('Unexpected network state')
    if (address(remote.contract)) {
      if (this.state.contract && remote.contract.toLowerCase() !== this.state.contract.toLowerCase()) {
        this.state.lastEtch = this.state.lastDive = this.state.hall = undefined
        this.jobs = this.jobs.filter(job => !job.contract)
      }
      this.state.contract = remote.contract
      for (const slot of ['lastEtch', 'lastDive'] as const) {
        const receipt = this.state[slot]
        if (!receipt) continue
        const hash = remote.canonical?.[receipt.block]
        if (!hash) { receipt.cached = true; continue }
        if (hash === receipt.blockHash) {
          receipt.cached = false
          for (const job of this.jobs) if (job.receipt?.hash === receipt.hash) job.receipt.cached = false
          continue
        }
        // A reorg removed the receipt. Recheck on-chain identity before a replacement is ever signed.
        this.state[slot] = undefined
        for (const job of this.jobs) if (job.receipt?.hash === receipt.hash) {
          delete job.receipt
          job.status = 'retry'
          job.reason = 'reorg'
        }
      }
      const hall = pageFor(remote.contract, remote.hall, false)
      if (hall) { this.state.hall = hall; this.page = hall.page }
      else if (remote.status === 'online') throw new Error('No chain data')
    } else if (remote.status === 'online') throw new Error('No contract')
    this.state.status = remote.status
    this.state.reason = remote.reason
    if (!remote.hall) this.markCached()
  }

  private async sync() {
    try {
      if (!this.guest && this.store) {
        try {
          this.guest = (await import('./guest.ts')).guestFor(this.store)
          if (this.state.address && this.state.address !== this.guest.address) {
            this.jobs = []
            this.state.lastEtch = this.state.lastDive = undefined
          }
          this.state.address = this.guest.address
        } catch { /* Preserve read-only access to the Hall. */ }
      }
      const fast = this.expedited && this.state.status === 'online' && this.jobs.some(pending)
      this.expedited = false
      if (!fast) await this.readHall()
      if (!this.guest && this.state.status === 'online') {
        this.state.status = 'disabled'
        this.state.reason = 'guest-storage'
      }
      if (this.state.status !== 'online' || !this.guest || !this.state.contract) {
        this.defer(this.state.reason)
        return
      }
      let changed = false
      for (const job of this.jobs.filter(pending)) {
        if (this.stopped) break
        job.contract = this.state.contract
        job.status = 'pending'
        delete job.reason
        this.save()
        const request = await this.guest.sign(job.action, this.state.contract)
        const result = await this.fetchJSON<ChainJob>('relay', request)
        if (result.status === 'confirmed') {
          const receipt = confirmation(result.receipt, false)
          if (!receipt || (job.action.kind === 'etch' ? !receipt.tokenId : receipt.floor !== job.action.floor)) {
            throw new Error('No matching receipt')
          }
          job.status = 'confirmed'
          job.receipt = receipt
          if (job.action.kind === 'etch') this.state.lastEtch = receipt
          else this.state.lastDive = receipt
          changed = true
        } else {
          job.status = result.status === 'rejected' ? 'rejected' : 'retry'
          job.reason = result.reason
        }
        this.save()
        if (job.status === 'retry') break
      }
      if (changed || fast) await this.readHall()
    } catch {
      if (this.stopped) return
      this.state.status = 'offline'
      this.state.reason = 'network'
      this.markCached()
      this.defer('network')
    } finally { this.save() }
  }

  private defer(reason?: string) {
    for (const job of this.jobs.filter(pending)) {
      job.status = 'retry'
      job.reason = reason
    }
  }

  private markCached() {
    if (this.state.hall) this.state.hall.cached = true
    if (this.state.lastEtch) this.state.lastEtch.cached = true
    if (this.state.lastDive) this.state.lastDive.cached = true
    for (const job of this.jobs) if (job.receipt) job.receipt.cached = true
  }

  private save() {
    this.state.pending = this.jobs.filter(pending).length
    const { address, contract, hall, lastEtch, lastDive } = this.state
    try {
      const snapshot: Cache = { address, contract, hall, lastEtch, lastDive, jobs: this.jobs }
      this.store?.setItem(CACHE, JSON.stringify(snapshot))
    } catch { this.state.reason = 'storage' }
    if (!this.stopped) this.onChange()
  }
}
