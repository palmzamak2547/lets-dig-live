import type { ElevenLabsClient, ElevenLabs } from '@elevenlabs/elevenlabs-js'
import type { Lang } from '../../src/core/lines.ts'
import { AudioIssue, hash } from './files.ts'
import { CreditBook, type Pricing } from './ledger.ts'

export const MODEL = {
  effect: 'eleven_text_to_sound_v3',
  music: 'music_v2_5',
  voice: 'eleven_v4',
  live: 'eleven_v4_turbo',
  design: 'eleven_ttv_v3',
  transcript: 'scribe_v3',
  separation: 'six_stems_v1'
} as const

/** Conservative preflight holds. The public price card is approximate for music. */
export const PRICE = {
  effect: (seconds: number) => Math.max(40, Math.ceil(40 * seconds)),
  music: (seconds: number) => Math.ceil(50 * seconds),
  stems: (seconds: number) => Math.ceil(50 * seconds),
  voice: (text: string) => Math.max(1, text.length),
  transcript: (seconds: number) => Math.max(30, Math.ceil(10 * seconds))
}

export type Alignment = {
  characters: string[]
  character_start_times_seconds: number[]
  character_end_times_seconds: number[]
}

export type Speech = {
  audio: Buffer
  alignment?: Alignment
  segments?: ElevenLabs.VoiceSegment[]
}

function speech(response: ElevenLabs.AudioWithTimestampsResponse): Speech {
  const timing = response.alignment ?? response.normalizedAlignment
  const alignment = timing && {
    characters: timing.characters,
    character_start_times_seconds: timing.characterStartTimesSeconds,
    character_end_times_seconds: timing.characterEndTimesSeconds
  }
  return { audio: Buffer.from(response.audioBase64, 'base64'), alignment }
}

function safeVoiceId(id: string) {
  if (!/^[A-Za-z0-9_-]{5,100}$/.test(id)) throw new AudioIssue('voice-id')
  return id
}

async function audioBytes(stream: ReadableStream<Uint8Array>) {
  return Buffer.from(await new Response(stream).arrayBuffer())
}

export class Provider {
  constructor(readonly book = new CreditBook()) {}

  protected async invoke<T>(call: Pricing, action: (sdk: ElevenLabsClient) => Promise<T>) {
    const { wrapped, receipt } = this.book.transport(call)
    const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js')
    let refused: unknown
    const sdk = new ElevenLabsClient({
      baseUrl: 'https://api.elevenlabs.io',
      // The real key is injected only inside CreditBook after validating the origin and path.
      apiKey: 'local-credit-gate',
      maxRetries: 0,
      timeoutInSeconds: call.agent || call.purpose.startsWith('live-') ? 12 : 160,
      fetch: async (input, init) => {
        try { return await wrapped(input, init) }
        catch (error) {
          // SDK 2.82 clears its deadline timer only for a resolved fetch. Preserve
          // the original failure, then let the SDK retire the pending timer.
          refused = error
          return Response.json({ detail: 'Request unavailable' }, { status: 400 })
        }
      }
    })
    try {
      const data = await action(sdk)
      return { data, ...receipt }
    } catch {
      if (refused instanceof AudioIssue) throw refused
      throw new AudioIssue('provider-response')
    }
  }

  async effects() {
    const { data } = await this.invoke({
      path: '/v1/audio-effects/catalog', params: {}, purpose: 'effects-catalog', reserve: 0
    }, client => client.audioEffects.getCatalog())
    const preferred = data.environments.find(env => /hall|cathedral|cave|cavern/i.test(env.environmentId + ' ' + env.name))
    return (preferred ?? data.environments.find(env => /room/i.test(env.environmentId)))?.environmentId
  }

  async design(name: string, description: string, text: string, seed: number, choice = 0) {
    if (!/^letsdig-[a-z-]+$/.test(name) || text.length < 100 || text.length > 1000) {
      throw new AudioIssue('invalid-design')
    }
    const params = { modelId: MODEL.design, voiceDescription: description, text, seed }
    const preview = await this.invoke({
      path: '/v1/text-to-voice/design', params, purpose: 'design-' + name, reserve: PRICE.voice(text)
    }, client => client.textToVoice.design(params))
    const preferred = preview.data.previews[choice]
    const generatedVoiceId = (preferred?.durationSecs > 0 ? preferred : preview.data.previews.find(p => p.durationSecs > 0))?.generatedVoiceId
    if (!generatedVoiceId) throw new AudioIssue('design-preview')
    const create = { voiceName: name, voiceDescription: description, generatedVoiceId }
    const saved = await this.invoke({
      path: '/v1/text-to-voice', params: create, purpose: 'save-' + name, reserve: 0
    }, client => client.textToVoice.create(create))
    return { name, id: safeVoiceId(saved.data.voiceId), credits: preview.debit + saved.debit }
  }

  effect(prompt: string, seconds: number, loop: boolean, attempt = 1, live = false, identity?: string) {
    if (!(seconds >= 0.5 && seconds <= 30)) throw new AudioIssue('effect-duration')
    const params = {
      text: prompt, durationSeconds: seconds, loop, promptInfluence: 0.65,
      modelId: MODEL.effect, outputFormat: 'mp3_44100_128'
    } as const
    return this.invoke({
      path: '/v1/sound-generation', params: { ...params, identity }, attempt,
      purpose: live ? 'live-signature' : 'effect', reserve: PRICE.effect(seconds)
    }, async client => audioBytes(await client.textToSoundEffects.convert(params)))
  }

