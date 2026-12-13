import test from 'node:test'
import assert from 'node:assert/strict'
import { ORES } from '../src/core/dna.ts'
import { PitchMeter, IN_TUNE, canPump, pitchError } from '../src/core/hum.ts'
import { BEAT, scoreFor, REPLY_AT, tapScore } from '../src/core/beat.ts'

const meter=new PitchMeter()
function sung(hz:number,rate=48000,gain=.11){
  return Float32Array.from({length:4096},(_,i)=>{
    const a=i*hz*2*Math.PI/rate
    return .01+gain*(Math.sin(a)+.68*Math.sin(2*a)+.31*Math.sin(3*a)+.09*Math.sin(5*a))
  })
}
test('the twelve minerals accept a human octave and reject an adjacent semitone',()=>{
  for (const o of ORES) for (const rate of [44100,48000,96000]) for (const mult of [.5,1,1.5]){
    const hz=o.frequency*mult
    const f=meter.read(sung(hz,rate),rate)
    assert.ok(f>0 && Math.abs(1200*Math.log2(f/hz))<2,o.note+' '+f)
    assert.equal(Math.abs(pitchError(f,o.frequency))<IN_TUNE,mult!==1.5)
    assert.ok(Math.abs(pitchError(f,hz*2**(1/12)))>IN_TUNE)
  }
  assert.ok(Math.abs(pitchError(131.9,261.626))<IN_TUNE)
})
test('gate quiet, DC, random noise, incomplete and invalid input',()=>{
  assert.equal(meter.read(new Float32Array(4096).fill(.74),48000),0)
  assert.equal(meter.read(sung(220,48000,.002),48000),0)
  assert.equal(meter.read(sung(220).slice(0,32),48000),0)
  assert.equal(meter.read(sung(220),0),0)
  let z=7037
  const noise=Float32Array.from({length:4096},()=>((z=Math.imul(z,16807)>>>0)/4294967296-.5)*.1)
  assert.equal(meter.read(noise,48000),0)
  assert.equal(meter.read(sung(50),48000),0)
})
test('humming requires a held pitch and a live fire beat, never an answer',()=>{
  const s=scoreFor([2,1],10)
  for (const i of [0,1,2,3]) {
    const t=s.start+i*BEAT+.096
    assert.equal(canPump(s,t,.096,.07),false)
    assert.equal(canPump(s,t,0,.4),false)
    assert.equal(canPump(s,t,.096,.4),true)
    assert.equal(tapScore(s,t,.096),i)
    assert.equal(canPump(s,t,.096,.4),false)
  }
  for(const x of s.pattern)assert.equal(canPump(s,s.start+(REPLY_AT+x)*BEAT,0,1),false)
  assert.deepEqual(s.results,[2,2,2,2,-1,-1,-1])
})
