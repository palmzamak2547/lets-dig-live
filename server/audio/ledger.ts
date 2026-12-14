import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { AudioIssue, exclusive, hash, readJson, writeJson } from './files.ts'

const API = 'https://api.elevenlabs.io'
const RUN_END = Date.parse('2026-12-14T00:19:34Z')
const MAX_RESPONSE = 36 * 1024 * 1024
const DAY_OFFSET = 7 * 3600 * 1000
const free = new Set(['/v1/audio-effects/catalog', '/v1/music/plan', '/v1/text-to-voice'])
const priced = new Set([
  '/v1/sound-generation', '/v1/music', '/v1/music/detailed', '/v1/music/stem-separation',
  '/v1/text-to-voice/design', '/v1/speech-to-text', '/v1/text-to-dialogue/with-timestamps'
])

export type Pricing = {
  /** A semantic operation, for example "birth:sfx". No client text or keys. */
  purpose: string
  /** Hash inputs include the model, all settings, and a digest of any file. */
  params: unknown
  path: string
  reserve: number
  attempt?: number
  /** Never cache agent responses. A WebRTC token authorizes a billable session later. */
  agent?: { kind: 'create' } | { kind: 'inspect' | 'inspect-tool'; id: string } |
    { kind: 'session'; id: string; version: string }
}

function agentEndpoint(agent: NonNullable<Pricing['agent']>, url: URL, method?: string) {
  if (agent.kind === 'create') {
    return method === 'POST' && url.pathname === '/v1/convai/agents/create' && !url.search
  }
  if (agent.kind === 'inspect-tool') {
    return method === 'GET' && /^[a-zA-Z0-9_-]{5,128}$/.test(agent.id) &&
      url.pathname === '/v1/convai/tools/' + agent.id && !url.search
  }
  if (method !== 'GET' || !/^agent_[a-zA-Z0-9_-]{5,100}$/.test(agent.id)) return false
  if (agent.kind === 'inspect') return url.pathname === '/v1/convai/agents/' + agent.id && !url.search
  return agent.kind === 'session' && url.pathname === '/v1/convai/conversation/token' && url.searchParams.size === 2 &&
    /^[a-zA-Z0-9_-]{5,128}$/.test(agent.version) && url.searchParams.get('version_id') === agent.version &&
    url.searchParams.get('agent_id') === agent.id
}

type Quota = { remaining: number; slots: number }
type Charge = {
  id: string
  at: string
  purpose: string
  reserved: number
  debit: number
  state: 'reserved' | 'reported' | 'upper-bound' | 'failed'
  status?: number
  concurrency?: [number, number]
}
type Period = {
  starting: number
  cap: number
  charges: Charge[]
  blocked?: boolean
  pauseUntil?: number
}
type Journal = { version: 1; periods: Record<string, Period> }
type Cached = { body: string; contentType: string; debit: number; reported: boolean }

export type BudgetOptions = {
  dir: string
  dailyCap: number
  key?: string
  offline: boolean
  now?: () => number
  send?: typeof fetch
}

export function creditCap(value = process.env.ELEVEN_DAILY_CAP) {
  return value && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0
}

export function audioOptions(): BudgetOptions {
  return {
    dir: '.local/eleven',
    key: process.env.ELEVENLABS_API_KEY?.trim(),
    dailyCap: creditCap(),
    offline: process.env.LETSDIG_OFFLINE === '1'
  }
}

export function periodName(now: number) {
  return now < RUN_END ? 'build' : new Date(now + DAY_OFFSET).toISOString().slice(0, 10)
}

const credits = (n: number) => Number.isSafeInteger(n) && n >= 0
const debit = (c: Charge) => c.state === 'reported' ? c.debit : Math.max(c.reserved, c.debit)
const used = (period: Period) => period.charges.reduce((sum, c) => sum + debit(c), 0)

function validPeriod(value: Period) {
  if (!value || !credits(value.starting) || !credits(value.cap) || value.cap > value.starting ||
    (value.pauseUntil !== undefined && !credits(value.pauseUntil)) ||
    (value.blocked !== undefined && typeof value.blocked !== 'boolean') ||
    !Array.isArray(value.charges)) return false
  return value.charges.every(c => c && credits(c.debit) && credits(c.reserved) &&
    typeof c.purpose === 'string' && typeof c.id === 'string' && /^[0-9a-f]{64}$/.test(c.id) &&
    ['reserved', 'reported', 'upper-bound', 'failed'].includes(c.state) &&
    (c.state !== 'reserved' || c.debit === c.reserved)) && credits(used(value))
}

