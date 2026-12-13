import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import type { TestContext } from 'node:test'
import { basename, join, resolve } from 'node:path'
import { zipSync } from 'fflate'
import { PRICE } from '../../server/audio/provider.ts'
import { CreditBook, type BudgetOptions } from '../../server/audio/ledger.ts'

export async function scratch(t: TestContext) {
  const root = resolve('work/bake/tests')
  await mkdir(root, { recursive: true })
  const dir = await mkdtemp(join(root, 'fixture-'))
  t.after(async () => {
    if (resolve(dir, '..') === root && basename(dir).startsWith('fixture-')) {
      await rm(dir, { recursive: true, force: true })
    }
  })
  return dir
}

/** Local mathematical fixture for the SDK, encoder and transcription tests. */
export function tone(seconds = 1.0, frequency = 261.626) {
  const length = Math.round(seconds * 48000)
  const bytes = Buffer.alloc(44 + 2 * length)
  bytes.write('RIFF')
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(48000, 24)
  bytes.writeUInt32LE(96000, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(length * 2, 40)
  for (let n = 0; n < length; n++) {
    const env = Math.min(1, n / 120, (length - n) / 150)
    bytes.writeInt16LE(Math.round(12000 * env * Math.sin(2 * Math.PI * frequency * n / 48000)), 44 + 2 * n)
  }
  return bytes
}

export const recipe = { version: 1, form: 0, grade: 3, seed: 100309, alloy: [7, 5, 3, 1] } as const

type Call = {
  path: string
  method: string
  query: URLSearchParams
  payload: Record<string, unknown>
  authenticated: boolean
  redirect: RequestRedirect
}

const key = 'test-double-only'
export function mock(dir: string, options: Partial<BudgetOptions> = {}) {
  const calls: Call[] = []
  const state = {
    slots: 4, available: 100_000, fail: '', misprice: '', interrupted: '', noCost: false,
    maxConcurrency: 2, active: 1, transcript: 'Hello!', now: Date.parse('2026-12-15T01:00:00Z'),
    detailedSeconds: undefined as number | undefined
  }
  const send: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const path = url.pathname
    const content = request.headers.get('content-type') ?? ''
    const payload = content.includes('multipart/form-data') ? Object.fromEntries(await request.formData())
      : request.method === 'POST' ? await request.json() as Record<string, unknown> : {}
    calls.push({
      path, method: request.method, query: url.searchParams, payload, redirect: request.redirect,
      authenticated: request.headers.get('xi-api-key') === key && url.origin === 'https://api.elevenlabs.io'
    })
    if (path === state.fail) return new Response('unavailable', { status: 503 })
    if (path === state.interrupted) throw new Error('transport failed')
    if (path === '/v1/user/subscription') return Response.json({
      character_count: 0, character_limit: state.available, voice_limit: state.slots, voice_slots_used: 0
    })
    const headers = (cost: number) => ({
      ...(!state.noCost ? { 'character-cost': String(path === state.misprice ? 1_000_000 : cost) } : {}),
      'current-concurrent-requests': String(state.active),
      'maximum-concurrent-requests': String(state.maxConcurrency)
    })
    const json = (data: unknown, cost = 0) => Response.json(data, { headers: headers(cost) })
    const file = (bytes: Buffer, cost = 1, type = 'audio/wav') => new Response(new Uint8Array(bytes), {
      headers: { ...headers(cost), 'content-type': type }
    })
    if (path === '/v1/audio-effects/catalog') return json({
      filter_presets: [], environments: [{ environment_id: 'hall', name: 'Hall', description: null }],
      background_noises: []
    })
    if (path === '/v1/text-to-voice/design') return json({
      text: payload.text,
      previews: [{
        audio_base_64: 'AAAA', generated_voice_id: 'preview' + payload.seed, media_type: 'audio/mpeg',
        duration_secs: 4, language: 'th'
      }]
    }, String(payload.text).length)
    if (path === '/v1/text-to-voice') return json({
      voice_id: 'design' + String(payload.generated_voice_id).slice(-5), name: payload.voice_name
    })
    if (path === '/v1/sound-generation') {
      const seconds = Number(payload.duration_seconds)
      return file(tone(seconds), PRICE.effect(seconds))
    }
    if (path === '/v1/music/plan') return json({
      chunks: [{ duration_ms: payload.music_length_ms, text: '[Instrumental]', positive_styles: ['celesta', 'ambient'] }]
    })
    if (path === '/v1/music') return file(tone(Number(payload.music_length_ms) / 1000))
    if (path === '/v1/music/detailed') {
      const chunks = (payload.composition_plan as { chunks?: { duration_ms: number }[] } | undefined)?.chunks
      const seconds = state.detailedSeconds ?? (chunks?.[0]?.duration_ms ?? Number(payload.music_length_ms)) / 1000
      const response = Buffer.concat([
        Buffer.from('--demo\r\nContent-Type: application/json\r\n\r\n{"song_metadata":{"title":"Demo"}}\r\n'),
        Buffer.from('--demo\r\nContent-Type: audio/mpeg\r\nContent-Disposition: attachment; filename="demo.mp3"\r\n\r\n'),
        tone(seconds, 196), Buffer.from('\r\n--demo--\r\n')
      ])
      return file(response, 3, 'multipart/mixed;boundary=demo')
    }
    if (path === '/v1/music/stem-separation') {
      return file(Buffer.from(zipSync({
        'echoes/resonator.wav': tone(3.2, 220),
        'drums.wav': tone(3.2, 110),
        'notes.txt': new TextEncoder().encode('ignored')
      })), 2, 'application/zip')
    }
    if (path === '/v1/speech-to-text') {
      return json({ language_code: 'eng', language_probability: 1, text: state.transcript, words: [] }, 6)
    }
    const alignment = {
      characters: ['a', 'b'], character_start_times_seconds: [.1, .65], character_end_times_seconds: [.3, .8]
    }
    if (path.startsWith('/v1/text-to-speech/')) {
      if (path.endsWith('/with-timestamps')) return json({
        audio_base64: tone().toString('base64'), alignment, normalized_alignment: alignment
      }, 2)
      return file(tone(.75, 340), 2)
    }
    if (path === '/v1/text-to-dialogue/with-timestamps') {
      return json({
        audio_base64: tone().toString('base64'), alignment, normalized_alignment: alignment,
        voice_segments: [0, 1].map(n => ({
          voice_id: 'voice' + n, start_time_seconds: n / 2, end_time_seconds: (n + 1) / 2,
          character_start_index: n, character_end_index: n + 1, dialogue_input_index: n
        }))
      }, 2)
    }
    return new Response(null, { status: 404 })
  }
  const config: BudgetOptions = { dir, key, send, dailyCap: 50000, offline: false, now: () => state.now, ...options }
  return { state, calls, config, book: new CreditBook(config) }
}
