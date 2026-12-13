import assert from 'node:assert/strict'
import test from 'node:test'
import { dailySeed, profileFor, profileSlot, utcDay } from '../src/core/day.ts'
import { grid } from '../src/core/mine.ts'
import { DigGame } from '../src/core/game.ts'

test('UTC rollover is 07:00 Bangkok and differs across valid days',()=>{
  const before=Date.parse('2026-12-14T06:59:59.999+07:00')
  assert.equal(utcDay(before),'2026-12-13')
  assert.equal(utcDay(before+1),'2026-12-14')
  assert.equal(utcDay(Date.parse('2026-12-13T19:00-05:00')),'2026-12-14')
  assert.throws(()=>dailySeed('2025-02-29'))
  assert.throws(()=>dailySeed('tomorrow'))
  assert.equal(new Set(Array.from({length:731},(_,n)=>dailySeed(utcDay(before+86_400_000*n)))).size,731)
})

test('identical terrain and geode seed, independent tool identity, and no shared stash',()=>{
  const date='2026-12-14',next='2026-12-15'
  const a=profileFor(null,date,736),b=profileFor(null,date,9011)
  assert.equal(a.seed,b.seed)
  assert.deepEqual(grid(a),grid(b))
  assert.notDeepEqual(grid(a),grid(profileFor(null,next,736)))
  for(const p of [a,b])p.stock[0]=4
  const games=[a,b].map(p=>{
    const g=new DigGame(p)
    g.phaseTo('camp');g.forge()
    return g
  })
  assert.notEqual(games[0].dna(4).seed,games[1].dna(4).seed)
  a.coins=51
  assert.equal(b.coins,0)
  assert.deepEqual(profileFor(JSON.stringify(a),date,92),a)
  assert.equal(profileFor(JSON.stringify(a),next,92).coins,0)
  assert.equal(profileFor('???',date,17).nonce,17)
  assert.equal(profileFor(null,'',17).seed,17)
  assert.equal(profileSlot(false,''),'letsdig.story.v1')
  assert.equal(profileSlot(true,date),'letsdig.stage.v1')
  assert.notEqual(profileSlot(false,date),profileSlot(false,next))
})
