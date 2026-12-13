import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { bake } from '../../scripts/bake/bake.ts'
import { align, master, readStems } from '../../scripts/bake/master.ts'
import { cues, parseEdits, type Voice } from '../../scripts/bake/plan.ts'
import { plainScript, segment } from '../../scripts/bake/render.ts'
import { Provider } from '../../server/audio/provider.ts'
import { writeJson } from '../../server/audio/files.ts'
import { DESIGNS } from '../../server/audio/voices.ts'
import { mock, scratch, tone } from './fixture.ts'

test('SDK serializes the exact Tier A requests and consumes timestamp, multipart and ZIP responses', async t => {
  const { book, calls } = mock(await scratch(t))
  const api = new Provider(book)
  assert.equal(await api.effects(), 'hall')
  const d = DESIGNS[0]
  const who = await api.design('letsdig-echo', d.description, d.preview, 12345)
  assert.equal(who.id, 'design12345')
  const line = await api.line('[whispering] Look down.', 'en', who.id, 13, 'hall')
  assert.deepEqual(line.data.alignment?.characters, ['a', 'b'])
  const dialogue = await api.dialogue([{ text: 'Here!', voiceId: who.id }, { text: 'Yes?', voiceId: 'abcde' }], 'en', 12)
  assert.deepEqual(segment(dialogue.data, 0), [0, .5])
  assert.deepEqual(segment(dialogue.data, 1), [.5, 1])
  assert.deepEqual(align(dialogue.data.alignment!, .5, .5), {
    characters: ['b'], character_start_times_seconds: [.15], character_end_times_seconds: [.3]
  })
  assert.throws(() => api.dialogue([{ text: 'x'.repeat(2000), voiceId: who.id }], 'en', 12), /dialogue-length/)
  await api.live('Listen.', 'en', who.id, 14, 'hall')
  await api.effect('Glass tone', 1.5, false)
  const bed = await api.music('Eight bars', 3.2, false)
  assert.ok(bed.data.length > 1000)
  const details = await api.music('Bowed glass', 3.2, true)
  assert.ok(details.data.length > 1000)
  const zip = await api.stems(details.data, 3.2)
  const unpacked = readStems(zip.data)
  assert.deepEqual(unpacked.chosen, ['echoes/resonator.wav'])
  assert.equal(unpacked.mixed?.length, 2 * 3.2 * 48000)
  assert.equal((await api.transcribe(line.data.audio, 'th', 1)).data, 'Hello!')
  const body = (path: string) => calls.find(x => x.path === '/v1/' + path)?.payload
  assert.equal(body('text-to-voice/design')?.model_id, 'eleven_ttv_v3')
  assert.equal(body('text-to-voice')?.voice_name, 'letsdig-echo')
  assert.equal(body('text-to-dialogue/with-timestamps')?.model_id, 'eleven_v4')
  assert.equal(body('text-to-speech/' + who.id + '/with-timestamps')?.model_id, 'eleven_v4')
  assert.equal(body('text-to-speech/' + who.id)?.model_id, 'eleven_v4_turbo')
  assert.deepEqual(body('text-to-speech/' + who.id)?.audio_effects, {
    environment_id: 'hall', send_level: .17, distance: .12
  })
  assert.equal(body('sound-generation')?.model_id, 'eleven_text_to_sound_v3')
  assert.equal(body('sound-generation')?.duration_seconds, 1.5)
  assert.equal(body('sound-generation')?.loop, false)
  for (const path of ['music', 'music/plan', 'music/detailed']) {
    assert.equal(body(path)?.model_id, 'music_v2_5')
  }
  assert.equal(body('music/stem-separation')?.stem_variation_id, 'six_stems_v1')
  assert.ok(body('music/stem-separation')?.file instanceof File)
  assert.equal(body('speech-to-text')?.model_id, 'scribe_v3')
  assert.equal(body('speech-to-text')?.language_code, 'th')
  assert.ok(calls.every(c => c.authenticated))
})

