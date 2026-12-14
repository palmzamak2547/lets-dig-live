import { strict as assert } from 'node:assert'
import { test, type TestContext } from 'node:test'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { Sound } from '../../src/audio/index.ts'
import { Graph } from '../../src/audio/graph.ts'
import { Library } from '../../src/audio/library.ts'
import { firstWordId, type DNA } from '../../src/core/dna.ts'

const bank = JSON.parse(readFileSync('public/audio/manifest.json','utf8'))
const files = new Map(Object.values<{url:string,id:string}>(bank.assets).map(a => [a.url,a.id]))

/** Inspect Web Audio routing and requested buffers without a browser or audio device. */
class Param {
  value = 1
  setTargetAtTime(value:number) { this.value = value }
  setValueAtTime(value:number) { this.value = value }
  linearRampToValueAtTime(value:number) { this.value = value }
  exponentialRampToValueAtTime(value:number) { this.value = value }
  cancelScheduledValues() {}
}
class Node {
  channelCount = 2
  channelCountMode = 'max'
  gain = new Param()
  Q = new Param()
  frequency = new Param()
  threshold = new Param()
  attack = new Param()
  knee = new Param()
  ratio = new Param()
  release = new Param()
  detune = new Param()
  pan = new Param()
  playbackRate = new Param()
  buffer?:{id:string}
  stopped = false
  started = 0
  destinations:Node[] = []
  connect(n:Node) { this.destinations.push(n);return n }
  disconnect() {}
  stop() { this.stopped = true }
  start(time:number) { this.started=time }
  getFloatTimeDomainData() {}
}
class Context {
  currentTime = 1
  sampleRate = 500
  destination = new Node()
  sources: Node[] = []
  createBufferSource() { const n=new Node();this.sources.push(n);return n }
  createAnalyser() { return new Node() }
  createGain() { return new Node() }
  filters: Node[] = []
  createBiquadFilter() { const n=new Node();this.filters.push(n);return n }
  createDynamicsCompressor() { return new Node() }
  createWaveShaper() { return new Node() }
  createStereoPanner() { return new Node() }
  createConvolver() { return new Node() }
  createBuffer(_channels:number,length:number) { return {getChannelData:()=>new Float32Array(length)} }
  async decodeAudioData(bytes:ArrayBuffer) { return {id:new TextDecoder().decode(bytes),duration:3.7} }
  async close() {}
}
function prepare(t:TestContext, wait?: (id:string)=>Promise<void>) {
  const requests:string[]=[]
  for(const name of ['AudioContext','OfflineAudioContext']){
    const descriptor = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:Context,configurable:true})
    t.after(()=>{
      if(descriptor) Object.defineProperty(globalThis,name,descriptor)
      else Reflect.deleteProperty(globalThis,name)
    })
  }
  t.mock.method(globalThis,'fetch', async (route:string) => {
    const id = files.get(route) ?? route
    requests.push(id)
    await wait?.(id)
    if(route==='/audio/manifest.json')return Response.json(bank)
    if(files.has(route))return new Response(id)
    throw Error('Unexpected route ' + route)
  })
  return requests
}
function gate() {
  let resolve!: () => void
  const promise=new Promise<void>(ok=>{resolve=ok})
  return { resolve,promise }
}
const scene = {scene:'cold', air:1, time:0} as const

test('boarding replaces queued low-air effects with one musical answer',async t=>{
  prepare(t)
  const sound=new Sound()
  await sound.preload(true)
  sound.unlock()
  const ctx=sound.inputContext as unknown as Context
  sound.update({...scene,scene:'mine',air:.07,time:.54})
  const alarms=ctx.sources.filter(n=>n.buffer?.id==='low'&&n.started>ctx.currentTime)
  assert.equal(alarms.length,2)
  ctx.currentTime+=.01
  const lift={...scene,scene:'surface' as const,ascending:true,homeSong:true,bag:[1,1,1],time:.55}
  sound.update(lift)
  assert.ok(alarms.every(n=>n.stopped))
  const first=ctx.sources.length
  sound.fx('return')
  ctx.currentTime+=.03
  sound.update({...lift,time:.58})
  assert.deepEqual(ctx.sources.slice(first).map(n=>n.buffer?.id),
    ['whoosh','ore0','ore1','ore2','ore0','ore1','ore2','ore0'])
  sound.dispose()
})

