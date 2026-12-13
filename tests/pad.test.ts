import test from 'node:test'
import assert from 'node:assert/strict'
import { PadReader, type Control } from '../src/input/pad.ts'

function input(){
  const pad=new PadReader(),sent:Control[]=[]
  const poll=(t:number,down:number[]=[],x=0,y=0)=>{
    const buttons=Array.from({length:17},(_,i)=>({pressed:down.includes(i),value:0}))
    pad.read({buttons,axes:[x,y]},t,c=>sent.push(c))
  }
  return {poll,sent,pad}
}

test('stick dead zone, hysteresis and repeat keep noisy analogue input predictable',()=>{
  const {poll,sent}=input()
  poll(1,[],.51,.04)
  poll(2,[],.59,.4)
  poll(90,[],.44,.04)
  poll(329,[],.43,.1)
  poll(350,[],.07,.15)
  poll(380,[],.14,-.8)
  poll(399,[],.11,.88)
  assert.deepEqual(sent,['right','right','up','down'])
})

test('D-pad overrides stick. Face buttons, triggers and chords produce one edge without leaking through to the next scene',()=>{
  const {poll,sent,pad}=input()
  poll(0,[14],.9)
  poll(30,[0,1,14])
  poll(180,[0,14])
  poll(240,[])
  poll(260,[0])
  poll(3250,[0])
  poll(3600,[3])
  poll(3700,[7])
  poll(3900,[7])
  poll(4180,[6,7])
  assert.deepEqual(sent,['left','confirm','confirm','ascend','strike','ping'])
  pad.reset()
  poll(4200,[7])
  assert.equal(sent.at(-1),'strike')
})

test('bumper, language, pause, companion and mute bindings can be used without keyboard codes',()=>{
  const {poll,sent}=input()
  for(const i of [4,5,8,9,10,11])poll(i*100,[i])
  assert.deepEqual(sent,['prev','next','language','pause','radio','mute'])
})
