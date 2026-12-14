import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Contact, DRIVE } from '../src/core/contact.ts'
import type { GameEvent } from '../src/core/game.ts'
const hit:GameEvent={type:'fx',id:'rock',power:1,pan:0}
const impact:GameEvent={type:'impact',x:1,y:1,ore:0,resonance:false,broke:true,amount:2}
test('sound, hit stop and the broken stone land together at the end of the downswing',()=>{
  const impactFrame=new Contact(),received:GameEvent[]=[]
  const send=(e:GameEvent)=>received.push(e)
  for(const e of [hit,impact])if(!impactFrame.capture(e,1))send(e)
  impactFrame.land(1,send)
  assert.deepEqual(received,[])
  assert.ok(DRIVE<=.033)
  impactFrame.land(1+DRIVE,send)
  impactFrame.land(1.6,send)
  assert.deepEqual(received,[hit,impact])
})
test('hand-off to another run cannot play an old impact, while sonar is immediate',()=>{
  const impactFrame=new Contact()
  assert.equal(impactFrame.capture({type:'fx',id:'ping',power:1,pan:0},1),false)
  assert.equal(impactFrame.capture(hit,1),true)
  impactFrame.clear()
  impactFrame.land(1.5,()=>assert.fail('Stale contact'))
})