async function boundedBytes(response: Response, limit: number) {
  if (!response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw new AudioIssue('oversized-response')
  }
  const stream = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await stream.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await stream.cancel()
        throw new AudioIssue('oversized-response')
      }
      chunks.push(value)
    }
  } finally { stream.releaseLock() }
  if (!size) throw new AudioIssue('invalid-response')
  return Buffer.concat(chunks, size)
}

/**
 * One owner of all credit decisions for the CLI and Node service.
 * Requests stay serialized across processes. The reservation lands before the wire call.
 * Ambiguous failures are never refunded, even when an SDK error is thrown.
 */
export class CreditBook {
  readonly dir: string
  private readonly options: BudgetOptions
  private readonly now: () => number
  private readonly journal: string
  private batch?: { key: string; revision: number; at: number; quota: Quota }
  private prepared?: { key: string; revision: number; at: number; quota: Quota }
  requests = 0
  paid = 0
  hits = 0

  constructor(options: BudgetOptions = audioOptions()) {
    this.options = options
    this.dir = options.dir
    this.journal = join(this.dir, 'ledger.json')
    this.now = options.now ?? Date.now
  }

  get blocked() {
    // Check at request time as well, including when a test runner imported the
    // HTTP router before setting its offline flag. Doubles have their own transport.
    if (this.options.offline || (!this.options.send && process.env.LETSDIG_OFFLINE === '1')) return 'offline'
    if (!this.options.key) return 'missing-key'
    // No key or initial quota was available at the start of this particular build.
    // Enabling the key later does not create permission to spend before its deadline.
    if (periodName(this.now()) === 'build') return 'no-starting-quota'
    if (!credits(this.options.dailyCap) || this.options.dailyCap === 0) return 'daily-cap-zero'
    return ''
  }

  private async transmit(url: URL, init: RequestInit) {
    if (this.blocked) throw new AudioIssue(this.blocked)
    if (url.origin !== API || url.username || url.password) throw new AudioIssue('wrong-host')
    const headers = new Headers(init.headers)
    headers.set('xi-api-key', this.options.key!)
    this.requests++
    try {
      return await (this.options.send ?? fetch)(url, {
        ...init, headers, redirect: 'error', cache: 'no-store'
      })
    } catch {
      throw new AudioIssue('network')
    }
  }

  private async subscription(): Promise<Quota> {
    const response = await this.transmit(new URL('/v1/user/subscription', API), {
      method: 'GET', signal: AbortSignal.timeout(5000)
    })
    if (!response.ok) throw new AudioIssue('quota-http-' + response.status)
    let data: Record<string, number>
    try { data = JSON.parse((await boundedBytes(response, 64 * 1024)).toString('utf8')) }
    catch { throw new AudioIssue('quota-format') }
    if (!data || typeof data !== 'object') throw new AudioIssue('quota-format')
    const { character_limit: limit, character_count: spent, voice_limit: max, voice_slots_used: slots } = data
    if (![limit, spent, max, slots].every(credits)) throw new AudioIssue('quota-format')
    return { remaining: Math.max(0, limit - spent), slots: Math.max(0, max - slots) }
  }

