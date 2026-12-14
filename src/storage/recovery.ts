import { profileFor, profileSlot } from '../core/day.ts'
import { DigGame } from '../core/game.ts'
import { pack, unpack } from './code.ts'
import { checksum, maxSave, readSnapshot, SlotMismatch, snapshot, type Slot } from './snapshot.ts'

export type SaveIssue = 'conflict' | 'unavailable' | 'repaired' | 'reset' | 'invalid' | 'different-day' | 'pending'
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
type Cancel = () => void
const year = 365 * 86_400_000

function idle(task: () => void): Cancel {
  if (typeof requestIdleCallback === 'function' && typeof cancelIdleCallback === 'function') {
    const id = requestIdleCallback(task, { timeout: 180 })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(task, 32)
  return () => clearTimeout(id)
}

async function bounded<T>(task: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), 5000) })
  try { return await Promise.race([task, limit]) } finally { clearTimeout(timer) }
}

// Check the few values that can move without an explicit save event. No
// serialization, storage access or timers on idle camp and inventory frames.
function marker(g: DigGame) {
  if (g.inPit || g.phase === 'fire' || g.phase === 'quench') {
    return [g.phase, Math.floor(g.time * 2), g.x, g.y, g.lastStrike, g.lastPing, g.lastDamage].join('/')
  }
  switch (g.phase) {
    case 'cold': return 'c' + g.strikes
    case 'geode': return [g.phase, g.guess, g.stoneIndex, g.rattledAt, g.openedAt].join('/')
    case 'forge': return [g.phase, g.form, g.orePage, g.forgeNonce, ...g.mix].join('/')
    case 'shop': return 's' + g.orePage
    case 'hall': return 'h' + Number(g.archive)
    default: return g.phase
  }
}

export class Recovery {
  resumed = false
  awayMs = 0
  conflict = false
  private slot!: Slot
  private game?: DigGame
  private store?: StoragePort
  private raw: string | null = null
  private owner = ''
  private saved = ''
  private epoch = 0
  private opening = false
  private waiting = false
  private unavailable = false
  private release?: Cancel
  private cancel?: Cancel

  constructor(
    private readonly notice: (issue: SaveIssue) => void = () => {},
    private readonly storage?: StoragePort,
    private readonly now: () => number = Date.now,
    private readonly locks?: LockManager,
  ) {}

  load(stage: boolean, day: string, seed: number) {
    this.dispose()
    this.slot = { key: profileSlot(stage, day), stage, day: stage ? '' : day }
    this.conflict = this.resumed = this.unavailable = false
    this.awayMs = 0
    this.raw = null
    this.owner = ''
    try {
      this.store = this.storage ?? localStorage
      this.raw = this.store.getItem(this.slot.key)
    } catch {
      this.store = undefined
      this.warn()
    }
    let repair = false
    if (this.raw !== null) {
      try {
        const { game, resumed, note } = readSnapshot(this.raw, this.slot)
        this.game = game
        this.resumed = resumed
        this.awayMs = this.elapsed(this.raw)
        if (note) { repair = true; this.notice(note) }
      } catch { repair = true; this.notice('reset') }
    }
    this.game ??= new DigGame(profileFor(null, this.slot.day, seed), stage)
    this.saved = repair ? '' : marker(this.game)
    this.claim()
    return this.game
  }

  private warn() {
    if (!this.unavailable) this.notice('unavailable')
    this.unavailable = true
  }
  private blocked() {
    if (!this.conflict) {
      this.conflict = true
      this.cancel?.()
      this.cancel = undefined
      this.release?.()
      this.notice('conflict')
    }
    return false
  }
  private elapsed(raw: string) {
    // A v1 save without a timestamp still identifies a returning player.
    try {
      const [time, digest] = JSON.parse(this.store!.getItem(this.slot.key + '.seen') ?? '[]')
      if (Number.isSafeInteger(time) && time > 0 && digest === checksum(raw)) {
        return Math.max(1, Math.min(year, this.now() - time))
      }
    } catch { /* Clock metadata is optional. */ }
    return 1
  }