test('opening the journal cuts the bank reply and restarting camp plays each bed once',async t=>{
  prepare(t)
  const sound=new Sound()
  await sound.preload(true)
  sound.unlock()
  const ctx=sound.inputContext as unknown as Context
  const camp={...scene,scene:'surface' as const,time:9.6}
  sound.update(camp)
  sound.bank({count:27,bonus:2,lost:false})
  sound.say('bank')
  assert.ok(sound.voiceRemaining>0)
  const initial=ctx.sources.length
  const book={...camp,paused:'journal' as const}
  for(let tick=0;tick<180;tick++){
    ctx.currentTime+=1/60
    sound.update(book)
  }
  assert.equal(ctx.sources.length-initial,0,'no new loops while the game clock is frozen')
  assert.ok(ctx.sources.every(s=>s.stopped))
  assert.equal(sound.voiceRemaining,0)
  assert.equal(sound.status.playing,0)
  for(let tick=0;tick<60;tick++){
    ctx.currentTime+=1/60
    sound.update({...camp,time:camp.time+tick/60})
  }
  assert.deepEqual(ctx.sources.slice(initial).map(n=>n.buffer?.id),['surfaceBed','foundry'])
  sound.mute(true)
  sound.update({...book,time:camp.time+1})
  assert.equal(sound.status.playing,0)
  sound.update({...camp,time:camp.time+1})
  assert.equal(sound.status.muted,true)
  assert.equal(sound.status.playing,2)
  sound.dispose()
})

test('the preview, new count-in and mine each schedule on their own grid',async t=>{
  prepare(t)
  const audio=new Sound()
  await audio.preload(true)
  audio.unlock()
  const ctx=audio.inputContext as unknown as Context
  const forge={scene:'forge',air:1,forgeBeat:.48} as const
  const clicks=()=>ctx.sources.filter(n=>n.buffer?.id==='beat'&&!n.stopped).map(n=>Math.round((n.started-1)*1000))
  for(let ms=0;ms<=1850;ms+=10){
    const time=ms/1000
    ctx.currentTime=1+time
    audio.update({...forge,time,forgeStart:time<.65?.24:1.92,working:time>=.65})
  }
  assert.deepEqual(clicks(),[240,960,1440,1920])
  for(let ms=1860;ms<=3010;ms+=10){
    const time=ms/1000
    ctx.currentTime=1+time
    audio.update({scene:'mine',air:1,time})
  }
  assert.deepEqual(clicks(),[240,960,1440,2400,3000])
  audio.dispose()
})

test('a locale change leaves the current line and its clock alone, then changes the next dispatch', async t=>{
  prepare(t)
  const audio=new Sound({lang:'th'})
  await audio.preload()
  audio.unlock()
  const ctx=audio.inputContext as unknown as Context
  audio.say('open')
  const active=ctx.sources[0]
  ctx.currentTime+=1
  const remaining=audio.voiceRemaining
  audio.update({...scene,lang:'en'})
  assert.equal(active.stopped,false)
  assert.equal(audio.voiceRemaining,remaining)
  assert.equal(ctx.sources.length,1)
  audio.say('meet')
  assert.equal(ctx.sources[1].buffer?.id,'voice.meet.en')
  audio.dispose()
})

test('normal starts with a playable subset, promotes missing cues once and can upgrade to Stage', async t=>{
  const requests=prepare(t)
  const lib=new Library()
  await lib.preload(false,'en')
  const initial=lib.samples.size
  assert.ok(initial>10 && initial<lib.assets.size/2)
  for (const id of ['anvil','hammer','beat','bass','voice.open.en','voice.meet.en','mineBed','ore3']) assert.ok(lib.samples.has(id),id)
  assert.ok(!lib.samples.has('hushBossBed'))
  await Promise.all([lib.ensure('hushBossBed'),lib.ensure('hushBossBed')])
  assert.equal(requests.filter(s=>s==='hushBossBed').length,1)
  await lib.preload(true,'th')
  assert.equal(lib.samples.size,lib.assets.size)
  assert.equal(new Set(requests).size,requests.length)
  assert.deepEqual(lib.issues,[])
})

test('a cold press waits only for initial hits, then plays once while a later room is pending', async t=>{
  const wait=gate()
  const requests=prepare(t, async id=>{ if(id==='mineBed')await wait.promise })
  const audio=new Sound()
  const bank=audio.preload()
  audio.unlock()
  audio.fx('anvil')
  const ctx=audio.inputContext as unknown as Context
  await audio.first
  await setImmediate()
  assert.equal(requests.filter(s=>s==='anvil').length,1)
  assert.ok(ctx.sources.some(n=>n.buffer?.id==='anvil'))
  const count=ctx.sources.length
  wait.resolve()
  await bank
  assert.equal(ctx.sources.length,count)
  audio.dispose()
})

