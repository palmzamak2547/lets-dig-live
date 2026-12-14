import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { BEAT } from '../../src/core/beat.ts'
import { firstWords, FORMS, ORES, type DNA } from '../../src/core/dna.ts'
import { LINES } from '../../src/core/lines.ts'
import { LODE_HITS, SEALS, stratumAt, ROWS } from '../../src/core/mine.ts'
import { acoustics, alloyChord, chamberAt, effectNotes, fractureNotes, HALF, rooms, sequence, strikeRecipe, strikesAt, veinNotes, type Fx, type SoundFrame } from '../../src/audio/score.ts'
import { colourChannel } from '../../src/audio/colour.ts'
import { echoWords } from '../../src/audio/facts.ts'
import { keyOf } from '../../src/audio/library.ts'
import { catalog } from '../../scripts/sound/catalog.ts'
import { levelSpeech, localLine } from '../../scripts/sound/local.ts'

const frame: SoundFrame = { time: 0, scene: 'mine', air: 1, depth: 1 }
const dna: DNA = { alloy: [3, 1, 0, 12], form: 0, grade: 4, seed: 1461, version: 1 }
const ticks = (state: SoundFrame) => Array.from({ length: 8 }, (_, k) => sequence(state, k)).flat()
const ids = new Set(catalog.map(c => c.id))

test('the opening is silent but the etch screen keeps a quiet room with no competing strikes', () => {
  const pick:SoundFrame = { ...frame, scene:'birth', time:15 }
  const room = rooms(pick)
  const surface = rooms({ ...frame, scene:'surface' })
  assert.equal(room.ambience,surface.ambience)
  assert.equal(room.music,surface.music)
  assert.ok(room.amount>0 && room.amount<surface.amount)
  assert.ok(room.airLevel>0 && room.airLevel<surface.airLevel)
  assert.deepEqual(ticks(pick),[])
  assert.equal(rooms({ ...frame, scene:'cold' }).amount,0)
  assert.equal(acoustics({ ...pick, air:0 },true).pressure,0)
})

test('visors and struck steel process incoming sound without adding a source', () => {
  for (const kind of ['steel', 'visor'] as const) {
    const source = new Float32Array(4200)
    const processed = new Float32Array(source.length)
    colourChannel(kind, source, processed, 48_000)
    assert.ok(processed.every(x => x === 0))
    for (let n = 0; n < source.length; n++) source[n] = .4 * Math.sin(.34*n)
    colourChannel(kind, source, processed, 48_000)
    assert.ok(processed.every(x => Number.isFinite(x) && Math.abs(x) < 1))
    assert.ok(processed.some((x, i) => Math.abs(x - source[i]) > .09))
  }
})

test('four cold-open strikes ascend independently of six Motherlode fractures', () => {
  let priorCold = 0, priorBoss = 0
  for (let k = 0; k < 4; k++) {
    const strike = effectNotes('anvil', k)
    const steel = strike.find(n => n.shape?.steel)!
    assert.ok(steel.rate > priorCold)
    assert.ok(strike.some(n => n.delay > .2 && n.pan > .6))
    priorCold = steel.rate
  }
  for (let k = 1; k <= 6; k++) {
    const fracture = fractureNotes(k)
    assert.ok(fracture.every(n => ids.has(n.id) && n.id !== 'anvil'))
    const ringing = fracture.find(n => n.id === 'ore3')!
    assert.ok(ringing.rate > priorBoss)
    priorBoss = ringing.rate
  }
})

test('all twelve vein replies keep their own pitch and exact source position', () => {
  const pitches = new Set<number>()
  for (const [i, ore] of ORES.entries()) {
    pitches.add((ore.pitch + 12) % 12)
    const reply = veinNotes(i, .45, -.67)
    assert.equal(reply[0].id, 'ore' + i)
    assert.equal(reply[0].rate, 1)
    assert.ok(reply.every(n => ids.has(n.id) && n.pan === -.67 && n.gain <= .45))
  }
  assert.equal(pitches.size, 12)
  assert.deepEqual(veinNotes(12, .45, -.67), [])
})

test('the score locks to the game clock and carries the entire bag', () => {
  assert.equal(HALF * 2, BEAT)
  for (const c of catalog.filter(c => c.loop)) assert.equal(c.seconds % (BEAT * 4), 0)
  for (const air of [1,.5,.15]) {
    const notes = ticks({ ...frame, air, bag:[1,2,3,4] })
    assert.deepEqual(notes.filter(n => n.id.startsWith('ore')).map(n => n.id).sort(), ['ore0','ore1','ore2','ore3'])
    assert.equal(notes.filter(n => n.id === 'beat' && n.bus === 'music').length, 4)
    assert.equal(notes.some(n => n.id === 'low'), air < .35)
  }
  for (const scene of ['birth','cold','vista'] as const) assert.equal(ticks({ ...frame, scene }).length, 0)
  assert.deepEqual(ticks({ ...frame, air:0 }), [])
  assert.deepEqual(ticks({ ...frame, paused:true }), [])
  const bag = ORES.map(() => 1)
  for (const depth of [1,7,21]) {
    const all = ticks({ ...frame, depth, bag }).filter(n => n.id.startsWith('ore'))
    assert.deepEqual(all.map(n => n.id).sort(), ORES.map((_, i) => 'ore' + i).sort())
    assert.ok(all.every(n => n.rate === 1 && n.gain > 0 && Math.abs(n.pan) < 1))
  }
})

