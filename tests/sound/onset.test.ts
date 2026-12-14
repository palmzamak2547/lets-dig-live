import assert from 'node:assert/strict'
import test from 'node:test'
import { strikePack } from '../../scripts/strike-pack.ts'
import { openingBuffers } from '../../src/audio/onset.ts'

test('the immediate strike decodes into two smooth, non-silent, bounded clips',()=>{
  const input=strikePack()
  const ctx={createBuffer:(channels:number,n:number,hz:number)=>{
    assert.equal(hz,24_000)
    assert.equal(channels,1)
    const buf=new Float32Array(n)
    return {getChannelData:()=>buf}
  }} as unknown as BaseAudioContext
  const result=openingBuffers(ctx,input)
  assert.ok(result)
  assert.equal(openingBuffers(ctx,''),undefined)
  for(const [clip,n] of [[result.face,8400],[result.foot,3600]] as const){
    const a=clip.getChannelData(0)
    assert.equal(a.length,n)
    assert.equal(a[0],0)
    assert.equal(a.at(-1),0)
    const peak=Math.max(...a.map(Math.abs))
    assert.ok(peak>.19&&peak<=1)
    const start=a.slice(0,360)
    const tail=a.slice(-360)
    const power=(x:Float32Array)=>x.reduce((n,s)=>n+s*s,0)
    assert.ok(power(start)>power(tail)*200)
    assert.ok(power(start)>.02)
  }
})
