import { firstWordId, isDNA, type DNA } from '../core/dna.ts'
import { LINES, type Lang, type LineId, type Speaker, type Text } from '../core/lines.ts'
import { recordedRemark, type EchoFacts } from './facts.ts'
import type { Bus } from './score.ts'
import { colourBuffer } from './colour.ts'

type Alignment = { characters: string[], character_start_times_seconds: number[], character_end_times_seconds: number[] }
type Asset = {
  id: string, bus: Bus, duration: number, seconds: number, url: string, loop: boolean
  fallback: boolean, speaker?: Speaker, text?: string, lang?: Lang, line?: LineId
  alignment?: Alignment, loopFrames?: number
}
export type Clip = { buffer: AudioBuffer, alignment?: Alignment, origin: 'baked' | 'local' | 'fallback' | 'live' }
export type Born = { signature?: Clip, voice?: Clip, local?: Clip }
type ResponseBody = { signature?: string, voice?: string, words?: Text, fallback: boolean }
export const keyOf = (dna: DNA) => [dna.version, ...dna.alloy, dna.form, dna.grade, dna.seed].join('_')

const hostIsLocal = () => ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const path = (s: string) => s.startsWith('/') && !s.startsWith('//') && !s.includes('\\')
const post = (url: string, value: unknown, timeout = 4500) => fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  signal: AbortSignal.timeout(timeout), credentials: 'same-origin', redirect: 'error',
})

async function json(url: string, value: unknown, timeout: number): Promise<ResponseBody | undefined> {
  try {
    const result = await post(url, value, timeout)
    if (result.ok) return await result.json() as ResponseBody
  } catch { /* Optional live service. The player's timeline never waits. */ }
}

/** Isolate fetching and decoding from gesture handling and per-frame updates. */
export class Library {
  private hitReady: () => void = () => undefined
  readonly first = new Promise<void>(ok => { this.hitReady = ok })
  readonly samples = new Map<string, Clip>()
  readonly assets = new Map<string, Asset>()
  private readonly voices = new Map<string, Clip>()
  private readonly dna = new Map<string, Born>()
  private readonly requested = new Set<string>()
  private readonly decoded = new Map<string, Promise<Clip | undefined>>()
  private readonly decoder = new OfflineAudioContext(2, 1, 48_000)
  private ready?: Promise<void>
  private provider = false
  steel?: AudioBuffer
  readonly issues: string[] = []

  // Let Chrome prepare its media service while the scene is loading. Reuse
  // the first buffer, never play this element or send a second request.
  private prime(bytes:ArrayBuffer, mime:string|null) {
    if(typeof Audio==='undefined')return
    const el=new Audio()
    const src=URL.createObjectURL(new Blob([bytes],{type:mime??'audio/ogg'}))
    const drop=()=>URL.revokeObjectURL(src)
    el.addEventListener('loadeddata',drop,{once:true})
    el.addEventListener('error',drop,{once:true})
    el.preload='auto'
    el.src=src
    el.load()
  }

  private async decode(response: Response, origin: Clip['origin'], prime=false): Promise<Clip | undefined> {
    if (!response.ok || response.status === 204) return
    const bytes = await response.arrayBuffer()
    if (!bytes.byteLength || bytes.byteLength > 12 * 1024 * 1024) return
    if(prime)this.prime(bytes,response.headers.get('content-type'))
    return { buffer: await this.decoder.decodeAudioData(bytes), origin }
  }

  private async local(payload: unknown): Promise<Clip | undefined> {
    if (!hostIsLocal()) return
    try { return await this.decode(await post('/api/local-voice/play', payload, 8_000), 'local') }
    catch { /* Static builds and hosts without the local helper use the package. */ }
  }

  private async fetchAsset(a: Asset) {
    if (!path(a.url)) return
    try {
      const result = await this.decode(await fetch(a.url), a.fallback ? 'fallback' : 'baked', a.id==='anvil')
      if (!result) throw new Error('decode')
      if (a.alignment) result.alignment = a.alignment
      this.samples.set(a.id, result)
      if (a.id === 'anvil' && a.fallback) this.steel = colourBuffer(this.decoder, result.buffer, 'steel')
      if (a.speaker && a.line && a.lang && a.fallback) {
        const local = await this.local({ kind: 'line', line: a.line, lang: a.lang })
        if (local && a.speaker === 'kubit') local.buffer = colourBuffer(this.decoder, local.buffer, 'visor')
        if (local) this.voices.set(a.id, local)
      }
    } catch { this.issues.push(a.id) }
  }

