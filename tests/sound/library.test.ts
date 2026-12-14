import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Library } from '../../src/audio/library.ts'
import { firstWordId, firstWords, type DNA } from '../../src/core/dna.ts'
import { recordedRemark } from '../../src/audio/facts.ts'
import { LINES, spiritLines, usesBronzeVoice } from '../../src/core/lines.ts'
import { levelSpeech } from '../../scripts/sound/local.ts'

const dna: DNA = { alloy:[12,1,0,3], seed:87, grade:4, version:1, form:0 }

/** No provider keys or external network. The browser sees only loopback-relative routes. */
test('cache-only replay cannot mint audio and late birth clips upgrade a deterministic sound once', async t => {
  const oldContext = Object.getOwnPropertyDescriptor(globalThis, 'OfflineAudioContext')
  const oldLocation = Object.getOwnPropertyDescriptor(globalThis, 'location')
  const oldFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = oldFetch
    if (oldContext) Object.defineProperty(globalThis,'OfflineAudioContext',oldContext)
    else Reflect.deleteProperty(globalThis,'OfflineAudioContext')
    if (oldLocation) Object.defineProperty(globalThis,'location',oldLocation)
    else Reflect.deleteProperty(globalThis,'location')
  })
  Object.defineProperty(globalThis,'location',{value:{hostname:'127.0.0.1'},configurable:true})
  Object.defineProperty(globalThis,'OfflineAudioContext',{configurable:true,value:class {
    decodeAudioData() { return Promise.resolve({duration:1}) }
  }})
  const calls: string[] = []
  let finish!: (value: Response) => void
  const later = new Promise<Response>(resolve => { finish = resolve })
  globalThis.fetch = async url => {
    const route = String(url)
    calls.push(route)
    if (route === '/api/audio/status') return Response.json({enabled:true})
    if (route === '/api/audio/replay') return Response.json({fallback:true})
    if (route === '/api/local-voice/play') return new Response('local-voice')
    if (route === '/api/audio/birth') return later
    if (route.startsWith('/api/audio/clip/')) return new Response('cached-clip')
    throw new Error('Unrecognised route ' + route)
  }
  const lib = new Library()
  await lib.checkProvider()
  lib.prepare(dna,'th','replay',false)
  lib.prepare(dna,'th','replay',false)
  await setImmediate()
  assert.deepEqual(calls,['/api/audio/status','/api/audio/replay'])
  assert.equal(lib.signature(dna),undefined)
  lib.prepare(dna,'th','birth',true)
  lib.prepare({ ...dna },'th','birth',true)
  await setImmediate()
  assert.equal(calls.filter(s => s === '/api/audio/birth').length,1)
  assert.equal(lib.spirit(dna,'th')?.origin,'local')
  assert.equal(lib.signature(dna),undefined)
  finish(Response.json({fallback:false,signature:'/api/audio/clip/one.mp3',voice:'/api/audio/clip/two.mp3'}))
  await setImmediate()
  assert.equal(lib.signature(dna)?.origin,'live')
  assert.equal(lib.spirit(dna,'th')?.origin,'live')
  assert.equal(lib.spirit(dna,'en'),undefined)
  const count = calls.length
  lib.prepare(dna,'th','birth',true)
  await setImmediate()
  assert.equal(calls.length,count)
  const stage = new Library()
  const baked = { origin: 'baked' as const, buffer: { duration: 1 } as AudioBuffer }
  stage.samples.set('voice.'+firstWordId(dna)+'.th',baked)
  stage.samples.set('voice.rich.th',baked)
  stage.prepare(dna,'th','local',true)
  assert.equal(stage.spirit(dna,'th'),baked)
  await stage.remark({kind:'haul',coins:44,floor:1,collapsed:false},'th',false)
  await setImmediate()
  assert.equal(calls.length,count,'an offline performance should not load the OS voice')
  const unavailable = new Library()
  unavailable.prepare(dna,'en','birth',true)
  const facts = {kind:'memory' as const, floor:4, coins:28, collapsed:false}
  assert.equal((await unavailable.remark(facts,'en',false))?.origin,'local')
  assert.equal(calls.filter(s => s === '/api/audio/birth').length,1)
  assert.equal(calls.filter(s => s === '/api/audio/echo').length,0)
  assert.ok(calls.every(url => url.startsWith('/api/')))

  // A stored v1 signature must never be reused for a v2 tool or language.
  const deep: DNA = { ...dna, version:2, alloy:[0,0,0,0,0,0,0,0,0,0,12,4] }
  const before = calls.length
  const spirit = new Set<unknown>()
  for (let form = 0; form < 3; form++) {
    const item = { ...deep, form }
    for (const lang of ['en','th'] as const) {
      assert.equal(lib.spirit(item,lang), undefined)
      lib.prepare(item,lang,'local',true)
      lib.prepare({ ...item },lang,'local',true)
      await setImmediate()
      const clip = lib.spirit(item,lang)
      assert.equal(clip?.origin, 'local')
      spirit.add(clip)
      assert.equal(lib.signature(item), undefined)
    }
  }
  assert.equal(spirit.size, 6)
  assert.deepEqual(calls.slice(before), Array(6).fill('/api/local-voice/play'))
})

