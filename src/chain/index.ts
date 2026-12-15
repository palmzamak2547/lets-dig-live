import { validOreBlock } from '../core/mine.ts'
import { requestLimit } from '../network.ts'
import { mainRecording, mainTarget, verifyMain } from './main-song.ts'
import { recording, verifiedSong } from './song.ts'
import { publicBuild } from '../assets.ts'
import { isDNA, type DNA } from '../core/dna.ts'
import { alloyKey, packDNA, unpackDNA } from './codec.ts'
import { confirmation, forAction, pageFor, pending, restoreJob, revalidate, type Job } from './cache.ts'
import type { guestFor, GuestStore } from './guest.ts'
import {
  address, isAction, MAX_CHECKS, NETWORK,
  type Action, type Address, type ChainJob, type ChainState, type Landing, type NetworkState, type SignedAction,
} from './protocol.ts'

export { alloyKey, packDNA, sigil, unpackDNA } from './codec.ts'
export { DAILY_CAP, EXPLORER, NETWORK, PAGE_SIZE } from './protocol.ts'
export type {
  ChainState, ChainJob, Confirmation, HallPage, HallPick, HallDive, HallFirst, HallMarker, Landing, Supply,
} from './protocol.ts'

type Cache = Pick<ChainState, 'address' | 'contract' | 'hall' | 'lastEtch' | 'lastDive'> & { jobs: Job[] }
const CACHE = 'letsdig.hall.v1'
let checksum: ((to: string) => boolean) | undefined

/** Mixed-case addresses wait for the lazy guest module. Nothing can move before it is ready. */
export function validDestination(to: string, guest?: string): to is Address {
  return address(to) && (to === to.toLowerCase() || checksum?.(to) === true) &&
    to.toLowerCase() !== guest?.toLowerCase()
}

const priority = (job: Job) => job.action.kind === 'etch' || job.action.kind === 'move' ? 0 :
  job.status === 'retry' && job.action.kind !== 'dive' ? 2 : 1