  private async warm() {
    try {
      const list = await fetch('/audio/manifest.json', { cache:'no-cache' })
      const assets = Object.values((await list.json()).assets) as Asset[]
      for (const a of assets) this.assets.set(a.id, a)
      const priority = ['anvil','hammer','beat','crackle','rock','ping','birth','shimmer','voice.open.th','voice.open.en']
      const first = priority.flatMap(id => this.assets.has(id) ? [this.assets.get(id)!] : [])
      await Promise.all(first.slice(0, 3).map(a => this.fetchAsset(a)))
      this.hitReady()
      const rest = [...first.slice(3), ...assets.filter(a => !priority.includes(a.id))]
      let next = 0
      const worker = async () => {
        while (next < rest.length) await this.fetchAsset(rest[next++])
      }
      await Promise.all(Array.from({ length: 18 }, worker))
    } catch { this.issues.push('manifest'); this.hitReady() }
  }

  preload() { return this.ready ??= this.warm() }

  async checkProvider() {
    try {
      const status = await fetch('/api/audio/status', { signal: AbortSignal.timeout(1800) })
      this.provider = status.ok && (await status.json()).enabled === true
    } catch { this.provider = false }
  }

  line(id: LineId, lang: Lang, preferSpeech = true) {
    const key = 'voice.' + id + '.' + lang
    return (preferSpeech && this.voices.get(key)) || this.samples.get(key)
  }

  get localCount() { return this.voices.size }
  get enabled() { return this.provider }

  private async liveClip(url?: string) {
    if (!url || !path(url) || !url.startsWith('/api/audio/clip/')) return
    const cached = this.decoded.get(url)
    if (cached) return cached
    const request = fetch(url, { signal: AbortSignal.timeout(12_000), redirect: 'error' })
      .then(res => this.decode(res, 'live')).catch(() => undefined)
    this.decoded.set(url, request)
    const clip = await request
    if (!clip) this.decoded.delete(url)
    return clip
  }

  /** The Hall and ordinary strikes only pass 'replay'. This route is read-only. */
  prepare(dna: DNA, lang: Lang, mode: 'birth' | 'replay' | 'local', withSpeech: boolean) {
    if (!isDNA(dna)) return
    const key = keyOf(dna)
    const speechKey = key + '.' + lang
    const entry = this.dna.get(speechKey) ?? {}
    this.dna.set(speechKey, entry)
    // Every possible first phrase is packaged. A delayed birth request must
    // never switch a mastered character to Windows speech or read different words.
    const recorded = withSpeech && this.line(firstWordId(dna), lang, false)?.origin === 'baked'
    if (withSpeech && !recorded && !entry.voice && !entry.local && !this.requested.has('local:' + speechKey)) {
      this.requested.add('local:' + speechKey)
      void this.local({kind:'birth', dna, lang}).then(clip => { if (clip) entry.local = clip })
    }
    const tag = mode + ':' + speechKey
    if (mode === 'local' || this.requested.has(tag) || (mode === 'birth' && !this.provider)) return
    this.requested.add(tag)
    void json('/api/audio/' + mode, { dna, lang }, mode === 'birth' ? 36_000 : 2_000).then(async data => {
      if (!data) return
      const [signature, voice] = await Promise.all([this.liveClip(data.signature), this.liveClip(data.voice)])
      if (signature) this.dna.set(key, { signature })
      if (voice) entry.voice = voice
    })
  }

  spirit(dna: DNA, lang: Lang) {
    const entry = this.dna.get(keyOf(dna) + '.' + lang)
    const take = this.line(firstWordId(dna), lang, false)
    return entry?.voice ?? (take?.origin === 'baked' ? take : entry?.local ?? take)
  }

  signature(dna: DNA) { return this.dna.get(keyOf(dna))?.signature }

  async remark(facts: EchoFacts, lang: Lang, permit: boolean, fallback = recordedRemark(facts)) {
    const payload = { ...facts, lang }
    const recorded = this.line(fallback, lang, false)?.origin === 'baked'
    const local = recorded ? undefined : this.local(payload)
    if (permit && this.provider) {
      const generated = json('/api/audio/echo', payload, 7_500).then(data => this.liveClip(data?.voice))
      const quick = await Promise.race([
        generated, new Promise<undefined>(ok => setTimeout(() => ok(undefined), 420)),
      ])
      if (quick) return quick
    }
    if (!local) return
    return await Promise.race([local, new Promise<undefined>(ok => setTimeout(() => ok(undefined), 480))])
  }

  duration(id: LineId, lang: Lang) {
    return this.line(id, lang)?.buffer.duration ?? Math.max(1.6, LINES[id][lang].length * .066)
  }
}