  async music(prompt: string, seconds: number, detailed: boolean, attempt = 1) {
    if (!(seconds >= 3 && seconds <= 30)) throw new AudioIssue('music-duration')
    const planParams = { modelId: MODEL.music, prompt, musicLengthMs: Math.round(seconds * 1000) }
    const simple = { ...planParams, forceInstrumental: true, outputFormat: 'mp3_48000_192' } as const
    if (!detailed) {
      return this.invoke({
        path: '/v1/music', params: simple, attempt, purpose: 'music', reserve: PRICE.music(seconds)
      }, async client => audioBytes(await client.music.compose(simple)))
    }

    const proposal = await this.invoke({
      path: '/v1/music/plan', params: planParams, purpose: 'music-plan', reserve: 0
    }, client => client.music.compositionPlan.create(planParams))
    const plan = proposal.data
    const chunks = 'chunks' in plan
      ? plan.chunks.filter((x): x is ElevenLabs.GenerationChunkInput => 'positiveStyles' in x)
      : []
    // Discard unexpected references and durations. Never let a generated plan enlarge the hold.
    const within = chunks.every(c => c.durationMs >= 3000) &&
      chunks.reduce((n, c) => n + c.durationMs, 0) === planParams.musicLengthMs
    const params = within ? {
      modelId: MODEL.music, outputFormat: simple.outputFormat,
      compositionPlan: { chunks: chunks.map(c => ({
        durationMs: c.durationMs, text: '[Instrumental]', positiveStyles: c.positiveStyles,
        negativeStyles: [...(c.negativeStyles ?? []), 'vocals', 'drums']
      })) }
    } : simple
    return this.invoke({
      path: '/v1/music/detailed', params, attempt, purpose: 'music-detailed', reserve: PRICE.music(seconds)
    }, async client => {
      // SDK 2.82 wraps the stream in a parsed multipart response despite its generated .d.ts.
      const output: unknown = await client.music.composeDetailed(params)
      if (output && typeof output === 'object' && 'audio' in output && Buffer.isBuffer(output.audio)) {
        return output.audio as Buffer
      }
      throw new AudioIssue('music-multipart')
    })
  }

  stems(audio: Buffer, seconds: number) {
    const options = { stemVariationId: MODEL.separation, outputFormat: 'mp3_44100_128' } as const
    return this.invoke({
      path: '/v1/music/stem-separation', params: { ...options, audio: hash(audio) },
      purpose: 'music-stems', reserve: PRICE.stems(seconds)
    }, async client => audioBytes(await client.music.separateStems({
      ...options, file: new File([Uint8Array.from(audio)], 'letsdig-bed.mp3', { type: 'audio/mpeg' })
    })))
  }

  line(text: string, lang: Lang, voiceId: string, seed: number, room?: string, attempt = 1) {
    const voice = safeVoiceId(voiceId)
    const params = {
      modelId: MODEL.voice, text, languageCode: lang, seed, outputFormat: 'mp3_44100_128',
      audioEffects: room ? { environmentId: room, sendLevel: 0.12, distance: 0.08 } : undefined
    } as const
    return this.invoke({
      path: '/v1/text-to-speech/' + voice + '/with-timestamps', params, attempt,
      purpose: 'voice-' + lang, reserve: PRICE.voice(text)
    }, async client => speech(await client.textToSpeech.convertWithTimestamps(voice, params)))
  }

  dialogue(inputs: { text: string; voiceId: string }[], lang: Lang, seed: number, attempt = 1) {
    const joined = inputs.map(i => i.text).join('\n')
    if (joined.length >= 2000) throw new AudioIssue('dialogue-length')
    inputs.forEach(i => safeVoiceId(i.voiceId))
    const params = { modelId: MODEL.voice, inputs, languageCode: lang, seed, outputFormat: 'mp3_44100_128' } as const
    return this.invoke({
      path: '/v1/text-to-dialogue/with-timestamps', params, attempt,
      purpose: 'dialogue-' + lang, reserve: PRICE.voice(joined)
    }, async client => {
      const audio = await client.textToDialogue.convertWithTimestamps(params)
      return { ...speech(audio), segments: audio.voiceSegments }
    })
  }

  live(text: string, lang: Lang, voiceId: string, seed: number, room?: string) {
    const voice = safeVoiceId(voiceId)
    const params = {
      modelId: MODEL.live, text, languageCode: lang, seed, outputFormat: 'mp3_44100_128',
      audioEffects: room ? { environmentId: room, sendLevel: 0.17, distance: 0.12 } : undefined
    } as const
    return this.invoke({
      path: '/v1/text-to-speech/' + voice, params,
      purpose: 'live-voice-' + lang, reserve: PRICE.voice(text)
    }, async client => audioBytes(await client.textToSpeech.convert(voice, params)))
  }

  transcribe(audio: Buffer, lang: Lang, seconds: number) {
    const params = { modelId: MODEL.transcript, languageCode: lang, tagAudioEvents: false }
    return this.invoke({
      path: '/v1/speech-to-text', params: { ...params, audio: hash(audio) },
      purpose: 'transcribe-' + lang, reserve: PRICE.transcript(seconds)
    }, async client => {
      const response = await client.speechToText.convert({
        ...params, file: new File([Uint8Array.from(audio)], 'letsdig-voice.ogg', { type: 'audio/ogg' })
      })
      if (!('text' in response) || typeof response.text !== 'string') throw new AudioIssue('transcript-format')
      return response.text
    })
  }
}
