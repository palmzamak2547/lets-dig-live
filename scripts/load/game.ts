import { upcoming, voiceId } from '../../src/audio/loading.ts'
import type { Scene } from '../../src/audio/score.ts'
import { BEAT, slots } from '../../src/core/beat.ts'
import { firstWordId, hash, sum } from '../../src/core/dna.ts'
import { DigGame, ECHO_COST, MIN_MIX, TANK_COST } from '../../src/core/game.ts'
import type { Lang } from '../../src/core/lines.ts'
import { fresh, validProfile } from '../../src/core/profile.ts'

/** The same offline rules as a Story dive, with wall-clock pacing and ordinary
 * control calls. No guest keys, saves, generated effects or chain actions. */
export class Player {
  private game!: DigGame
  private elapsed = 0
  private next = 0
  private cue = ''
  private readonly plan = this.route()
  readonly phases = new Set<string>()
  readonly facts = { laps: 0, dives: 0, actions: 0, banks: 0, collapses: 0, picks: 0, hallVisits: 0,
    firstPickSeconds: 0, deepestFloor: 0, gameSeconds: 0 }

  constructor(private id: number, private lang: Lang, private load: (id: string) => void) {}

  private drain() {
    const g = this.game
    const scene: Scene = g.phase === 'mine' ? (g.atBoss ? 'boss' : 'mine') :
      g.phase === 'cold' || g.phase === 'birth' || g.phase === 'shop' || g.phase === 'hall' || g.phase === 'vista'
        ? g.phase : g.forging ? 'forge' : 'surface'
    this.phases.add(g.phase)
    const key = scene + g.floor
    if (this.cue !== key) {
      this.cue = key
      for (const id of upcoming(scene, g.floor, this.lang)) this.load(id)
    }
    for (const e of g.events) {
      if (e.type === 'phase' && e.phase === 'hall') this.facts.hallVisits++
      if (e.type === 'line') this.load(voiceId(e.id, this.lang))
      if (e.type === 'birth') {
        this.facts.picks++
        if (!this.facts.firstPickSeconds) this.facts.firstPickSeconds = +this.elapsed.toFixed(2)
        this.load(voiceId(firstWordId(g.pick.dna), this.lang))
      }
      if (e.type === 'bank') {
        this.facts.banks++
        if (e.result.lost) this.facts.collapses++
      }
    }
    this.facts.deepestFloor = Math.max(this.facts.deepestFloor, g.floor)
    g.events.length = 0
  }

  advance(until: number) {
    if (!Number.isFinite(until) || until < this.elapsed || until > 600) throw Error('Invalid play clock')
    while (this.elapsed < until) {
      if (this.elapsed >= this.next - 1e-8) {
        const step = this.plan.next()
        if (step.done || !Number.isFinite(step.value)) throw Error('Stopped player')
        this.next = this.elapsed + Math.max(0, step.value)
        this.drain()
      }
      const seconds = Math.min(.08, until - this.elapsed, this.next - this.elapsed)
      if (seconds <= 0) continue
      this.game.tick(seconds)
      this.elapsed += seconds
      this.drain()
    }
    this.facts.gameSeconds = +this.elapsed.toFixed(3)
  }

  private *route(): Generator<number, never> {
    let random = hash(25925 + this.id)
    const roll = () => (random = hash(random + 7)) / 4294967296
    const accuracy = .72 + .24 * roll()
    const t = this.facts
    for (;;) {
      const g = this.game = new DigGame(fresh(hash(14700 + 37 * t.laps + this.id)))
      for (let i = 0; i < 4; i++) { g.coldStrike(); t.actions++; yield BEAT }
      yield 2.2
      for (let dive = 0; dive < 10 && !g.p.opened; dive++) {
        g.dive()
        t.dives++
        t.actions++
        yield dive ? 1.8 : 5.15
        g.ping()
        t.actions++
        yield 1.8
        for (let turn = 0; g.phase === 'mine' && turn < 120; turn++) {
          if (g.mob && !g.cooldown && roll() < .86) { g.ping(); t.actions++ }
          if (g.air < g.reserve + (g.atBoss ? 1 : 3.6) || !g.pick && g.y >= 6 && sum(g.bag) >= MIN_MIX) {
            if (roll() < .065) yield g.reserve + 2
            g.climb()
            t.actions++
            break
          }
          if (roll() < .12 && !g.atBoss) { g.ping(); t.actions++; yield 1.1 + roll() }
          const aim = roll() < accuracy
          const beat = Math.ceil((g.time + (roll() > accuracy ? .84 : .31)) / BEAT) * BEAT
          yield beat + (aim ? .16 * (roll() - .5) : .2) - g.time
          const dx = g.bend
          g.dig(dx, dx ? 0 : 1)
          t.actions++
        }
        if (g.p.opened) yield 7.3
        if (g.inPit) yield 4
        if (g.inPit || g.stage || g.assist || !validProfile(g.p)) throw Error('Invalid return')
        yield 2.3
        g.shop()
        t.actions++
        yield 2.2
        g.sell()
        t.actions++
        yield 2.5
        if (g.p.coins >= TANK_COST && !g.p.tank) { g.upgrade('tank'); t.actions++; yield 2 }
        if (g.p.stock[3] >= ECHO_COST && !g.p.helper) { g.upgrade('helper'); t.actions++; yield 1.9 }
        if (!g.pick && sum(g.p.stock) >= MIN_MIX) {
          g.forge()
          t.actions++
          yield 4 + roll() * 3
          g.startFire()
          t.actions++
          for (const b of slots(g.heat)) {
            yield g.heat.start + b * BEAT + (roll() < accuracy ? .17 : .55) * (roll() - .5) - g.time
            g.hammer()
            t.actions++
          }
          yield 4
          if (!g.pick) throw Error('Forge did not finish')
          yield 5
        }
        g.back()
        t.actions++
        yield 1.2
      }
      if (!g.p.opened || !g.pick || !validProfile(g.p)) throw Error('Missing pick or Motherlode')
      g.showPick()
      t.actions++
      yield 5.5
      g.hall()
      t.actions++
      yield 7
      if (g.phase !== 'hall') throw Error('Missing Hall')
      t.laps++
    }
  }
}
