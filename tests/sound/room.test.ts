import test from 'node:test'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { roomBank } from '../../src/audio/room-bank.ts'

test('a first touch can play while the worker-free fallback makes the same six room channels',async()=>{
  const rendered=await roomBank()
  const hash=createHash('sha256')
  assert.deepEqual(rendered.flat().map(c=>c.length),[114240,114240,63360,63360,32640,32640])
  for(const channel of rendered.flat())hash.update(channel)
  // Generated from the previous in-gesture AudioBuffer writes at 48 kHz.
  assert.equal(hash.digest('hex'),'6451fe313af78bde61002df7f7dc90027420d21848794e4d683479ab696df519')
})

test('a worker denied by the embed can recover the chamber returns',async t=>{
  Object.defineProperty(globalThis,'Worker',{configurable:true,value:class{constructor(){throw Error('unavailable')}}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'Worker')})
  const rendered=await roomBank()
  assert.ok(rendered.every(r=>r.every(p=>p.some(n=>Math.abs(n)>.01))))
})