test('the local PCM path trims conservatively, keeps RIFF sizes valid and rejects malformed PCM', () => {
  const body = Buffer.alloc(44 + 32000)
  body.write('RIFF')
  body.writeUInt32LE(body.length - 8,4)
  body.write('WAVEfmt ',8)
  body.writeUInt32LE(16,16)
  body.writeUInt16LE(1,20)
  body.writeUInt16LE(1,22)
  body.writeUInt32LE(16_000,24)
  body.writeUInt32LE(32_000,28)
  body.writeUInt16LE(2,32)
  body.writeUInt16LE(16,34)
  body.write('data',36)
  body.writeUInt32LE(32_000,40)
  assert.equal(levelSpeech(body),null)
  for (let i = 3200; i < 9500; i++) body.writeInt16LE(Math.round(6800 * Math.sin(i / 17)),44+2*i)
  const normal = levelSpeech(body)!
  assert.ok(normal.length < body.length)
  assert.equal(normal.readUInt32LE(4), normal.length - 8)
  assert.equal(normal.readUInt32LE(40), normal.length - 44)
  assert.equal(levelSpeech(body.subarray(0, 1000)),null)
  body.writeUInt32LE(1,24)
  assert.equal(levelSpeech(body),null)
})

test('every first word and remembered depth has the correct recording and actor', () => {
  const all = new Set<string>()
  for (let ore = 0; ore < 12; ore++) {
    for (let seed=1;seed<80;seed++) {
      const tool: DNA = {...dna, seed, version:2,alloy:Array.from({length:12},(_,i)=>i===ore?16:0)}
      const id=firstWordId(tool)
      all.add(id)
      assert.ok(spiritLines[ore].some(key=>key===id))
      assert.equal(usesBronzeVoice(id),[1,3,4,5,7,8].includes(ore))
      assert.equal(LINES[id].speaker,'spirit')
      for (const lang of ['en','th'] as const) assert.equal(firstWords(tool)[lang],LINES[id][lang])
    }
  }
  assert.equal(all.size,24)
  const facts={kind:'memory' as const, floor:6, coins:0, collapsed:false}
  assert.equal(recordedRemark(facts),'backSafe')
  assert.equal(recordedRemark({...facts,floor:7}),'backBrass')
  assert.equal(recordedRemark({...facts,floor:20}),'backBrass')
  assert.equal(recordedRemark({...facts,floor:21}),'backHush')
  assert.equal(recordedRemark({...facts,collapsed:true}),'backLost')
  for(const [n,line] of [[0,'emptyStall'],[19,'poor'],[20,'rich']] as const)
    assert.equal(recordedRemark({...facts,kind:'haul',coins:n}),line)
})
