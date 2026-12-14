import { writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { fresh, validProfile } from '../src/core/profile.ts'
import { BEAT, slots } from '../src/core/beat.ts'
import { hash, stats, sum } from '../src/core/dna.ts'
import { DigGame, ECHO_COST, MIN_MIX, TANK_COST } from '../src/core/game.ts'

export function run(seed: number, aim: number) {
  const g = new DigGame(fresh(hash(seed)))
  let s = seed, deaths = 0, attempts = 0, bosses = 0, coins = 0
  const random = () => (s = hash(s + 7)) / 4294967296
  function wait(dt: number) {
    const end = g.time + Math.max(0,dt)
    while (g.time < end - 1e-6) {
      g.tick(Math.min(.08, end - g.time))
      g.events.length = 0
    }
  }
  function strike() {
    const on = random() < aim
    const target = Math.ceil((g.time + (random() > aim ? .84 : .31)) / BEAT) * BEAT
    wait(target + (on ? .16 * (random() - .5) : .2) - g.time)
    const dx = g.bend
    g.dig(dx, dx ? 0 : 1)
  }
  for(let i=0;i<4;i++) { g.coldStrike(); wait(BEAT) }
  wait(2.2)
  const start = g.time
  let success = false
  for(;attempts < 10 && !success; attempts++) {
    g.dive()
    wait(attempts ? 1.8 : 5.15)
    g.ping()
    wait(1.8)
    let actions = 0
    while (g.phase === 'mine' && actions++ < 120) {
      if (g.mob && !g.cooldown && random() < .86) g.ping()
      if (g.air < g.reserve + (g.atBoss ? 1 : 3.6) || !g.pick && g.y >= 6 && sum(g.bag) >= MIN_MIX) {
        if (random() < .065) wait(g.reserve + 2)
        g.climb()
        break
      }
      if (random() < .12 && !g.atBoss) {
        g.ping()
        wait(1.1 + random())
      }
      if (g.atBoss) bosses++
      strike()
    }
    if (g.p.opened) { success = true; wait(7.3) }
    if (g.inPit) wait(4)
    if (g.p.history[0]?.lost) deaths++
    if (g.inPit || !validProfile(g.p)) throw Error('Dive health failed for ' + seed)
    wait(2.3)
    g.shop()
    wait(2.2)
    g.sell()
    wait(2.5)
    coins = Math.max(coins, g.p.coins)
    if (g.p.coins >= TANK_COST && !g.p.tank) { g.upgrade('tank'); wait(2) }
    if (g.p.stock[3] >= ECHO_COST && !g.p.helper) { g.upgrade('helper'); wait(1.9) }
    if (!g.pick && sum(g.p.stock) >= MIN_MIX) {
      g.forge()
      wait(4 + random() * 3)
      g.startFire()
      for (const b of slots(g.heat)) {
        wait(g.heat.start + b * BEAT + (random() < aim ? .17 : .55) * (random() - .5) - g.time)
        g.hammer()
      }
      wait(4)
      if (!g.pick) throw Error('First forge stalled for ' + seed)
      wait(5)
    }
    g.back()
    wait(1.2)
  }
  // Inspect the collection, open the Hall and audition a pick. No chain calls in the simulation.
  g.showPick(); wait(5.5); g.hall(); wait(7)
  return { seed, first:g.firstForgeAt - start, elapsed:g.time - start, success, attempts, deaths, bosses, coins,
    grade:g.p.picks[0]?.dna.grade, tank:g.p.tank, helper:g.p.helper, clear:g.firstClearAt-start }
}

export function simulate(count=2000) {
  const results = Array.from({length:count}, (_,i) => run(i + 1, [.43,.68,.9][i % 3]))
  const pct = (a: number[], p: number) => Number(a.slice().sort((a,b) => a - b)[Math.floor((a.length - 1) * p)].toFixed(2))
  const span = (a:number[]) => [.05,.5,.95,1].map(p=>pct(a,p))
  let min = 99, max = 0, weights = 0
  const groups: Record<string, number> = {}
  for (let a=0;a<=16;a++) for (let b=0;b<=16-a;b++) for (let c=0;c<=16-a-b;c++) {
    const alloy = [a,b,c,16-a-b-c]
    weights++
    for (let grade=1;grade<=5;grade++) {
      const spec = stats({version:1,seed:weights,form:0,grade,alloy})
      min = Math.min(min,spec.power); max = Math.max(max,spec.power)
      groups[spec.trait] = (groups[spec.trait] ?? 0) + 1
      if (spec.power < 2.15 || spec.window >= .26 || spec.strikeAir <= .25) throw Error('Degenerate recipe')
    }
  }
  return {
    players:count, dives:sum(results.map(r=>r.attempts)), collapses:sum(results.map(r=>r.deaths)), cleared:results.filter(r=>r.success).length,
    forgedWithin60:results.filter(r=>r.first > 0 && r.first < 60).length,
    percentiles:'5th, median, 95th, max', firstForgeSec:span(results.map(r=>r.first)), lapSec:span(results.map(r=>r.elapsed)),
    divesPerLap:span(results.map(r=>r.attempts)), peakCoins:span(results.map(r=>r.coins)), motherlodeAttempts:span(results.map(r=>r.bosses)),
    tank:sum(results.map(r=>r.tank)), helper:sum(results.map(r=>r.helper)), failures:results.filter(r=>!r.success).slice(0,8),
    weights, grades:5, power:[min,max], groups,
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const summary = simulate(Number(process.argv[2] ?? 2000))
  mkdirSync('work',{recursive:true})
  writeFileSync('work/simulation.json',JSON.stringify(summary,null,2))
  console.log(summary)
  if (summary.cleared < .995 * summary.players || summary.forgedWithin60 < .975 * summary.players) process.exitCode = 1
}