  private async localPeriod(allowBlocked = false) {
    const key = periodName(this.now())
    const journal = await readJson<Journal>(this.journal, { version: 1, periods: {} }, 8 * 1024 * 1024)
    if (!journal || journal.version !== 1 || !journal.periods || typeof journal.periods !== 'object' ||
      Array.isArray(journal.periods)) throw new AudioIssue('invalid-ledger')
    for (const [day, period] of Object.entries(journal.periods)) {
      if ((day !== 'build' && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > key ||
        !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)) ||
        !validPeriod(period)) throw new AudioIssue('invalid-ledger')
    }
    const existing = journal.periods[key]
    if (existing?.blocked && !allowBlocked) throw new AudioIssue('price-review')
    return { key, journal, existing }
  }

  /** Local operation totals include every pending and uncertain reservation. No provider traffic. */
  async summary() {
    const { key, existing } = await this.localPeriod(true)
    const limit = credits(this.options.dailyCap) ? this.options.dailyCap : 0
    return {
      day: key, cap: existing ? Math.min(existing.starting, limit) : limit, charged: existing ? used(existing) : 0,
      count: existing?.charges.length ?? 0, blocked: !!this.blocked || !!existing?.blocked,
      held: existing?.charges.reduce((sum, c) => sum + (c.state === 'reported' ? 0 : debit(c)), 0) ?? 0,
    }
  }

  /** Read-only status for the companion UI. The real reservation checks fresh quota under the lock. */
  async canReserve(amount: number) {
    if (this.blocked || !credits(amount) || !amount || amount > this.options.dailyCap) return false
    const { existing } = await this.localPeriod()
    return !existing || (Math.min(existing.starting, this.options.dailyCap) - used(existing) >= amount)
  }

  private async period(usePreflight = false, startBatch = false) {
    const { key, journal, existing } = await this.localPeriod()
    if (existing?.pauseUntil && existing.pauseUntil > this.now()) {
      const pause = existing.pauseUntil - this.now()
      if (pause > 2500) throw new AudioIssue('rate-limit')
      await delay(pause)
    }
    // A live line should need a single subscription round trip. Consume the just-written
    // preflight once, only if nobody has reserved a credit in the meantime.
    const prepared = this.prepared
    this.prepared = undefined
    const canReuse = usePreflight && prepared && prepared.key === key &&
      prepared.revision === existing?.charges.length && this.now() >= prepared.at && this.now() - prepared.at < 1500
    // On a large bake a GET for every clip plus every transcript can exhaust
    // the subscription route's rate limit. For at most 12 seconds, deduct
    // every intervening reservation from the snapshot, including other writers.
    // Live audio and agent books do not start batches.
    const snapshot = this.batch
    const age = snapshot ? this.now() - snapshot.at : Infinity
    let quota: Quota
    if (snapshot && snapshot.key === key && age >= 0 && age < 12000 && existing &&
        existing.charges.length >= snapshot.revision) {
      const added = existing.charges.slice(snapshot.revision)
      quota = {
        remaining: Math.max(0, snapshot.quota.remaining - added.reduce((n, c) => n + Math.max(c.debit, c.reserved), 0)),
        slots: Math.max(0, snapshot.quota.slots - added.filter(c => c.purpose.startsWith('save-')).length)
      }
    } else if (canReuse && !snapshot) quota = prepared.quota
    else {
      quota = await this.subscription()
      if (startBatch || snapshot) this.batch = { key, revision: existing?.charges.length ?? 0, at: this.now(), quota }
    }
    if (key !== periodName(this.now())) throw new AudioIssue('day-changed')
    const initialCap = key === 'build' ? Math.floor(quota.remaining * 0.60) : this.options.dailyCap
    const period: Period = existing ?? {
      starting: quota.remaining, cap: Math.min(initialCap, quota.remaining), charges: []
    }
    // Reducing the configured cap mid-day takes effect immediately. A build cap never grows.
    if (key !== 'build') period.cap = Math.min(period.starting, this.options.dailyCap)
    journal.periods[key] = period
    // A WebRTC conversation can still be accruing charges outside this HTTP request.
    // Until rollover, assume none of those holds has reached the subscription counter.
    const pending = period.charges.reduce((n, c) => n + (c.purpose.startsWith('agent-session-') ? c.debit : 0), 0)
    const available = Math.max(0, Math.min(quota.remaining - pending, period.cap - used(period)))
    return { key, journal, period, quota, available }
  }

  async estimate(plan: Record<string, number>, scope: 'bake' | 'live' | 'agent' = 'bake') {
    if (this.blocked) throw new AudioIssue(this.blocked)
    return exclusive(this.dir, 'credits', async () => {
      if (scope !== 'bake') this.batch = undefined
      const { key, journal, period, quota, available } = await this.period(false, scope === 'bake')
      const estimate = {
        key, starting: period.starting, cap: period.cap, held: used(period),
        available, slots: quota.slots, plan,
        total: Object.values(plan).reduce((x, y) => x + y, 0)
      }
      await writeJson(this.journal, journal)
      await writeJson(join(this.dir, 'estimate-' + key + '-' + scope + '.json'), estimate)
      this.prepared = { key, revision: period.charges.length, at: this.now(), quota }
      return estimate
    })
  }

  /** The guarded transport is passed to the SDK. No automatic SDK retries or redirects. */
  transport(call: Pricing) {
    const agent = call.agent
    const session = agent?.kind === 'session'
    const id = hash({ path: call.path, params: call.params, attempt: call.attempt ?? 1,
      nonce: session ? randomUUID() : undefined })
    const cacheFile = join(this.dir, 'requests', id + '.json')
    let called = false
    const receipt = { id, debit: 0, reported: false, cached: false }
    const serve = (entry: Cached, cached: boolean) => {
      if (cached) this.hits++
      Object.assign(receipt, { debit: entry.debit, reported: entry.reported, cached })
      return new Response(Buffer.from(entry.body, 'base64'), {
        status: 200, headers: { 'content-type': entry.contentType }
      })
    }

    const wrapped: typeof fetch = async (input, init = {}) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (url.origin !== API || url.pathname !== call.path || url.username || url.password) {
        throw new AudioIssue('wrong-endpoint')
      }
      const method = call.path === '/v1/audio-effects/catalog' ? 'GET' : 'POST'
      const paid = session || priced.has(call.path) || /^\/v1\/text-to-speech\/[A-Za-z0-9_-]{5,100}(?:\/with-timestamps)?$/.test(call.path)
      if (agent ? !agentEndpoint(agent, url, init.method) : init.method !== method || !(free.has(call.path) || paid)) {
        throw new AudioIssue('wrong-endpoint')
      }
      if (called) throw new AudioIssue('duplicate-dispatch')
      called = true
      const attempt = call.attempt ?? 1
      if (!credits(call.reserve) || (paid && !call.reserve) || !Number.isInteger(attempt) || attempt < 1 || attempt > 3) {
        throw new AudioIssue('invalid-reservation')
      }
      // Like subscription(), this is a fresh, read-only metadata check. The response
      // may contain private settings. Do not write them to the request cache.
      if (agent?.kind === 'inspect' || agent?.kind === 'inspect-tool') return this.transmit(url, init)
      const entry = agent ? null : await readJson<Cached | null>(cacheFile, null)
      if (entry) return serve(entry, true)
      if (this.blocked) throw new AudioIssue(this.blocked)

      return exclusive(this.dir, 'credits', async () => {
        const hit = agent ? null : await readJson<Cached | null>(cacheFile, null)
        if (hit) return serve(hit, true)
        if (init.signal?.aborted) throw new AudioIssue('timeout')
        const { key, journal, period, available, quota } = await this.period(true)
        if (call.reserve > available) throw new AudioIssue('insufficient-credits')
        if (call.path === '/v1/text-to-voice' && quota.slots < 1) throw new AudioIssue('no-voice-slot')
        if (Object.values(journal.periods).some(p => p.charges.some(c => c.id === id))) {
          throw new AudioIssue('previous-attempt-uncertain')
        }
        const charge: Charge = {
          id, at: new Date(this.now()).toISOString(), purpose: call.purpose,
          reserved: call.reserve, debit: call.reserve, state: 'reserved'
        }
        period.charges.push(charge)
        await writeJson(this.journal, journal)
        // If the quota lookup or durable write straddled midnight, no bytes were sent yet.
        // Undo this unsent reservation under the same lock. A later attempt can use the new day.
        if (key !== periodName(this.now()) || init.signal?.aborted) {
          period.charges.pop()
          await writeJson(this.journal, journal)
          throw new AudioIssue(init.signal?.aborted ? 'timeout' : 'day-changed')
        }
        try {
          if (call.reserve > 0) this.paid++
          const response = await this.transmit(url, init)
          charge.status = response.status
          const headers = response.headers
          const current = Number(headers.get('current-concurrent-requests'))
          const maximum = Number(headers.get('maximum-concurrent-requests'))
          if (Number.isFinite(current) && maximum > 0) {
            charge.concurrency = [current, maximum]
            if (current >= maximum) period.pauseUntil = this.now() + 500
          }
          if (response.status === 429) {
            const retry = Number(headers.get('retry-after')) || 10
            period.pauseUntil = this.now() + Math.min(300, Math.max(2, retry)) * 1000
          }
          if (!response.ok) {
            await response.body?.cancel()
            throw new AudioIssue('provider-http-' + response.status)
          }
          const cost = headers.get('character-cost')
          // A zero-cost token response says nothing about the later WebRTC call.
          // Even on a disconnect, keep its entire pre-authorized minute budget.
          if (session) {
            charge.state = 'upper-bound'
            if (cost !== null && !/^0+(?:\.0+)?$/.test(cost)) {
              const unexpected = Math.ceil(Number(cost))
              if (credits(unexpected)) charge.debit = Math.max(charge.debit, unexpected)
              period.blocked = true
              throw new AudioIssue('price-review')
            }
          } else if (cost !== null && /^[0-9]+(?:\.[0-9]+)?$/.test(cost) && credits(Math.ceil(+cost))) {
            charge.debit = Math.ceil(+cost)
            charge.state = 'reported'
            if (charge.debit > charge.reserved) period.blocked = true
          } else {
            charge.state = 'upper-bound'
          }
          const bytes = await boundedBytes(response, MAX_RESPONSE)
          if (agent) {
            receipt.debit = charge.debit
            return new Response(bytes, { headers: { 'content-type': 'application/json' } })
          }
          const saved = {
            body: bytes.toString('base64'),
            contentType: headers.get('content-type') ?? 'application/octet-stream',
            debit: charge.debit, reported: charge.state === 'reported'
          }
          await writeJson(cacheFile, saved)
          return serve(saved, false)
        } catch (error) {
          // Headers alone cannot establish a complete response. Retain the original hold on ambiguity.
          charge.state = 'failed'
          charge.debit = debit(charge)
          throw error
        } finally {
          await writeJson(this.journal, journal)
        }
      })
    }
    return { wrapped, receipt }
  }
}
