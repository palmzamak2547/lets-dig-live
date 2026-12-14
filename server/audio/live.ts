import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { firstWords, isDNA, ORES, stats, type DNA } from '../../src/core/dna.ts'
import { bronzeOres, type Text, type Lang } from '../../src/core/lines.ts'
import { echoWords, type EchoFacts } from '../../src/audio/facts.ts'
import { AudioIssue, atomicWrite, hash, reason } from './files.ts'
import { MODEL, PRICE, Provider } from './provider.ts'
import { library } from './voices.ts'

export type LiveResult = {
  words: Text
  signature?: string
  voice?: string
  fallback: boolean
  reason?: string
}

/** Do not block the game server while normalizing a short, newly generated MP3. */
export function normalizeLive(source: Buffer, target: -16 | -18) {
  return new Promise<Buffer>((resolve, reject) => {
    const { PATH, SystemRoot, TEMP, TMP } = process.env
    const child = spawn('ffmpeg', [
      '-nostdin', '-hide_banner', '-nostats', '-v', 'info', '-protocol_whitelist', 'pipe', '-i', 'pipe:0',
      '-t', '10', '-map_metadata', '-1', '-af',
      'silenceremove=start_periods=1:start_silence=0.008:start_threshold=-55dB,apad=whole_dur=0.45,' +
        'loudnorm=I=' + target + ':LRA=9:TP=-2.5:print_format=json',
      '-ar', '48000', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '160k', '-f', 'mp3', 'pipe:1'
    ], {
      env: { PATH, SystemRoot, TEMP, TMP }, windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'], timeout: 5000
    })
    const chunks: Buffer[] = []
    let metrics = ''
    const stop = () => reject(new AudioIssue('live-normalization'))
    child.once('error', stop)
    child.stdin.once('error', stop)
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => { metrics = (metrics + chunk.toString()).slice(-4096) })
    child.once('close', status => {
      const output = Buffer.concat(chunks)
      const lufs = Number(metrics.match(/"output_i"\s*:\s*"(-?[0-9.]+)"/)?.[1])
      if (status === 0 && output.length > 800 && lufs > -50) resolve(output)
      else stop()
    })
    child.stdin.end(source)
  })
}

// Preserve the exact v1 prompt, even its wording for a one-part ingredient.
// It participates in the address of every early Hall recording.
const classic = ['clear glass', 'warmed brass', 'a pearl singing bowl', 'smoky opal']
const texture = [
  'clear singing glass', 'warm brass buzz', 'a liquid singing bowl', 'a dark bowed hum',
  'a hollow copper bell', 'resin clicks over a low thick ring', 'a short airy flute', 'crackling sparks',
  'muffled low steel', 'granular salt crystals', 'a soft frosted chime', 'a silver glint fading to silence'
]
const attack = [
  'One sharp dry immediate pickaxe impact on crystal, intimate and isolated.',
  'A drill bites into crystal at once. One short dry rotary rasp, then a tight stop.',
  'One broad heavy hammer hit on stone, an immediate low thump with a spreading metallic crack.'
]

export function signaturePrompt(dna: DNA) {
  const { trait, gift, dominant } = stats(dna)
  const parts = dna.alloy.flatMap((n, i) => n === 0 ? [] : [
    dna.version === 1 ? n + ' parts ' + classic[i] : n + ' ' + ORES[i].en
  ])
  return [
    attack[dna.form],
    (dna.version === 1 ? '' : 'Alloy by weight, ') + parts.join(', ') + '.',
    ...(dna.version === 2 ? ['Timbre dominated by ' + texture[dominant] + '.'] : []),
    'Root ' + ORES[dominant].note + ', ' + trait + ' overtones. Grade ' + dna.grade + ' of 5.',
    { edge: 'Keen metallic click.', pulse: 'Soft rhythmic echo.', breeze: 'A puff of air.', vein: 'Shimmering chimes.' }[gift],
    'No voice, music or ambience.'
  ].join(' ')
}

export class LiveAudio {
  readonly base: string
  private pending = new Map<string, Promise<string>>()
  constructor(readonly api = new Provider()) {
    this.base = join(api.book.dir, 'clips')
  }