  private claim() {
    if (!this.store) return
    const id = this.epoch
    const name = this.slot.key + '.writer'
    const fallback = () => {
      // WebViews without Web Locks use a fresh writer stamp per visit.
      // The previous tab must observe this stamp again before any write.
      try {
        this.owner = crypto.getRandomValues(new Uint32Array(3)).join('-')
        this.store!.setItem(name, this.owner)
      } catch { this.owner = ''; this.store = undefined; this.warn() }
    }
    let manager: LockManager | undefined
    try { manager = this.locks ?? (this.storage ? undefined : navigator.locks) } catch {}
    if (!manager) { fallback(); return }
    this.opening = true
    const hold = new Promise<void>(done => { this.release = done })
    const opened = () => {
      this.opening = false
      if (this.waiting && this.game) this.flush(this.game)
      this.waiting = false
    }
    const declined = () => {
      if (this.epoch !== id) return
      fallback()
      opened()
    }
    try {
      void manager.request(name, { ifAvailable: true }, lock => {
        if (this.epoch !== id) return
        if (!lock) { this.blocked(); return }
        if (!this.check()) return
        opened()
        return hold
      }).catch(declined)
    } catch { declined() }
  }

  /** Recheck on storage and foreground events, and before any durable write. */
  check(): boolean {
    if (this.conflict || !this.game) return false
    if (!this.store) return true
    try {
      if (this.owner && this.store.getItem(this.slot.key + '.writer') !== this.owner) return this.blocked()
      if (this.store.getItem(this.slot.key) !== this.raw) return this.blocked()
    } catch { this.store = undefined; this.warn() }
    return true
  }

  track(g: DigGame) {
    if (this.cancel || !this.store || this.conflict || g !== this.game || g.attract || g.stage || g.paused) return
    if (marker(g) === this.saved) return
    this.cancel = idle(() => {
      this.cancel = undefined
      if (this.game === g) this.flush(g)
    })
  }

  /** Explicit boundaries, including pagehide, supersede queued idle snapshots. */
  flush(g: DigGame): boolean {
    if (!this.game || g.attract || g.stage !== this.slot.stage || (!g.stage && g !== this.game)) return false
    this.cancel?.()
    this.cancel = undefined
    if (!this.check() || !this.store) return false
    if (g.stage) this.game = g
    // A pending lock can queue local work, never authorize a relay.
    if (this.opening) { this.waiting = true; return false }
    try {
      const text = snapshot(g, this.slot)
      if (text.length > maxSave) throw new Error('Save too large')
      if (this.raw !== text) {
        this.store.setItem(this.slot.key, text)
        this.raw = text
        try {
          this.store.setItem(this.slot.key + '.seen', JSON.stringify([this.now(), checksum(text)]))
        } catch { /* A full store may still have room for the player save. */ }
      }
      this.saved = marker(g)
      this.unavailable = false
      return true
    } catch {
      this.warn()
      this.saved = marker(g)
      return false
    }
  }

  async exportCode(g: DigGame): Promise<string | null> {
    if (this.game !== g || g.attract || g.stage) { this.notice('invalid'); return null }
    try { return await bounded(pack(snapshot(g, this.slot, true))) }
    catch { this.notice('unavailable'); return null }
  }

  async checkCode(code:string):Promise<boolean>{
    const epoch=this.epoch
    if(!this.game||this.game.attract||this.slot.stage){this.notice('invalid');return false}
    if(!this.check())return false
    if(this.game.p.light.pending.length){this.notice('pending');return false}
    try{
      const raw=await bounded(unpack(code))
      if(this.epoch!==epoch)return false
      readSnapshot(raw,this.slot,true)
      return true
    }catch(e){
      if(this.epoch===epoch)this.notice(e instanceof SlotMismatch?'different-day':'invalid')
      return false
    }
  }

  /** Call after the player confirms replacement. The destination slot, Stage
   * controls, pending grants and guest identity cannot come from a code. */
  async importCode(code: string): Promise<DigGame | null> {
    const epoch = this.epoch, prior = this.game
    if (!prior || this.slot.stage || prior.attract) { this.notice('invalid'); return null }
    if (!this.check()) return null
    if (prior.p.light.pending.length) { this.notice('pending'); return null }
    try {
      const raw = await bounded(unpack(code))
      if (this.epoch !== epoch || this.game !== prior || !this.check()) return null
      const { game, resumed } = readSnapshot(raw, this.slot, true)
      if (prior.p.light.pending.length) { this.notice('pending'); return null }
      this.game = game
      if (this.store && !this.flush(game)) { this.game = prior; return null }
      this.resumed = resumed
      return game
    } catch (error) {
      if (this.epoch === epoch) this.notice(error instanceof SlotMismatch ? 'different-day' : 'invalid')
      return null
    }
  }

  dispose() {
    this.epoch++
    this.cancel?.()
    this.release?.()
    this.cancel = this.release = undefined
    this.opening = this.waiting = false
    this.game = undefined
  }
}
