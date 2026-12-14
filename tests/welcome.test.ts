import test from 'node:test'
import assert from 'node:assert/strict'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { returning } from '../src/ui/returning.ts'

test('Echo never promises a full bag after a collapse, even after closing a tab',()=>{
  const game=new DigGame(fresh(19))
  game.phaseTo('camp')
  game.p.history.unshift({floor:3,lost:true,count:1,bonus:0,seconds:65,assisted:false})
  const words=returning(game,15000)
  assert.doesNotMatch(words.th,/อยู่ครบ/)
  assert.match(words.th,/ชั้น 3/)
  assert.doesNotMatch(words.en,/your gear/i)
  assert.match(words.en,/floor 3/)
})

test('the return plate reads air in full with natural English singulars',()=>{
  const game=new DigGame(fresh(29))
  game.phaseTo('mine')
  game.air=.7
  const words=returning(game,60_000)
  assert.match(words.en,/1 minute\b/)
  assert.match(words.en,/1 unit of air/)
  assert.match(words.th,/1 นาที/)
  assert.match(words.th,/1 หน่วย/)
  game.air=1.3
  assert.match(returning(game,172_800_000).en,/2 days.*2 units of air/)
})