  private path(key: string) { return join(this.base, key + '.mp3') }
  private url(key: string) { return '/api/audio/clip/' + key + '.mp3' }

  private async cached(key: string) {
    try {
      if ((await stat(this.path(key))).size > 800) return this.url(key)
    } catch { /* A cache miss is an ordinary path. */ }
  }

  private async clip(key: string, target: -16 | -18, source: () => Promise<Buffer>) {
    const current = this.pending.get(key)
    if (current) return current
    const task = (async () => {
      const ready = await this.cached(key)
      if (ready) return ready
      const mp3 = await normalizeLive(await source(), target)
      await atomicWrite(this.path(key), mp3)
      return this.url(key)
    })()
    this.pending.set(key, task)
    try { return await task }
    finally { this.pending.delete(key) }
  }

  async birth(input: DNA, lang: Lang, replay = false): Promise<LiveResult> {
    if (!isDNA(input) || !['th', 'en'].includes(lang)) throw new AudioIssue('invalid-birth')
    const { version, form, grade, seed, alloy } = input
    const dna = { version, form, grade, seed, alloy: [...alloy] }
    const words = firstWords(dna)
    const { dominant, roll } = stats(dna)
    const spoken = words[lang]
    const prompt = signaturePrompt(dna)
    const signatureKey = hash(['signature', MODEL.effect, dna, prompt])
    const voiceKey = hash(['birth', MODEL.live, dna, lang, spoken])
    const result: LiveResult = {
      words, signature: await this.cached(signatureKey), voice: await this.cached(voiceKey),
      fallback: true
    }
    if (result.signature && result.voice) return { ...result, fallback: false }
    if (replay || this.api.book.blocked) return { ...result, reason: replay ? 'cache-miss' : this.api.book.blocked }

    try {
      if (!await this.api.book.canReserve(1)) throw new AudioIssue('insufficient-credits')
      const { voices, room } = await library(this.api.book.dir)
      const spirit = (bronzeOres.has(dominant) ? voices.bronze : undefined) ?? voices.spirit
      const duration = 1.2
      await this.api.book.estimate({
        signature: result.signature ? 0 : PRICE.effect(duration),
        birth: !spirit || result.voice ? 0 : PRICE.voice(spoken)
      }, 'live')
      const jobs: Promise<void>[] = []
      if (!result.voice && spirit) jobs.push(this.clip(voiceKey, -16, async () =>
        (await this.api.live(spoken, lang, spirit.id, roll, room)).data
      ).then(url => { result.voice = url }))
      if (!result.signature) jobs.push(this.clip(signatureKey, -18, async () =>
        (await this.api.effect(prompt, duration, false, 1, true, signatureKey)).data
      ).then(url => { result.signature = url }))
      for (const settled of await Promise.allSettled(jobs)) {
        if (settled.status === 'rejected') result.reason = reason(settled.reason)
      }
      if (!spirit && !result.voice) result.reason ??= 'missing-spirit-voice'
      result.fallback = !result.voice || !result.signature
    } catch (error) { result.reason = reason(error) }
    return result
  }

  async echo(facts: EchoFacts, lang: Lang): Promise<LiveResult> {
    const words = echoWords(facts)
    const spoken = words[lang]
    const key = hash(['echo', MODEL.live, lang, spoken])
    const cached = await this.cached(key)
    if (cached) return { words, voice: cached, fallback: false }
    if (this.api.book.blocked) return { words, fallback: true, reason: this.api.book.blocked }
    try {
      if (!await this.api.book.canReserve(1)) throw new AudioIssue('insufficient-credits')
      const { voices, room } = await library(this.api.book.dir)
      const speaker = voices.echo
      if (!speaker) throw new AudioIssue('missing-echo-voice')
      await this.api.book.estimate({ echo: PRICE.voice(spoken) }, 'live')
      const voice = await this.clip(key, -16, async () =>
        (await this.api.live(spoken, lang, speaker.id, Number.parseInt(key.slice(0, 8), 16),
          facts.kind === 'memory' ? room : undefined)).data)
      return { words, voice, fallback: false }
    } catch (error) { return { words, fallback: true, reason: reason(error) } }
  }
}