test('small configured bake chooses one open slot, flags Thai discrepancies, then makes zero requests', async t => {
  const dir = await scratch(t)
  const { state, book, calls } = mock(dir)
  state.slots = 1
  state.transcript = 'ฟังให้ดี'
  const line = cues().find(c => c.id === 'voice.open.th') as Voice
  const settings = {
    items: [line], api: new Provider(book),
    root: join(dir, 'audio'), scratch: join(dir, 'scratch')
  }
  const a = await bake(settings)
  assert.equal(a.manifest.fallback, 0)
  assert.equal(a.manifest.designs.length, 1)
  assert.equal(a.manifest.designs[0].name, 'letsdig-echo')
  assert.equal(a.manifest.assets[line.id].check, 'review')
  assert.deepEqual(a.manifest.discrepancies, [line.id])
  assert.equal(calls.filter(c => c.path.endsWith('with-timestamps')).length, 3)
  assert.equal(calls.filter(c => c.path === '/v1/speech-to-text').length, 1)
  const count = calls.length
  const b = await bake(settings)
  assert.equal(b.rendered, 0)
  assert.equal(b.requests, 0)
  assert.equal(calls.length, count)
  assert.deepEqual(b.manifest, a.manifest)
})

test('local mastering retunes ore and rejects empty files', () => {
  const target = 329.627557
  const clip = master(tone(1.1, 363.5), { seconds: 1.1, bus: 'effects', loop: false, hz: target, fallback: false })
  assert.ok(Math.abs(clip.metrics.tuningCents!) < 1)
  assert.ok(clip.metrics.truePeak < -1)
  assert.equal(clip.bytes.subarray(0, 4).toString(), 'OggS')
  assert.throws(() => master(new Float32Array(9000), { seconds: 1, bus: 'voice', loop: false, fallback: false }), /silence/)
})

test('retrying an unfunded transcript reuses the exact original take and honors Bangkok rollover', async t => {
  const dir = await scratch(t)
  const { state, book, calls } = mock(dir)
  state.available = 8
  state.slots = 0
  state.transcript = 'Tap'
  await writeJson(join(dir, 'voices.json'), {
    room: 'hall', voices: { echo: { id: 'voiceDemo', name: 'letsdig-echo', credits: 0 } }
  })
  const cue = { ...(cues().find(c => c.id === 'voice.open.en') as Voice), text: 'Tap', prompt: 'Tap' }
  const settings = {
    items: [cue], api: new Provider(book), root: join(dir, 'audio'), scratch: join(dir, 'scratch')
  }
  const first = await bake(settings)
  assert.equal(first.manifest.assets[cue.id].check, 'unverified')
  assert.equal(first.manifest.assets[cue.id].fallback, false)
  state.now += 86400000
  state.available = 200
  const retried = await bake({ ...settings, retry: true })
  assert.equal(retried.manifest.assets[cue.id].check, 'match')
  assert.equal(retried.manifest.assets[cue.id].sha256, first.manifest.assets[cue.id].sha256)
  assert.equal(calls.filter(c => c.path.includes('with-timestamps')).length, 1)
  assert.equal(calls.filter(c => c.path === '/v1/speech-to-text').length, 1)
})

test('review edits permit script fields only and preserve Thai combining marks', () => {
  const encoded = (input: unknown) => Buffer.from(JSON.stringify(input)).toString('base64url')
  const edit = { open: { th: 'ฟังให้ดีครับ' } }
  assert.deepEqual(parseEdits(encoded(edit)), edit)
  for (const invalid of [
    { open: { speaker: 'kubit' } }, { open: { en: '[whisper] Oops' } }, { imaginary: { th: 'test' } },
    { open: { th: '<img>' } }, { open: { en: ' ' } }
  ]) assert.throws(() => parseEdits(encoded(invalid)))
  assert.equal(plainScript('มา แล้ว!'), plainScript('มาแล้ว'))
  assert.notEqual(plainScript('มา'), plainScript('ม้า'))
})
