import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { Sound } from '../../src/audio/index.ts'
import { hallReplies, strikeRecipe } from '../../src/audio/score.ts'
import { ORES, type DNA } from '../../src/core/dna.ts'

const hall = {scene:'hall',time:0,air:1} as const
const pair:DNA = {version:1,form:0,seed:3,grade:1,alloy:[10,0,6,0]}
const many:DNA = {version:2,form:2,seed:17,grade:2,alloy:[4,0,2,2,0,0,2,0,0,2,2,2]}

function replace(t:TestContext,name:string,value:unknown) {
  const old=Object.getOwnPropertyDescriptor(globalThis,name)
  Object.defineProperty(globalThis,name,{configurable:true,value})
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,name,old)
    else Reflect.deleteProperty(globalThis,name)
  })
}

function timeline(t:TestContext){
  let now=0
  t.mock.method(performance,'now',()=>now)
  t.mock.timers.enable({apis:['setTimeout']})
  return async (ms:number)=>{
    now+=ms
    t.mock.timers.tick(ms)
    await setImmediate()
  }
}

async function native(t:TestContext,mode:'normal'|'blocked'|'unsupported'|'direct'|'camp'='normal',wait?:Promise<void>){
  const tick=timeline(t)
  const plays:{id:string;loop:boolean;at:number}[]=[]
  const muted:string[]=[]
  const requested:string[]=[]
  class Element extends EventTarget {
    src=''
    paused=true
    muted=false
    loop=false
    canPlayType(type:string){return mode==='direct'&&type.startsWith('audio/ogg')?'':'probably'}
    play(){
      if(mode==='blocked')return Promise.reject(new DOMException('denied','NotAllowedError'))
      if(mode==='unsupported')return Promise.reject(new DOMException('no device','NotSupportedError'))
      plays.push({id:mode==='direct'?this.src:this.src.slice(5),loop:this.loop,at:performance.now()})
      if(this.muted)muted.push(this.src.slice(5))
      this.paused=false
      this.dispatchEvent(new Event('playing'))
      return Promise.resolve()
    }
    pause(){this.paused=true}
    removeAttribute(){}
    load(){}
  }
  replace(t,'Audio',Element)
  replace(t,'AudioContext',undefined)
  if(mode==='unsupported')replace(t,'__COLD_HIT__',btoa('\0'.repeat(12000)))
  t.mock.method(URL,'createObjectURL',(blob:Blob)=>'blob:'+blob.type.slice(6))
  t.mock.method(URL,'revokeObjectURL',()=>{})
  if(mode==='direct')replace(t,'location',{hostname:'test.workers.dev',origin:'https://test.workers.dev'})
  const suffix=mode==='direct'?'.0123456789abcdef.flac':'.ogg'
  const beds=mode==='camp'?['surfaceBed','foundry']:[]
  const assets=['hammer','ping','beat',...beds,...ORES.map((_,i)=>'ore'+i)].map(id=>({id,url:'/audio/'+id+suffix}))
  t.mock.method(globalThis,'fetch',async (url:string)=>{
    if(url==='/audio/manifest.json')return Response.json({assets})
    const file=assets.find(a=>a.url===url.replace('/bank/','/audio/'))
    assert.ok(file)
    requested.push(file.id)
    if(file.id==='ore0'&&wait)await wait
    return new Response(file.id,{headers:{'content-type':'audio/'+file.id}})
  })
  const sound=new Sound()
  await sound.preload()
  sound.unlock()
  if(mode!=='camp')sound.update(hall)
  return {sound,tick,plays,requested,muted}
}

test('native playback releases both camp loops for the whole journal and honours mute on return',async t=>{
  const {sound,tick,plays,muted}=await native(t,'camp')
  const camp={...hall,scene:'surface' as const,time:9.6}
  sound.update(camp)
  await tick(0)
  assert.equal(sound.status.playing,2)
  for(let page=0;page<6;page++){
    sound.update({...camp,paused:'journal'})
    await tick(1000)
    assert.equal(sound.status.playing,0)
  }
  assert.equal(plays.length,2)
  sound.mute(true)
  sound.update(camp)
  await tick(0)
  assert.equal(plays.length,4)
  assert.deepEqual(muted,['surfacebed','foundry'])
  sound.dispose()
})

test('native playback uses a separate click for each fast forge beat',async t=>{
  const {sound,tick,plays}=await native(t)
  for(let ms=0;ms<=1300;ms+=20){
    sound.update({scene:'forge',air:1,time:ms/1000,forgeBeat:.48,forgeStart:.24,working:false})
    await tick(20)
  }
  assert.deepEqual(plays.filter(p=>p.id==='beat').map(p=>p.at),[260,740,1220])
  sound.dispose()
})

