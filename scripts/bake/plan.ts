import { readFile } from 'node:fs/promises'
import { LINES, usesBronzeVoice, type Lang, type Speaker, type LineId } from '../../src/core/lines.ts'
import { AudioIssue, hash, readJson, writeJson } from '../../server/audio/files.ts'
import { PRICE, MODEL } from '../../server/audio/provider.ts'
import { DESIGNS } from '../../server/audio/voices.ts'
import { catalog, type SoundSpec } from '../sound/catalog.ts'
import { TARGETS } from './master.ts'

export type Voice = {
  id: string
  bus: 'voice'
  prompt: string
  text: string
  lang: Lang
  line: LineId
  speaker: Speaker
  loop: false
  seconds: number
}
export type Cue = SoundSpec | Voice

const tags: Partial<Record<LineId, string>> = {
  open: '[whispering]', low: '[breathless]', rich: '[excited]',
  awaken: '[whispering]', vista: '[awed]', monster: '[urgent]',
  brass: '[awed]', hush: '[whispering]', below: '[whispering]', last: '[excited]'
}
export const exchange = ['who', 'meet'] as const
const lead: LineId[] = ['open', 'who', 'meet', 'ping', 'low', 'awaken', 'boss', 'vista', 'shop']
const motherlodes = new Set(['bossBed', 'brassBossBed', 'hushBossBed'])
export const detailedMusic = (cue: Cue) => cue.bus === 'music' && motherlodes.has(cue.id)

export function cues(): Cue[] {
  const voices = (ids: LineId[]) => ids.flatMap(line => (['th', 'en'] as const).map(lang => {
    const { speaker, [lang]: text } = LINES[line]
    return {
      id: 'voice.' + line + '.' + lang, bus: 'voice', text, speaker, line, lang, loop: false,
      prompt: tags[line] ? tags[line] + ' ' + text : text, seconds: 4
    } as Voice
  }))
  return [
    ...catalog.slice(0, 11),
    ...voices(lead),
    ...catalog.slice(11),
    ...voices((Object.keys(LINES) as LineId[]).filter(id => !lead.includes(id)))
  ]
}

export function budgetPlan(items: Cue[]) {
  const dialogue = new Set<Lang>()
  const plan = {
    scenes: 0, music: 0, stems: 0, voices: 0, transcription: 0,
    designs: items.some(item => item.bus === 'voice')
      ? DESIGNS.reduce((n, d) => n + PRICE.voice(d.preview), 0) : 0
  }
  for (const cue of items) {
    if (cue.bus === 'voice') {
      if (cue.line === 'who' || cue.line === 'meet') {
        // One shared purchase even if only a single side of a recording needs repair.
        if (!dialogue.has(cue.lang)) plan.voices += PRICE.voice(exchange.map(id => LINES[id][cue.lang]).join('\n'))
        dialogue.add(cue.lang)
      } else plan.voices += PRICE.voice(cue.prompt)
      plan.transcription += PRICE.transcript(cue.seconds)
    } else if (cue.bus === 'music') {
      plan.music += PRICE.music(cue.seconds)
      if (detailedMusic(cue)) plan.stems += PRICE.stems(cue.seconds)
    } else plan.scenes += PRICE.effect(cue.seconds)
  }
  return plan
}

export function intendedModel(cue: Cue) {
  return cue.bus === 'voice' ? MODEL.voice : cue.bus === 'music' ? MODEL.music : MODEL.effect
}

export async function fingerprints() {
  const source = await readFile('scripts/sound/synth.ts', 'utf8')
  const fallbackRevision = hash(Buffer.from(source.replace(/\r\n/g, '\n')))
  return (cue: Cue, fallback: boolean) => hash({
    format: cue.loop ? '48k/flac/v1' : '48k/ogg/v1',
    cue,
    target: TARGETS[cue.bus],
    model: intendedModel(cue),
    settings: cue.bus === 'voice' ? {
      designs: DESIGNS.map(d => d.description),
      ...(usesBronzeVoice(cue.line) ? { voice: 'bronze' } : {}),
      transcript: MODEL.transcript,
      dialogue: cue.line === 'who' || cue.line === 'meet' ? exchange.map(id => LINES[id][cue.lang]) : undefined
    } : cue.bus === 'music' ? {
      loopMix: 2, forceInstrumental: true, detailed: detailedMusic(cue), stems: detailedMusic(cue) ? MODEL.separation : undefined
    } : { promptInfluence: .65, ...(cue.hz ? { mineral: 2 } : {}) },
    fallbackRevision: fallback ? fallbackRevision : undefined
  })
}

type Edits = Partial<Record<LineId, Partial<Record<Lang, string>>>>

export function parseEdits(encoded: string): Edits {
  if (!/^[A-Za-z0-9_-]{1,65536}$/.test(encoded)) throw new AudioIssue('invalid-edits')
  const input = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
  if (!input || Array.isArray(input) || typeof input !== 'object') throw new AudioIssue('invalid-edits')
  for (const [id, patch] of Object.entries(input)) {
    if (!Object.hasOwn(LINES, id) || !patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new AudioIssue('invalid-line')
    }
    for (const [lang, text] of Object.entries(patch)) {
      if ((lang !== 'th' && lang !== 'en') || typeof text !== 'string' || text.length > 240 ||
          !text.trim() || /[\u0000-\u001f<>[\]]/u.test(text)) throw new AudioIssue('invalid-script')
    }
  }
  return input
}

/** Reviewed clipboard edits are applied only in the operator's terminal. */
export async function applyEdits(encoded: string) {
  const path = 'src/audio/lineEdits.json'
  const edits = await readJson<Edits>(path, {})
  const input = parseEdits(encoded)
  for (const id of Object.keys(input) as LineId[]) {
    const patch = input[id]!
    edits[id] = { ...edits[id], ...patch }
    Object.assign(LINES[id], patch)
  }
  await writeJson(path, edits)
}
