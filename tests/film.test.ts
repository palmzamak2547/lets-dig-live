import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { selectShots } from '../scripts/film/assemble.ts'
import { timeline, type Edit, type Take } from '../scripts/film/cut.ts'

// Measured clocks of the cuts which previously opened through dialogue.
const marks:Record<Take,Record<string,number>>={
  entry:{hit1:1.185,end:34.789},
  run:{forge:26.998, vista:54.305},
  brass:{fight:12.970,vista:17.81},
  hush:{vista:27.41},
}
const read=(k:Take)=>marks[k]
const length=(k:Take)=>({entry:34.793,run:60.627,brass:23.98,hush:33.63})[k]

test('trailer leaves a lead before the alloy and does not open on the tail of the second warning',()=>{
  const {events}=timeline(selectShots({},read),length)
  assert.ok(events[0].soundUntil>33.35)
  assert.ok(events[1].soundFrom<27.015-.25)
  assert.ok(events[2].soundFrom>14.648+.15)
  assert.ok(events[2].soundUntil>22.91+.15)
  assert.ok(events[3].soundFrom>22.97)
  assert.ok(events[3].soundUntil>31.48)
})

test('measured sound compensation preserves every picture and the duration of each cut',()=>{
  const plain=timeline(selectShots({},read),length)
  const synced=timeline(selectShots({entry:94,run:64,brass:64,hush:64},read),length)
  assert.equal(synced.duration,plain.duration)
  for(const [i,e] of synced.events.entries()){
    assert.equal(e.frames,plain.events[i].frames)
    assert.equal(e.from,plain.events[i].from)
    assert.ok(Math.abs((e.from-e.soundFrom)*1000-(i?64:94))<1e-6)
    assert.ok(Math.abs(e.soundUntil-e.soundFrom-e.len)<1e-6)
    assert.equal(synced.args.filter(v=>v===e.soundFrom.toFixed(6)).length,1)
  }
})

test('an offset cannot read before the take, extend it, or pass a non-finite seek to FFmpeg',()=>{
  const shot:Edit={source:'run',start:0,end:1}
  for(const audioDelayMs of [1,NaN,-1,201,Infinity]){
    assert.throws(()=>timeline([{...shot,audioDelayMs}],()=>1),/sound/i)
  }
})