test('a native player changes regions, leaves room for the ping and sings the haul only once',async t=>{
  const {sound,tick,plays,muted}=await native(t)
  const mine={...hall,scene:'mine' as const}
  sound.volume('music',0)
  sound.update(mine)
  await tick(0)
  sound.volume('music',1)
  sound.update({...mine,depth:7,time:2.4})
  await tick(0)
  sound.update({...mine,depth:7,time:3.3,listening:true})
  await tick(0)
  assert.deepEqual(plays.map(p=>p.id),['ore0','ore5'])
  assert.deepEqual(muted,['ore0'])
  const lift={...hall,scene:'surface' as const,ascending:true,homeSong:true,bag:[1,1,1],time:3.5}
  sound.update(lift)
  sound.fx('return')
  await tick(0)
  for(let ms=10;ms<=1300;ms+=10){
    sound.update({...lift,time:lift.time+ms/1000})
    await tick(10)
  }
  assert.deepEqual(plays.slice(2).map(p=>p.id),['ore0','ore1','ore2','ore0','ore1','ore2','ore0'])
  sound.dispose()
})

test('a native player without Vorbis uses the direct immutable bank and preserves the note order',async t=>{
  const {sound,tick,plays}=await native(t,'direct')
  sound.listen(pair)
  await tick(0)
  await tick(900)
  await tick(600)
  assert.deepEqual(plays.map(p=>p.id),['hammer','ore0','ore2'].map(id=>'https://test.workers.dev/bank/'+id+'.0123456789abcdef.flac'))
  sound.dispose()
})

test('HTML playback gives each ore a single timed note and matching visible highlight',async t=>{
  const {sound,tick,plays,requested}=await native(t)
  sound.listen(pair)
  await tick(0)
  assert.ok(requested.includes('ore0')&&requested.includes('ore2'))
  await tick(899)
  assert.equal(sound.reply,-1)
  await tick(1)
  assert.equal(sound.reply,0)
  await tick(421)
  assert.equal(sound.reply,-1)
  await tick(179)
  assert.equal(sound.reply,2)
  await tick(421)
  assert.equal(sound.reply,-1)
  await tick(5000)
  assert.deepEqual(plays,[
    {id:'hammer',loop:false,at:0},
    {id:'ore0',loop:false,at:900},
    {id:'ore2',loop:false,at:1500}
  ])
  sound.dispose()
})

test('dense recipes keep every half beat and a fresh selection cancels the previous tail',async t=>{
  const {sound,tick,plays}=await native(t)
  sound.listen(pair)
  await tick(0)
  await tick(900)
  assert.equal(sound.reply,0)
  sound.listen(many)
  assert.equal(sound.reply,-1)
  await tick(0)
  await tick(600)
  assert.equal(sound.reply,-1)
  for(const tone of hallReplies(many)){
    await tick(300)
    assert.equal(sound.reply,Number(tone.id.slice(3)))
  }
  await tick(5000)
  assert.equal(sound.reply,-1)
  assert.deepEqual(plays.filter(p=>p.id.startsWith('ore')).map(p=>p.id),
    ['ore0',...hallReplies(many).map(n=>n.id)])
  sound.dispose()
})

test('a scene change, pause, suspension or disposal retires all pending HTML starts',async t=>{
  const {sound,tick,plays}=await native(t)
  for(const cancel of [
    ()=>sound.update({...hall,scene:'surface'}),()=>sound.update({...hall,paused:true}),
    ()=>{sound.hold();sound.release()},()=>sound.stopReplies(),()=>sound.dispose()
  ]){
    sound.update(hall)
    sound.unlock()
    sound.listen(pair)
    await tick(0)
    cancel()
    await tick(900)
    assert.equal(sound.reply,-1)
    await tick(600)
    assert.equal(sound.reply,-1)
    assert.equal(sound.status.playing,0)
  }
  assert.equal(plays.length,5)
  assert.ok(plays.every(item=>item.id==='hammer'))
})

test('a late native download cannot play over a different selection',async t=>{
  let release!:()=>void
  const wait=new Promise<void>(resolve=>{release=resolve})
  const {sound,tick,plays}=await native(t,'normal',wait)
  sound.listen(pair)
  await tick(900)
  assert.equal(sound.reply,0)
  sound.listen({...pair,alloy:[0,16,0,0]})
  release()
  await tick(0)
  await tick(900)
  assert.equal(sound.reply,1)
  assert.deepEqual(plays.filter(p=>p.id.startsWith('ore')).map(p=>p.id),['ore1'])
  sound.dispose()
})

