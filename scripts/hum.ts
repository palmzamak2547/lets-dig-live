import assert from 'node:assert/strict'
import { player } from './player.ts'
import { ORES } from '../src/core/dna.ts'
import { BEAT } from '../src/core/beat.ts'

declare global {
  interface Window {
    micTest:{mode:string;asked:number;tracks:MediaStreamTrack[];tone?:OscillatorNode;approve?:()=>void}
  }
}
const phone=process.argv.includes('--phone')
const p=await player('hum'+(phone?'-phone':''),phone?{touch:true,width:360,height:640}:{width:1280,height:720})
const {page,open,capture,click,key,phase,state,wait}=p
const live=()=>page.evaluate(()=>window.micTest.tracks.filter(t=>t.readyState==='live').length)
const mode=(m:string)=>page.evaluate(m=>{window.micTest.mode=m},m)
const beat=(n:number)=>page.waitForFunction(target=>{
  const s=window.__dig.view()
  return s.time-s.heat.start>=target
},BEAT*n)
const snap=async(id:string)=>assert.deepEqual(await capture(id,120),[])
const setTone=(n:number)=>page.evaluate(hz=>{window.micTest.tone!.frequency.value=hz},n)
let ok=false
try{
  // Replace the boundary before visiting the game. No microphone access or
  // Chrome permission flags, including on an unexpected automatic request.
  await page.addInitScript(()=>{
    const m:Window['micTest']={asked:0,tracks:[],mode:'deny'}
    window.micTest=m
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{async value(){
      ++m.asked
      if(m.mode==='deny')throw new DOMException('Refused','NotAllowedError')
      if(m.mode==='delay')await new Promise<void>(resolve=>{m.approve=resolve})
      const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination()
      const source=ctx.createOscillator(),volume=ctx.createGain()
      source.frequency.value=293.665
      volume.gain.value=.19
      source.connect(volume).connect(dest)
      source.start()
      await ctx.resume()
      m.tone=source
      m.tracks.push(dest.stream.getAudioTracks()[0])
      return dest.stream
    }})
  })
  await open(phone?'th':'en')
  await key('7',650)
  await phase('forge')
  assert.equal(await page.evaluate(()=>window.micTest.asked),0)
  await click('hum')
  await wait(100)
  assert.equal(await page.evaluate(()=>window.micTest.asked),1)
  assert.equal(await live(),0)
  assert.ok(await page.locator('#announcement').innerText())
  await mode('delay')
  await key('v',150)
  await key('Escape')
  await phase('camp')
  await page.evaluate(()=>window.micTest.approve!())
  await page.waitForFunction(()=>window.micTest.tracks.length===1)
  await wait(100)
  assert.equal(await live(),0,'late grant stopped')
  await mode('audio')
  await key('7',680)
  await click('hum')
  await wait(800)
  assert.equal(await live(),1)
  await snap('01-high')
  await click('fire')
  await phase('fire')
  await beat(.38)
  assert.ok((await state()).heat.results[0]<1,'D must not pump C')
  await setTone(ORES[0].frequency/2)
  await page.waitForSelector('#hum[data-match=true]')
  await snap('02-in-tune')
  await beat(3.7)
  assert.equal(await live(),0,'off before reply')
  assert.deepEqual((await state()).heat.results.slice(0,4),[0,2,2,2])
  await key('7',610)
  await key('v',500)
  assert.equal(await live(),1)
  await key('/')
  assert.equal(await live(),0,'settings releases mic')
  await key('Escape',290)
  await key('v',440)
  await setTone(ORES[0].frequency/2)
  await page.waitForSelector('#hum[data-match=true]')
  await snap('03-ready')
  await key('l',110)
  await click('fire')
  await phase('fire')
  await beat(.43)
  await snap('04-armed')
  await beat(4)
  assert.equal(await live(),0)
  await beat(14.7)
  assert.deepEqual((await state()).heat.results,[2,2,2,2,0,0,0])
  await phase('birth')
  await key('7',760)
  await snap('05-quick')
  await key('v',490)
  await click('fire')
  await page.locator('#hum.meter').waitFor()
  await click('hum')
  assert.equal(await live(),0,'off during fire')
  assert.equal(await page.locator('#fire-cue').isVisible(),true)
  ok=true
  console.log('Chrome synthetic mic passed denial, late grant, octave, pitch rejection, manual stop, pause and automatic release before hammer replies.')
}finally{await p.close(ok)}
