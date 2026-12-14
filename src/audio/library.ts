import { requestLimit } from '../network.ts'
import { asset,publicBuild } from '../assets.ts'
import { forDecoder } from './paths.ts'
import { firstWordId, isDNA, type DNA } from '../core/dna.ts'
import { LINES, type Lang, type LineId, type Speaker, type Text } from '../core/lines.ts'
import { recordedRemark, type EchoFacts } from './facts.ts'
import type { Bus, Scene } from './score.ts'
import { firstHits, opening, upcoming, voiceId } from './loading.ts'
import { colourBuffer } from './colour.ts'
import { Codecs } from './codecs.ts'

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
  signal: requestLimit(timeout), credentials: 'same-origin', redirect: 'error',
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
  private context?: OfflineAudioContext
  private get decoder(){return this.context??=new OfflineAudioContext(2,1,48_000)}
  private readonly codecs = new Codecs()
  private readonly loading = new Map<string,Promise<void>>()
  private manifest?: Promise<void>
  private openingReady?: Promise<void>
  private fullReady?: Promise<void>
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
    if (!path(a.url)) { this.issues.push(a.id);return }
    try {
      const result = await this.codecs.read(a,this.decoder,async url=>{
        const response = await fetch(forDecoder(url),{signal:requestLimit(20_000),redirect:'error'})
        return this.decode(response, a.fallback ? 'fallback' : 'baked', a.id==='anvil')
      })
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

  private async readManifest() {
    try {
      const list = await fetch(asset('/audio/manifest.json'), { cache:publicBuild?'default':'no-cache',signal:requestLimit(9_000),redirect:'error' })
      if (!list.ok) throw new Error('manifest')
      const assets = Object.values((await list.json()).assets) as Asset[]
      for (const a of assets) this.assets.set(a.id, a)
    } catch { this.issues.push('manifest') }
  }

  /** Share an in-flight fetch between a direct action, scene warmup and Stage. */
  catalog(){return this.manifest??=this.readManifest()}

  async ensure(id:string) {
    if(!this.manifest)this.manifest=this.readManifest()
    if(!this.assets.size)await this.manifest
    const asset=this.assets.get(id)
    if(!asset)return
    const active=this.loading.get(id)
    if(active)return active
    const task=this.fetchAsset(asset)
    this.loading.set(id,task)
    return task
  }

  private async load(ids:string[], parallel:number) {
    let next=0
    const work=async()=>{
      while(next<ids.length)await this.ensure(ids[next++])
    }
    await Promise.all(Array.from({length:Math.min(parallel,ids.length)},work))
  }

  private async warm(full:boolean,lang:Lang) {
    await (this.manifest ??= this.readManifest())
    try { await this.load(firstHits,firstHits.length) }
    finally { this.hitReady() }
    const initial=opening(lang)
    const ids=full ? Array.from(new Set([...initial,...this.assets.keys()])) : initial
    if(full){await this.load(ids,18);return}
    // Reserve bandwidth for the character rigs, not the longer loops.
    // All three attack clips are already ready. The short live cues lead.
    await this.load(ids.filter(id=>!this.assets.get(id)?.loop),3)
    await this.load(ids.filter(id=>this.assets.get(id)?.loop),2)
  }

  preload(full=true,lang:Lang='th') {
    if(full)return this.fullReady ??= this.warm(true,lang)
    return this.fullReady ?? (this.openingReady ??= this.warm(false,lang))
  }

  stream(scene:Scene,depth:number,lang:Lang) {
    if(this.fullReady)return
    void this.first.then(()=>this.load(upcoming(scene,depth,lang).filter(id=>!this.loading.has(id)),4))
  }

  async checkProvider() {
    try {
      const status = await fetch('/api/audio/status', { signal: requestLimit(1800) })
      this.provider = status.ok && (await status.json()).enabled === true
    } catch { this.provider = false }
  }

  line(id: LineId, lang: Lang, preferSpeech = true) {
    const key = voiceId(id,lang)
    return (preferSpeech && this.voices.get(key)) || this.samples.get(key)
  }

  get localCount() { return this.voices.size }
  get enabled() { return this.provider }

  private async liveClip(url?: string) {
    if (!url || !path(url) || !url.startsWith('/api/audio/clip/')) return
    const cached = this.decoded.get(url)
    if (cached) return cached
    const request = fetch(url, { signal: requestLimit(12_000), redirect: 'error' })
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
    const cue = voiceId(firstWordId(dna),lang)
    const recorded = withSpeech && (this.assets.get(cue)?.fallback === false || this.samples.get(cue)?.origin === 'baked')
    if(recorded && !this.samples.has(cue))void this.ensure(cue)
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
    const cue = voiceId(fallback,lang)
    const recorded = this.assets.get(cue)?.fallback === false || this.samples.get(cue)?.origin === 'baked'
    if(recorded && !this.samples.has(cue))await this.ensure(cue)
    const local = recorded ? undefined : this.local(payload)
    if (!publicBuild && permit && this.provider) {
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
    return this.line(id, lang)?.buffer.duration ?? this.assets.get(voiceId(id,lang))?.duration ??
      Math.max(1.6, LINES[id][lang].length * .066)
  }
}
