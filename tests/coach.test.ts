import assert from 'node:assert/strict'
import test from 'node:test'
import { BEAT, onBeat } from '../src/core/beat.ts'
import { practiceHit } from '../src/ui/coach.ts'

test('practice explains both sides of a beat and limits a light to one tap',()=>{
  assert.equal(practiceHit(BEAT-.2,.12,-1),'early')
  assert.equal(practiceHit(BEAT+.2,.12,-1),'late')
  assert.equal(practiceHit(BEAT-.12,.12,-1),'hit')
  assert.equal(practiceHit(BEAT+.12,.12,1),'again')
  assert.equal(practiceHit(BEAT*2,.12,1),'hit')
})

test('every practice signal matches the equipped mining window',()=>{
  for(const width of [.109,.12,.14,.184]){
    for(let ms=300;ms<2400;ms++){
      const time=ms/1000
      assert.equal(practiceHit(time,width,-1)==='hit',onBeat(time,width))
    }
  }
})
