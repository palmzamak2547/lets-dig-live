import { join } from 'node:path'
import { readJson, writeJson, reason } from './files.ts'
import type { Provider } from './provider.ts'
import type { Speaker } from '../../src/core/lines.ts'

type Slot = Speaker | 'bronze'
export type Library = {
  room?: string
  voices: Partial<Record<Slot, { name: string; id: string; credits: number }>>
}

// Zero-based takes selected by listening to the original Thai auditions.
const takes: Record<Slot, number> = { echo: 1, kubit: 1, spirit: 0, bronze: 1 }

export const DESIGNS: { slot: Slot; description: string; preview: string }[] = [
  {
    slot: 'echo',
    description: 'Warm Thai man in his late twenties, friendly market-stall wit, soft smile and clear consonants. Bright but unhurried. Natural Bangkok Thai, easy English. Studio recording.',
    preview: 'รับอะไรดีครับ ลองฟังเสียงแก้วใสกับเสียงระฆังดูสิ เสียงแรกเหมือนหยดน้ำ เสียงถัดไปเหมือนแสงแดด คราวนี้ขุดช้า ๆ ตามจังหวะนะครับ'
  },
  {
    slot: 'kubit',
    description: 'An inquisitive young adult Thai explorer. Light, agile and melodic, quick but precise, with a spring in each question. Native Thai and expressive English. Clean close mic.',
    preview: 'เสียงใครร้องเพลงอยู่ข้างล่างนั่นนะ หรือว่าจะเป็นเสียงหิน ลองฟังดูอีกทีสิ คราวนี้ผมได้ยินเสียงตอบมาจากอีกฝั่งด้วย'
  },
  {
    slot: 'spirit',
    description: 'An ancient glass spirit, an adult woman with a silver contralto, calm authority and a hint of breath. Native Thai, fluent in English. Intimate clear speech without effects.',
    preview: 'เสียงใสในหินก้อนนี้รอเจ้ามานานแล้ว เมื่อเจ้าวางมือลงบนเหล็ก จงฟังให้ดี เสียงที่ได้ยินคือเพลงแรกของข้า และเป็นเพลงของเจ้าด้วย'
  },
  {
    slot: 'bronze',
    description: 'An old brass spirit, deep warm bass, resonant and measured with gentle humor. Natural Thai and clear English. Quiet and powerful rather than theatrical. Studio dry.',
    preview: 'ข้าจำเสียงระฆังใบแรกได้ ตอนนั้นทั้งโลกยังเงียบสนิท ลองเคาะเบา ๆ หนึ่งครั้ง แล้วเจ้าจะได้ยินเสียงจากก้นบึ้งของภูเขา'
  }
]

export function library(dir: string) {
  return readJson<Library>(join(dir, 'voices.json'), { voices: {} })
}

/** No runtime caller invokes this method. There is no deletion, renaming or replacement. */
export async function buildLibrary(api: Provider, slots: number, warnings: string[]) {
  const current = await library(api.book.dir)
  const save = () => writeJson(join(api.book.dir, 'voices.json'), current)
  if (!current.room) {
    try { current.room = await api.effects() }
    catch (e) { warnings.push('effects-catalog/' + reason(e)) }
  }
  for (const [index, item] of DESIGNS.entries()) {
    if (current.voices[item.slot]) continue
    if (slots < 1) { warnings.push('no-slot/' + item.slot); continue }
    try {
      current.voices[item.slot] = await api.design('letsdig-' + item.slot, item.description, item.preview, 31415 + index, takes[item.slot])
      slots--
      await save()
    } catch (error) { warnings.push('voice-' + item.slot + ' failed with ' + reason(error)) }
  }
  await save()
  return current
}