test('each forge or Motherlode success changes the arrangement', () => {
  const scenes: SoundFrame[] = [
    { ...frame, scene:'forge' },
    ...SEALS.map(y => ({ ...frame, scene:'boss' as const, depth:y / ROWS })),
  ]
  for (const state of scenes) {
    let previous = -1
    const total = state.scene === 'forge' ? 7 : strikesAt(state.depth)
    for (let layers = 0; layers <= total; layers++) {
      const notes = ticks({ ...state, layers })
      assert.ok(notes.length > previous)
      assert.ok(notes.every(n => ids.has(n.id)))
      assert.ok(ids.has(rooms(state).music))
      previous = notes.length
    }
  }
})

test('seals rise over 6, 8 and 10 strikes, with distinct rooms, breaks and arrivals', () => {
  const themes = new Set<string>(), bosses = new Set<string>(), breaks = new Set<string>()
  for (const [zone, row] of SEALS.entries()) {
    const depth = row / ROWS
    const mine = { ...frame, depth }
    const boss = { ...mine, scene:'boss' as const }
    const vista = { ...mine, scene:'vista' as const }
    assert.equal(chamberAt(depth), stratumAt(row - 1))
    assert.equal(strikesAt(depth), LODE_HITS[zone])
    assert.equal(rooms(boss).ambience, rooms(mine).ambience)
    assert.ok(ids.has(rooms(boss).ambience))
    themes.add(rooms(mine).music)
    bosses.add(rooms(boss).music)
    breaks.add(effectNotes('break', 0, boss)[0].id)
    for (const id of ['boss','break','vista'] as const) {
      for (const n of effectNotes(id, 0, vista)) assert.ok(ids.has(n.id))
    }
    if (zone < 2) {
      const crossing = { ...frame, depth:depth + 1 }
      assert.equal(chamberAt(crossing.depth), zone + 1)
      assert.deepEqual(effectNotes('vista', 0, crossing), effectNotes('vista', 0, vista))
    }
    let last = 0
    for (let layer = 1; layer <= strikesAt(depth); layer++) {
      const impact = fractureNotes(layer, depth)
      assert.ok(impact.every(n => ids.has(n.id) && n.rate > 0 && n.gain > 0))
      const ringing = impact.find(n => n.id === ['ore3','ore4','ore8'][zone])!
      assert.ok(ringing.rate > last)
      last = ringing.rate
    }
  }
  assert.deepEqual([themes.size,bosses.size,breaks.size], [3,3,3])
  assert.equal(rooms({ ...frame, scene:'vista', depth:20 }).music,'')
  assert.ok(rooms({ ...frame, scene:'vista', depth:36 }).music)
})

test('air, depth, voice link and threat change independent audible properties', () => {
  const full = acoustics(frame, false)
  const stage = acoustics(frame, true)
  const empty = acoustics({ ...frame, air:0 }, false)
  assert.equal(empty.pressure, 0)
  assert.ok(full.cutoff > empty.cutoff * 10)
  assert.ok(stage.width > 0 && stage.width < full.width)
  assert.ok(stage.wet < full.wet)
  assert.ok(acoustics({ ...frame, depth:5 },false).wet < full.wet)
  assert.ok(acoustics({ ...frame, threat:1 },false).world < full.world * .25)
  assert.ok(acoustics({ ...frame, link:.2 },false).voiceCutoff < full.voiceCutoff)
  let room = full
  for (let depth = 2; depth <= 36; depth++) {
    const current = acoustics({ ...frame, depth },false)
    assert.ok(current.wet <= room.wet && current.width < room.width && current.cutoff < room.cutoff)
    if (depth >= 21) assert.equal(current.wet, 0)
    room = current
  }
  let prior = empty
  for (let i = 1; i <= 100; i++) {
    const mix = acoustics({ ...frame, air:i / 100 }, false)
    assert.ok(mix.pressure >= prior.pressure && mix.width >= prior.width)
    assert.ok(mix.cutoff >= prior.cutoff && mix.wet >= prior.wet)
    assert.ok(mix.weakness <= prior.weakness)
    prior = mix
  }
})