/** One gate for storage, guest identity, retries and all chain interaction. No RPC or secrets in the game. */
export class ChainClient {
  readonly state: ChainState = { status: 'checking', pending: 0 }
  private visit = 0
  private jobs: Job[] = []
  private inspected = new Set<string>()
  private approvals = new WeakMap<Job, Promise<Address | undefined>>()
  private store?: GuestStore
  private writeFailed = false
  get queueInMemoryOnly() { return !this.store || this.writeFailed }
  private guest?: ReturnType<typeof guestFor>
  private onChange: () => void
  private request: typeof fetch
  private timer?: ReturnType<typeof setTimeout>
  private polling = false
  private hosted = false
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
        const etch = confirmation(cached.lastEtch)
        const dive = confirmation(cached.lastDive)
        if (etch?.tokenId && !etch.to) this.state.lastEtch = etch
        if (dive?.floor && (!dive.id || dive.best)) this.state.lastDive = dive
      }
      if (Array.isArray(cached.jobs)) {
        this.jobs = cached.jobs.map(job => restoreJob(job, this.state.contract)).filter((job): job is Job => !!job)
        this.state.pending = this.jobs.filter(pending).length
      }
    } catch { /* A damaged cache must never prevent the mine from opening. */ }
  }

  start(hosted = publicBuild) {
    if (this.polling) return
    this.polling = true
    this.hosted = hosted
    this.stopped = false
    this.abort = new AbortController()
    globalThis.addEventListener?.('online', this.retry)
    void this.refresh()
  }

  stop() {
    this.stopped = true
    this.visit++
    this.polling = false
    clearTimeout(this.timer)
    this.timer = undefined
    this.abort.abort()
    globalThis.removeEventListener?.('online', this.retry)
  }

  private get pausedRelay() {
    return this.hosted && this.state.status === 'disabled' &&
      ['reserve', 'not-deployed', 'no-signer', 'daily-gas'].includes(this.state.reason ?? '')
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
    if (assisted !== false || this.jobs.some(job => {
      const a = job.action
      return job.status !== 'rejected' && (a.kind === 'dive' || a.kind === 'land' && !a.lost) && a.floor >= floor
    })) return false
    return this.enqueue({ kind: 'dive', floor, assisted })
  }

  getDiscovery(dna: DNA): ChainJob | undefined {
    const key = alloyKey(dna)
    return this.jobs.find(job => job.action.kind === 'discover' && alloyKey(unpackDNA(job.action.dna)) === key)
  }

  discover(dna: DNA): boolean {
    if (!isDNA(dna) || this.getDiscovery(dna)) return false
    return this.enqueue({ kind: 'discover', dna: packDNA(dna), assisted: false })
  }

  getLanding(id: string): ChainJob | undefined {
    return this.jobs.find(job => job.action.kind === 'land' && job.action.id === id)
  }

  land(input: Landing): boolean {
    if (!input || this.getLanding(input.id)) return false
    return this.enqueue({ ...input, kind: 'land' })
  }

  getMove(tokenId: number): ChainJob | undefined {
    const job = this.jobs.find(job => job.action.kind === 'move' && job.action.tokenId === tokenId)
    if (job) return { status: job.status, reason: job.reason, receipt: job.receipt }
  }

  move(tokenId: number, to: string): boolean {
    const { status, contract } = this.state
    const prior = this.jobs.find(job => job.action.kind === 'move' && job.action.tokenId === tokenId)
    if (status !== 'online' || !this.guest || !contract || !validDestination(to, this.guest.address) ||
      to.toLowerCase() === contract.toLowerCase() || (prior && prior.status !== 'rejected')) return false
    const owned = this.jobs.find(job => job.action.kind === 'etch' && job.status === 'confirmed' &&
      job.receipt?.tokenId === tokenId && !job.receipt.cached && job.contract === contract)
    if (owned?.action.kind !== 'etch') return false
    const action: Action = { kind: 'move', tokenId, to, dna: owned.action.dna }
    if (prior) this.jobs.splice(this.jobs.indexOf(prior), 1)
    // This is the only path which signs a wallet release. Never sign instructions found in localStorage.
    const approval = this.guest.sign(action, contract).then(p => p.signature).catch(() => undefined)
    return this.enqueue(action, approval)
  }

  private enqueue(action: Action, approval?: Promise<Address | undefined>): boolean {
    if (!isAction(action)) return false
    const job: Job = { action, contract: this.state.contract, status: 'pending' }
    if (approval) this.approvals.set(job, approval)
    this.jobs.push(job)
    // A recent live read already resolved the destination. Don't make an extra Hall round trip first.
    this.expedited = this.state.status === 'online' && !!this.state.hall &&
      Date.now() - this.state.hall.readAt < 25_000
    // An automatic discovery or landing can join the local queue while
    // the relay is unavailable. Explicit etches always check right away.
    const defer = this.pausedRelay && action.kind !== 'etch' && action.kind !== 'move'
    if (defer) { job.status = 'retry'; job.reason = this.state.reason }
    this.save()
    if (!defer) this.retry()
    return true
  }

  retry = () => { void this.refresh(this.page) }

  get melody() {
    return this.state.main ? this.state.main.song : this.state.song
  }

  // Prefetch without touching the Hall, its proof or a pending wallet request.
  // Never wait for the network on a dig. Only a checked Mainnet reply can seed a shaft.
  async oreBlock(){
    if(this.stopped)return
    const song=await this.fetchJSON<unknown>('mainnet?song=mainnet')
      .then(raw=>verifyMain(raw,'mainnet')).catch(()=>undefined)
    if(validOreBlock(song)&&!this.stopped)return {block:song.block,hash:song.hash}
  }

  async openMain(key = 'mainnet') {
    if (this.stopped || !mainTarget(key)) return
    const visit = ++this.visit
    // Never hydrate a recorded challenge as a successful live read.
    this.state.song = undefined
    this.state.observedBlock = undefined
    this.state.main = { status: 'reading' }
    this.onChange()
    const song = await this.fetchJSON<unknown>('mainnet?song=' + key)
      .then(raw => verifyMain(raw, key)).catch(() => undefined)
    if (this.stopped || visit !== this.visit) return
    this.state.main = song ? { status: 'verified', song } : { status: 'recorded', song: mainRecording }
    this.onChange()
  }

  // A chain height is diagnostic only. Never put it in a receipt or persist it as Hall data.
  async openHall(invite?: number | 'live') {
    if (this.stopped) return
    const visit = ++this.visit
    this.state.main = undefined
    const requested = typeof invite === 'number' ? invite : undefined
    // A QR invitation selects the instrument even if the Hall already has
    // records. A normal visit still opens those records without an RPC read.
    const showSong = () => invite !== undefined || !this.state.hall
    this.state.observedBlock = undefined
    this.state.song = undefined
    this.onChange()
    await this.refresh()
    if (this.stopped || visit !== this.visit || !showSong()) return
    if (this.state.status === 'offline') {
      this.state.song = recording
      this.onChange()
      return
    }
    if (invite === undefined && this.state.status !== 'disabled') return
    try {
      const result = await this.fetchJSON<{ network: number; block: number }>(requested ? 'head?song=' + requested : 'head')
      const song = await verifiedSong(result).catch(() => undefined)
      if (!this.stopped && visit === this.visit && showSong() &&
        result.network === NETWORK && Number.isSafeInteger(result.block) && result.block > 0 &&
        (!requested || requested === result.block)) {
        this.state.observedBlock = result.block
        this.state.song = song
      }
    } catch { /* A failed probe leaves the paused Hall and local queue intact. */ }
    finally {
      if (!this.stopped && visit === this.visit && showSong()) {
        if (!this.state.observedBlock) this.state.song = recording
        this.onChange()
      }
    }
  }

  async refresh(page = 0): Promise<void> {
    if (this.stopped) return
    this.page = Number.isSafeInteger(page) && page >= 0 ? page : 0
    if (this.running) { this.repeat = true; return this.running }
    this.inspected.clear()
    this.running = (async () => {
      do {
        this.repeat = false
        await this.sync()
      } while (this.repeat && !this.stopped)
    })()
    try { await this.running }
    finally {
      this.running = undefined
      clearTimeout(this.timer)
      if (this.polling) this.timer = setTimeout(this.retry, this.pausedRelay ? 120_000 : 18_000)
    }
  }

  private async fetchJSON<T>(path: string, body?: object) {
    const signal = requestLimit(body ? 16_000 : 8_000, this.abort.signal)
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
    const all = this.jobs.filter(job => job.status === 'confirmed' && job.receipt).map(job => job.receipt!)
    const latest = [this.state.lastEtch, this.state.lastDive].filter(Boolean).map(r => r!.block)
    const stale = all.filter(r => r.cached && !this.inspected.has(r.hash))
    const inspect = [...new Set(stale.map(r => r.hash))].slice(0, MAX_CHECKS)
    const blocks = [...new Set([...stale.map(r => r.block), ...latest, ...all.reverse().map(r => r.block)])].slice(0, MAX_CHECKS)
    const check = blocks.join(',')
    const anchor = this.page && this.state.hall ? this.state.hall.block : 0
    const remote = await this.fetchJSON<NetworkState>('hall?page=' + this.page + '&check=' + check +
      '&anchor=' + anchor + '&inspect=' + inspect.join(','))
    if (!['online', 'disabled', 'offline'].includes(remote.status)) throw new Error('Unexpected network state')
    if (address(remote.contract)) {
      if (this.state.contract && remote.contract.toLowerCase() !== this.state.contract.toLowerCase()) {
        this.state.lastEtch = this.state.lastDive = this.state.hall = undefined
        this.jobs = this.jobs.filter(job => !job.contract)
      }
      this.state.contract = remote.contract
      // Prioritize stale jobs, including failed and non-record landings. Catch up in bounded batches.
      for (const hash of inspect) this.inspected.add(hash)
      const invalid = new Set<string>()
      for (const job of this.jobs) {
        const r = job.receipt
        if (!r || !blocks.includes(r.block)) continue
        const hash = remote.canonical?.[r.block]
        if (!hash) { r.cached = true; continue }
        if (hash === r.blockHash) {
          if (!r.cached) continue
          const proof = remote.checked?.[r.hash]
          if (proof === undefined) continue
          const verified = revalidate(job.action, r, proof, this.state.address)
          if (verified) { job.receipt = verified; continue }
          job.status = 'rejected'
          job.reason = 'invalid-cache'
        } else {
          job.status = 'retry'
          job.reason = 'reorg'
        }
        invalid.add(r.hash)
        delete job.receipt
      }
      for (const slot of ['lastEtch', 'lastDive'] as const) {
        const old = this.state[slot]
        if (old && invalid.has(old.hash)) this.state[slot] = undefined
        for (const job of this.jobs) {
          const r = job.receipt
          if (!r) continue
          if (slot === 'lastEtch' && job.action.kind === 'etch' && r.block >= (this.state.lastEtch?.block ?? 0)) {
            this.state.lastEtch = r
          }
          if (slot === 'lastDive' && (job.action.kind === 'dive' || r.best) &&
            r.floor! >= (this.state.lastDive?.floor ?? 0)) this.state.lastDive = r
        }
      }
      if (stale.some(r => !this.inspected.has(r.hash))) this.repeat = true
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
          const module = await import('./guest.ts')
          checksum = module.checksummed
          this.guest = module.guestFor(this.store)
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
      for (const job of this.jobs.filter(pending).sort((a, b) => priority(a) - priority(b))) {
        if (this.stopped) break
        if (job.contract && job.contract.toLowerCase() !== this.state.contract.toLowerCase()) continue
        job.contract = this.state.contract
        job.status = 'pending'
        delete job.reason
        let request: SignedAction
        if (job.action.kind === 'move') {
          job.signature ??= await this.approvals.get(job)
          if (!job.signature) {
            job.status = 'rejected'
            job.reason = 'missing-approval'
            continue
          }
          request = { action: job.action, contract: job.contract, guest: this.guest.address, signature: job.signature }
        } else request = await this.guest.sign(job.action, this.state.contract)
        this.save()
        try {
          const result = await this.fetchJSON<ChainJob>('relay', request)
          if (result.status === 'confirmed') {
            const receipt = forAction(job.action, result.receipt, false)
            if (!receipt) throw new Error('No matching receipt')
            job.status = 'confirmed'
            job.receipt = receipt
            if (job.action.kind === 'etch') this.state.lastEtch = receipt
            if ((job.action.kind === 'dive' || receipt.best) && receipt.floor! >= (this.state.lastDive?.floor ?? 0)) {
              this.state.lastDive = receipt
            }
            changed = true
          } else {
            job.status = result.status === 'rejected' ? 'rejected' : 'retry'
            job.reason = result.reason
          }
        } catch (error) {
          if (job.action.kind === 'etch' || job.action.kind === 'dive' || this.stopped) throw error
          job.status = 'retry'
          job.reason = 'network'
          changed = true
        }
        this.save()
        if (job.reason === 'rate') break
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
      this.writeFailed = false
    } catch {
      this.writeFailed = true
      this.state.reason = 'storage'
    }
    if (!this.stopped) this.onChange()
  }
}
