import { mkdir, readFile, unlink } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { atomicWrite, exclusive, hash, readJson, reason, writeJson } from '../../server/audio/files.ts'
import { PRICE, Provider } from '../../server/audio/provider.ts'
import { buildLibrary, library } from '../../server/audio/voices.ts'
import { applyEdits, budgetPlan, cues, fingerprints, type Cue } from './plan.ts'
import { Renderer, type Asset, plainScript, transcriptionModel } from './render.ts'

export type Manifest = {
  version: 1
  rate: 48000
  bpm: 100
  assets: Record<string, Asset>
  estimatedSinglePass: ReturnType<typeof budgetPlan>
  designs: { name: string; credits: number }[]
  transcriptionModel: string
  discrepancies: string[]
  unverifiedLines: string[]
  credits: number
  fallback: number
  warnings: string[]
}

export type BakeOptions = {
  api?: Provider
  root?: string
  items?: Cue[]
  forceLocal?: boolean
  edits?: string
  retry?: boolean
  scratch?: string
  progress?: (message: string) => void
}

async function valid(asset: Asset, root: string) {
  if (!/^\/audio\/[\w.-]+\.(?:ogg|flac)$/.test(asset.url)) return false
  try { return hash(await readFile(join(root, basename(asset.url)))) === asset.sha256 }
  catch { return false }
}

/** Hash and check all local bytes before touching the subscription endpoint. */
export async function bake(options: BakeOptions = {}) {
  const api = options.api ?? new Provider()
  const before = api.book.requests
  const root = options.root ?? 'public/audio'
  const scratch = options.scratch ?? 'work/bake/pcm'
  const log = options.progress ?? (() => undefined)
  const manifestFile = join(root, 'manifest.json')
  return exclusive(api.book.dir, 'bake', async () => {
    if (options.edits) await applyEdits(options.edits)
    const items = options.items ?? cues()
    const key = await fingerprints()
    const old = await readJson<Manifest | null>(manifestFile, null)
    const keep: Record<string, Asset> = {}
    const plan: Cue[] = []
    const transcripts: Asset[] = []
    let blocked = options.forceLocal ? 'offline' : api.book.blocked
    for (const cue of items) {
      const asset = old?.assets[cue.id]
      const tryProvider = !blocked && asset?.fallback && (options.retry ||
        ['missing-key', 'no-starting-quota', 'daily-cap-zero', 'offline'].includes(asset.fallbackReason ?? ''))
      if (asset && !tryProvider && asset.key === key(cue, asset.fallback) && await valid(asset, root)) {
        keep[cue.id] = asset
        if (options.retry && !blocked && !asset.fallback && asset.check === 'unverified') transcripts.push(asset)
      } else plan.push(cue)
    }

    if (!plan.length && !transcripts.length && old && Object.keys(old.assets).length === items.length) {
      return { manifest: old, rendered: 0, requests: api.book.requests - before, blocked }
    }
    await mkdir(root, { recursive: true })
    const warnings: string[] = []
    const estimate = budgetPlan(plan)
    for (const asset of transcripts) estimate.transcription += PRICE.transcript(asset.duration)
    let slots = 0
    if (!blocked) {
      try {
        const status = await api.book.estimate(estimate)
        slots = status.slots
        log('Preflight holds ' + status.total + ' credits with ' + status.available + ' available.')
        if (!status.available) blocked = 'insufficient-credits'
      } catch (error) { blocked = reason(error); warnings.push(blocked) }
    }
    if (blocked) log('Local audio enabled (' + blocked + ').')
    // A missing transcript is not a reason to purchase another voice take.
    for (const asset of transcripts) {
      if (blocked || asset.bus !== 'voice') continue
      try {
        const bytes = await readFile(join(root, basename(asset.url)))
        const result = await api.transcribe(bytes, asset.lang, asset.duration)
        asset.check = plainScript(result.data) === plainScript(asset.text) ? 'match' : 'review'
        asset.transcription = result.data
        if (!asset.requests.includes(result.id)) {
          asset.requests.push(result.id)
          asset.credits += result.debit
          if (!result.reported) asset.estimated = true
        }
      } catch (error) { warnings.push(asset.id + ' transcription failed with ' + reason(error)) }
    }
    const voices = await library(api.book.dir)
    const renderer = new Renderer(api, voices, Object.values(keep), scratch)
    let initialized = false
    for (const [index, cue] of plan.entries()) {
      // Reserve the first eleven priority sounds before spending a credit on extra voices.
      if (!blocked && cue.bus === 'voice' && !initialized) {
        initialized = true
        Object.assign(voices, await buildLibrary(api, slots, warnings))
      }
      const { asset, bytes } = await renderer.render(cue, blocked, key, Object.values(keep), root)
      await atomicWrite(join(root, basename(asset.url)), bytes)
      keep[cue.id] = asset
      if (index < 2 || (index + 1) % 10 === 0) log((index + 1) + ' of ' + plan.length + ' ' + cue.id + ' ' + asset.model)
    }

    const assets = Object.fromEntries(items.map(cue => [cue.id, keep[cue.id]]))
    const list = Object.values(assets)
    const designs = [...new Map([...(old?.designs ?? []), ...Object.values(voices.voices)]
      .map(({ name, credits }) => [name, { name, credits }])).values()]
    const manifest: Manifest = {
      version: 1, rate: 48000, bpm: 100, assets, designs, transcriptionModel,
      estimatedSinglePass: budgetPlan(items),
      discrepancies: list.filter(a => a.check === 'review').map(a => a.id),
      unverifiedLines: list.filter(a => a.check === 'unverified').map(a => a.id),
      credits: list.reduce((n, a) => n + a.credits, 0) + designs.reduce((n, d) => n + d.credits, 0),
      fallback: list.filter(a => a.fallback).length,
      warnings: [...warnings, ...renderer.warnings]
    }
    await writeJson(manifestFile, manifest)
    // Prune only exact previously published renders whose digest still agrees with the manifest.
    for (const asset of Object.values(old?.assets ?? {})) {
      if (assets[asset.id]?.url === asset.url || !await valid(asset, root)) continue
      const prefix = '/audio/' + asset.id + '.' + asset.sha256.slice(0, 16)
      if (asset.url === prefix + '.ogg' || asset.url === prefix + '.flac') {
        await unlink(join(root, basename(asset.url)))
      }
    }
    return { manifest, rendered: plan.length, requests: api.book.requests - before, blocked }
  }, 500)
}