test('Hall playback is a pure weighted fingerprint with a fixed tonal centre', () => {
  const first = strikeRecipe(dna)
  const fromChain = JSON.parse(JSON.stringify(dna))
  assert.deepEqual(first, strikeRecipe(fromChain))
  assert.equal(keyOf(fromChain), keyOf(dna))
  assert.notDeepEqual(first, strikeRecipe({ ...dna, seed:1462 }))
  assert.notDeepEqual(first, strikeRecipe({ ...dna, grade:3 }))
  assert.notDeepEqual(first, strikeRecipe({ ...dna, alloy:[8,8,0,0] }))
  assert.deepEqual(strikeRecipe({ ...dna, alloy:[0,0,0,0] }), [])
  const chord = alloyChord(dna.alloy)
  assert.deepEqual(chord.map(n => n.id), ['ore0','ore1','ore3'])
  assert.ok(chord[2].gain > chord[0].gain && chord[0].gain > chord[1].gain)
  assert.ok(chord.every(n => n.rate === 1))
  assert.ok(first.every(n => ids.has(n.id) && n.gain > 0))
})

test('v2 tools keep the full chord through every attack and use script-derived first words', () => {
  const full = ORES.map((_,i) => i % 3 === 0 ? 2 : 1)
  const routes = new Set<string>()
  const attacks = new Set<string>()
  for (const [form] of FORMS.entries()) {
    for (const index of [-1, ...ORES.keys()]) {
      const alloy = index === -1 ? full : ORES.map((_,i) => i === index ? 16 : 0)
      const recipe: DNA = { ...dna, version:2, form, alloy }
      routes.add(keyOf(recipe))
      const notes = strikeRecipe(recipe)
      assert.deepEqual(notes, strikeRecipe(JSON.parse(JSON.stringify(recipe))))
      assert.ok(notes.every(n => ids.has(n.id) && n.rate >= .25 && n.rate <= 4 && n.gain > 0 && Math.abs(n.pan) < 1))
      if (index === -1) attacks.add(notes.map(n => n.id).join(','))
      assert.deepEqual(notes.filter(n => n.id.startsWith('ore') && n.rate === 1).map(n => n.id),
        alloyChord(alloy).map(n => n.id))
      for (const lang of ['th','en'] as const) {
        assert.equal(localLine({kind:'birth', dna:recipe, lang})?.text, firstWords(recipe)[lang])
      }
    }
  }
  assert.equal(attacks.size, 3)
  assert.equal(routes.size, 39)
  assert.deepEqual(strikeRecipe({ ...dna, version:2, alloy:full, form:3 }), [])
  assert.deepEqual(strikeRecipe({ ...dna, version:1, alloy:full }), [])
})

test('catalog covers every event and both languages at the assigned ore frequencies', async () => {
  const fx: Fx[] = ['anvil','title','dive','step','ping','hit','rock','resonant','flawless','monster','hurt','kill','low','collapse',
    'return','trade','upgrade','bellows','hammer','miss','quench','birth','boss','break','vista','etch','ui','error']
  for (const id of fx) {
    const notes = effectNotes(id)
    assert.ok(notes.length > 0)
    assert.ok(notes.every(n => ids.has(n.id)), id)
  }
  const manifest = JSON.parse(await readFile('public/audio/manifest.json','utf8'))
  const assets = manifest.assets
  assert.equal(manifest.bpm, 60 / BEAT)
  assert.equal(ids.size, catalog.length)
  for (const id of ids) assert.ok(assets[id], id)
  for (const loop of catalog.filter(a => a.loop)) {
    const rendered = assets[loop.id]
    assert.equal(rendered.loopFrames, loop.seconds * 48_000)
    assert.ok(rendered.seamStepRmsRatio <= 8 || rendered.seamJump <= .005)
  }
  for (const [i, ore] of ORES.entries()) {
    const spec = catalog.find(a => a.id === 'ore' + i)!
    assert.ok(Math.abs(spec.hz! - ore.frequency) < .001)
    assert.ok(Math.abs(1200 * Math.log2(assets[spec.id].measuredHz / ore.frequency)) <= 8)
  }
  for (const line of Object.keys(LINES)) {
    for (const lang of ['en','th']) assert.ok(assets['voice.' + line + '.' + lang])
  }
})

test('Windows fallback derives only library text from a bounded request', () => {
  for (const lang of ['en','th'] as const) {
    assert.equal(localLine({ kind:'line', lang, line:'shop', text:'override' })?.text, LINES.shop[lang])
    assert.equal(localLine({ kind:'birth', lang, dna })?.text, firstWords(dna)[lang])
    const facts = { kind:'memory' as const, lang, floor:3, coins:35, collapsed:true }
    assert.equal(localLine(facts)?.text, echoWords(facts)[lang])
    assert.equal(localLine({ ...facts, coins:1.25 }), null)
    assert.equal(localLine({ ...facts, floor:1e5 }), null)
    assert.equal(localLine({ kind:'line', lang, line:'constructor' }), null)
    assert.equal(localLine({ kind:'birth', lang, dna:{} }), null)
  }
  assert.equal(localLine({ kind:'line', line:'shop', lang:'zz' }), null)
  assert.equal(levelSpeech(Buffer.alloc(120)), null)
})