for(const mode of ['blocked','unsupported'] as const)test('visible Hall beats survive '+mode+' HTML output',async t=>{
  const {sound,tick,plays}=await native(t,mode)
  sound.fx('anvil')
  sound.fx('ping')
  await tick(0)
  if(mode==='unsupported')assert.equal(sound.noOutput,true)
  sound.listen(pair)
  await tick(900)
  assert.equal(sound.reply,0)
  await tick(600)
  assert.equal(sound.reply,2)
  assert.equal(plays.length,0)
  sound.dispose()
})

test('a host with neither audio API can follow the score in silence',async t=>{
  replace(t,'Audio',undefined)
  replace(t,'AudioContext',undefined)
  const tick=timeline(t)
  const sound=new Sound()
  await sound.preload()
  sound.unlock()
  sound.update(hall)
  assert.equal(sound.noOutput,true)
  sound.listen(pair)
  await tick(900)
  assert.equal(sound.reply,0)
  await tick(600)
  assert.equal(sound.reply,2)
  sound.update({...hall,scene:'surface'})
  assert.equal(sound.reply,-1)
  sound.dispose()
})

function web(t:TestContext,missing=false){
  const tick=timeline(t)
  const sound=new Sound()
  sound.update(hall)
  const ctx={currentTime:0,state:'running'}
  const voices:{id:string;start:number;stopped:boolean}[]=[]
  const samples=new Map(strikeRecipe(pair).map(n=>[n.id,{buffer:n.id}]))
  if(missing)samples.delete('ore2')
  const lib={samples,assets:new Map(),signature:()=>undefined,prepare:()=>{},ensure:async()=>{}}
  const graph={ctx,play(id:string,_bus:string,_gain:number,_rate:number,_pan:number,delay:number){
    const voice={id,start:ctx.currentTime+delay,stopped:false,stop(){this.stopped=true}}
    voices.push(voice)
    return voice
  }}
  Object.assign(sound,{unlocked:true,unavailable:false,lib,graph})
  return {sound,ctx,voices,tick,lib}
}

test('Web Audio schedules the original strike and all replies just once on its device clock',async t=>{
  const {sound,ctx,voices,tick}=web(t)
  sound.listen(pair)
  assert.deepEqual(voices.map(v=>[v.id,v.start]),[...strikeRecipe(pair),...hallReplies(pair)].map(n=>[n.id,n.delay]))
  ctx.currentTime=.91
  assert.equal(sound.reply,0)
  ctx.currentTime=1.51
  assert.equal(sound.reply,2)
  await tick(1600)
  assert.equal(sound.reply,2)
  sound.stopReplies()
  assert.ok(voices.every(v=>v.stopped))
  assert.equal(sound.reply,-1)
})

test('missing buffers and a frozen device clock do not suppress or replay the visible notes',async t=>{
  const {sound,voices,tick}=web(t,true)
  sound.listen(pair)
  await tick(900)
  assert.equal(sound.reply,0)
  assert.ok(voices.every(v=>v.stopped))
  await tick(600)
  assert.equal(sound.reply,2)
  await tick(430)
  assert.equal(sound.reply,-1)
  sound.stopReplies()
})

test('a late Web Audio buffer follows its original beat and cannot outlive the selection',async t=>{
  const {sound,lib,ctx,voices}=web(t,true)
  let release!:()=>void
  const delayed=new Promise<void>(resolve=>{release=resolve})
  lib.ensure=async()=>{await delayed;lib.samples.set('ore2',{buffer:'ore2'})}
  sound.listen(pair)
  ctx.currentTime=.7
  release()
  await setImmediate()
  const ore=voices.filter(v=>v.id==='ore2')
  assert.equal(ore.length,1)
  assert.equal(ore[0].start,1.5)
  sound.listen({...pair,alloy:[16,0,0,0]})
  assert.equal(ore[0].stopped,true)
  lib.samples.delete('ore2')
  sound.listen(pair)
  sound.stopReplies()
  await setImmediate()
  assert.equal(voices.filter(v=>v.id==='ore2').length,1)
})

test('a gesture can resume a suspended Web Audio clock before the first reply',async t=>{
  const {sound,ctx,voices,tick}=web(t)
  ctx.state='suspended'
  sound.listen(pair)
  await tick(40)
  ctx.state='running'
  ctx.currentTime=.87
  await tick(870)
  assert.equal(sound.reply,-1)
  ctx.currentTime=.92
  await tick(50)
  assert.equal(sound.reply,0)
  assert.ok(voices.length>0&&voices.every(v=>!v.stopped))
  sound.stopReplies()
})