test('four taps queued during a slow cold fetch still sound separately on the running device clock',async t=>{
  const wait=gate()
  prepare(t,async id=>{if(id==='/audio/manifest.json')await wait.promise})
  const audio=new Sound()
  const initial=audio.preload(false)
  audio.unlock()
  const ctx=audio.inputContext as unknown as Context
  for(let i=0;i<4;i++){
    audio.fx('anvil')
    ctx.currentTime+=.19
  }
  assert.equal(ctx.sources.length,0)
  wait.resolve()
  await initial
  const attacks=ctx.sources.filter(n=>n.buffer?.id==='beat').map(n=>n.started)
  assert.equal(attacks.length,4)
  for(let i=1;i<attacks.length;i++)assert.ok(attacks[i]-attacks[i-1]>.1)
  audio.dispose()
})

test('a deferred line keeps its requested language, a new utterance invalidates stale work', async t=>{
  const wait=gate()
  let block=false
  prepare(t,async id=>{if(block && (id==='voice.last.th'||id==='voice.below.en'))await wait.promise})
  const audio=new Sound()
  await audio.preload(false)
  block=true
  audio.unlock()
  const ctx=audio.inputContext as unknown as Context
  audio.say('last')
  audio.update({...scene,lang:'en'})
  assert.equal(ctx.sources.length,0)
  wait.resolve()
  await setImmediate()
  assert.equal(ctx.sources[0].buffer?.id,'voice.last.th')
  audio.say('below')
  audio.say('open')
  await setImmediate()
  assert.equal(ctx.sources.at(-1)?.buffer?.id,'voice.open.en')
  assert.ok(!ctx.sources.some(n=>n.buffer?.id==='voice.below.en'))
  audio.dispose()
})

test('bank ends the air call and does not cut the next line',async t=>{
  prepare(t)
  const audio = new Sound()
  await audio.preload()
  audio.unlock()
  const ctx=audio.inputContext as unknown as Context
  audio.say('low')
  audio.bank({lost:false,count:5,bonus:2})
  assert.equal(ctx.sources[0].stopped,true)
  assert.equal(audio.voiceRemaining,0)
  assert.ok(ctx.sources.length>1)
  audio.say('bank')
  audio.bank({lost:false,count:1,bonus:0})
  assert.ok(audio.voiceRemaining>0)
  audio.dispose()
})

test('the pick voice scheduled before a locale change keeps the original language',async t=>{
  prepare(t)
  const audio=new Sound()
  await audio.preload()
  audio.unlock()
  const ctx=audio.inputContext as unknown as Context
  const dna:DNA={alloy:[4,12,0,0],form:0,seed:13,version:1,grade:3}
  audio.birth(dna)
  audio.update({...scene,scene:'birth',lang:'en'})
  await new Promise(ok=>setTimeout(ok,510))
  const voice=ctx.sources.find(n=>n.buffer?.id.startsWith('voice.'))
  assert.equal(voice?.buffer?.id,'voice.'+firstWordId(dna)+'.th')
  audio.dispose()
})

test('a pause silences the scene while the settings controls still respect mute, no air and the limiter',()=>{
  const mock=new Context()
  const graph=new Graph(mock as unknown as AudioContext)
  const path=(node:Node):number=>{
    if(node===mock.destination)return 1
    return node.gain.value * Math.max(0,...node.destinations.map(path))
  }
  const level=(bus:'interface'|'effects'|'voice')=>path(graph.buses[bus] as unknown as Node)
  graph.mix({...scene,paused:true},false,false,1)
  assert.equal(level('effects'),0)
  assert.equal(level('voice'),0)
  assert.ok(level('interface')>0 && level('interface')<=.56)
  graph.mix({...scene,paused:true,air:0},false,false,1)
  assert.equal(level('interface'),0)
  graph.mute(true)
  graph.mix({...scene,paused:true},false,false,1)
  assert.equal(level('interface'),0)
  graph.dispose()
})

test('persistent filters hold stereo while shaped mono clips keep their layout before the panner', () => {
  const mock = new Context()
  const graph = new Graph(mock as unknown as AudioContext)
  try {
    assert.equal(mock.filters.length,5)
    assert.ok(mock.filters.every(n=>n.channelCount===2&&n.channelCountMode==='explicit'))
    graph.play({duration:1,numberOfChannels:1} as AudioBuffer,'effects',.2,1,.3,0,false,0,{lowpass:3100})
    graph.play({duration:1,numberOfChannels:2} as AudioBuffer,'effects',.2,1,0,0,false,0,{highpass:95})
    assert.deepEqual(mock.filters.slice(5).map(n=>[n.channelCountMode,n.channelCount]),[['explicit',1],['explicit',2]])
  } finally { graph.dispose() }
})
