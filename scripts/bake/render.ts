import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LINES, usesBronzeVoice } from '../../src/core/lines.ts'
import { AudioIssue, hash, reason } from '../../server/audio/files.ts'
import { MODEL, type Provider, type Speech } from '../../server/audio/provider.ts'
import type { Library } from '../../server/audio/voices.ts'
import { synth } from '../sound/synth.ts'
import { decode, loopSeconds, master, RATE, readStems } from './master.ts'
import { detailedMusic, exchange, intendedModel, type Cue, type Voice } from './plan.ts'

type Track = ReturnType<typeof master>
type Bill = { id: string; debit: number; reported: boolean }
type Notes = {
  transcription?: string
  check?: 'match' | 'review' | 'unverified'
  source?: string
  stemFiles?: string[]
  retained?: string[]
  design?: string
  role?: 'dialogue' | 'speech'
}

export type Asset = Cue & Track['metrics'] & Notes & {
  key: string
  sha256: string
  url: string
  model: string
  intendedModel: string
  fallback: boolean
  fallbackReason?: string
  credits: number
  estimated?: boolean
  requests: string[]
  bytes: number
}

export const plainScript = (text: string) => text.normalize('NFC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, '')

function speaker(cue: Voice, library: Library) {
  const voice = (usesBronzeVoice(cue.line) ? library.voices.bronze : undefined) ?? library.voices[cue.speaker]
  if (!voice) throw new AudioIssue('missing-voice-slot')
  return voice
}

/** The dialogue API returns a continuous recording. Use the supplied voice boundaries. */
export function segment(spoken: Speech, index: number): [number, number] {
  const parts = spoken.segments?.filter(v => v.dialogueInputIndex === index)
  if (!parts?.length) throw new AudioIssue('missing-segment')
  const start = Math.min(...parts.map(p => p.startTimeSeconds))
  const end = Math.max(...parts.map(p => p.endTimeSeconds))
  if (!(end > start && start >= 0)) throw new AudioIssue('invalid-segment')
  return [start, end]
}

export class Renderer {
  private readonly seen: Set<string>
  readonly warnings: string[] = []
  constructor(
    private readonly provider: Provider,
    private readonly library: Library,
    previous: Asset[],
    private readonly scratch: string
  ) {
    this.seen = new Set(previous.flatMap(asset => asset.requests))
  }

  private async bakeOne(cue: Cue, attempt: number, charge: (receipt: Bill) => void) {
    const notes: Notes = {}
    const options = { ...cue, fallback: false }
    let result: Track
    const api = this.provider
    if (cue.bus === 'voice') {
      const voice = speaker(cue, this.library)
      notes.design = voice.name
      const seed = Number.parseInt(hash([cue.lang, attempt, cue.line]).slice(0, 8), 16)
      if (cue.line === 'who' || cue.line === 'meet') {
        const inputs = exchange.map(id => {
          const role = LINES[id].speaker
          const designed = this.library.voices[role]
          if (!designed) throw new AudioIssue('missing-dialogue-voice')
          return { text: LINES[id][cue.lang], voiceId: designed.id }
        })
        const clip = await api.dialogue(inputs, cue.lang, 7000 + attempt, attempt)
        charge(clip)
        notes.role = 'dialogue'
        result = master(clip.data.audio, {
          ...options,
          slice: segment(clip.data, exchange.indexOf(cue.line)),
          alignment: clip.data.alignment
        })
      } else {
        const clip = await api.line(cue.prompt, cue.lang, voice.id, seed,
          cue.line === 'awaken' || cue.line === 'open' ? this.library.room : undefined, attempt)
        charge(clip)
        notes.role = 'speech'
        result = master(clip.data.audio, { ...options, alignment: clip.data.alignment })
      }
      try {
        const transcript = await api.transcribe(result.bytes, cue.lang, result.metrics.duration)
        charge(transcript)
        notes.transcription = transcript.data
        notes.check = plainScript(cue.text) === plainScript(transcript.data) ? 'match' : 'review'
      } catch (error) {
        notes.check = 'unverified'
        this.warnings.push(cue.id + ' transcription failed with ' + reason(error))
      }
    } else if (cue.bus === 'music') {
      const detailed = detailedMusic(cue)
      const music = await api.music(cue.prompt, cue.seconds, detailed, attempt)
      charge(music)
      let separatedTrack: Track | undefined
      let original: Buffer | Float32Array = music.data
      if (detailed) {
        original = decode(music.data)
        // Check duration before uploading a generated file for paid separation.
        // Allow no smaller hold than the plan, even if the composer undershoots.
        const seconds = Math.max(cue.seconds, loopSeconds(original, cue.seconds))
        try {
          const separated = await api.stems(music.data, seconds)
          charge(separated)
          const { filenames, chosen, mixed } = readStems(separated.data)
          notes.stemFiles = filenames
          // A truncated or silent ZIP stem must not force another music purchase
          // if the original instrumental still passes the loop and level checks.
          if (mixed) {
            separatedTrack = master(mixed, options)
            notes.retained = chosen
          }
        } catch (error) { this.warnings.push(cue.id + ' stems failed with ' + reason(error)) }
      }
      result = separatedTrack ?? master(original, options)
    } else {
      const clip = await api.effect(cue.prompt, cue.seconds, cue.loop, attempt)
      charge(clip)
      result = master(clip.data, options)
    }
    return { result, notes }
  }

  private async fallback(cue: Cue, previous: Asset[], root: string) {
    // Prefer an existing generated instrument when a budget cannot cover every variation.
    if (cue.bus !== 'voice') {
      const donor = previous.find(a => !a.fallback && a.bus !== 'voice' &&
        (cue.loop ? a.bus === cue.bus && a.loop : !a.loop && Boolean(cue.hz) === ('hz' in a && Boolean(a.hz))))
      if (donor) {
        try {
          const samples = decode(await readFile(join(root, donor.url.split('/').at(-1)!)))
          const target = Math.min(samples.length, Math.round(cue.seconds * RATE) * 2)
          const cut = samples.slice(0, target)
          // Rotate beds by whole beats, or layer a short reverse reflection under a hit.
          if (cue.loop) {
            const offset = (Number.parseInt(hash(cue.id).slice(0, 2), 16) % 8 + 1) * 2 * Math.round(.6 * RATE)
            for (let i = 0; i < cut.length; i++) cut[i] = samples[(i + offset) % samples.length]
          } else {
            for (let i = 0; i < cut.length; i++) {
              cut[i] = samples[i] * (1 - i / cut.length) + samples[cut.length - i - 1] * .16
            }
          }
          const result = master(cut, { ...cue, fallback: true })
          return { result, notes: { source: donor.id }, model: 'recomposed' }
        } catch { /* If a donor cannot pass mastering, synthesize the missing cue locally. */ }
      }
    }
    await mkdir(this.scratch, { recursive: true })
    const file = join(this.scratch, cue.id + '.wav')
    await synth(cue.id, file, cue.bus === 'voice' ? cue : undefined)
    const result = master(await readFile(file), { ...cue, fallback: true })
    const notes: Notes = cue.bus === 'voice' ? { check: 'unverified' } : {}
    return { result, notes, model: 'local-synth-v1' }
  }

  async render(cue: Cue, blocked: string, key: (cue: Cue, fallback: boolean) => string, previous: Asset[], root: string) {
    const bills = new Map<string, Bill>()
    const charge = ({ id, debit, reported }: Bill) => {
      if (!this.seen.has(id)) bills.set(id, { id, debit, reported })
    }
    let providerOutput: Awaited<ReturnType<Renderer['bakeOne']>> | undefined
    let fallbackReason = blocked
    if (!blocked) {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          providerOutput = await this.bakeOne(cue, attempt, charge)
          // Keep a usable but flagged line if its replacement would exceed the remaining cap.
          if (providerOutput.notes.check !== 'review') break
        } catch (error) {
          fallbackReason = reason(error)
          this.warnings.push(cue.id + ' used fallback due to ' + fallbackReason)
          if (!['clip-too-short', 'seam', 'loop-length', 'headroom', 'tone-out-of-range',
            'tuning', 'silence', 'empty-segment', 'ffmpeg-invalid-input'].includes(fallbackReason)) break
        }
      }
    }
    const { result, notes, model } = providerOutput
      ? { ...providerOutput, model: intendedModel(cue) }
      : await this.fallback(cue, previous, root)
    const sha256 = hash(result.bytes)
    const fallback = !providerOutput
    const requests = [...bills.keys()]
    requests.forEach(id => this.seen.add(id))
    const asset: Asset = {
      ...cue, ...result.metrics, ...notes,
      fallback, ...(fallback ? { fallbackReason: fallbackReason || 'no-output' } : {}),
      key: key(cue, fallback), sha256, model, intendedModel: intendedModel(cue),
      url: '/audio/' + cue.id + '.' + sha256.slice(0, 16) + (cue.loop ? '.flac' : '.ogg'),
      bytes: result.bytes.length, requests,
      credits: [...bills.values()].reduce((n, b) => n + b.debit, 0),
      ...([...bills.values()].some(b => !b.reported) ? { estimated: true } : {})
    }
    return { asset, bytes: result.bytes }
  }
}

export const transcriptionModel = MODEL.transcript
