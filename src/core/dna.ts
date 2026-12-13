import type { Text } from './lines.ts'

export type DNA = { alloy: number[]; form: number; grade: number; seed: number; version: 1 }
export const ORES = [
  { en: 'Chimeglass', th: 'แก้วกังวาน', note: 'C4', hue: '#50f6dc', mid: '#02bbbd', price: 3, pitch: 0, frequency: 261.626 },
  { en: 'Sunbrass', th: 'ทองตะวัน', note: 'E4', hue: '#ffca58', mid: '#e5751e', price: 5, pitch: 4, frequency: 329.628 },
  { en: 'Moonpearl', th: 'มุกจันทรา', note: 'G4', hue: '#a9adff', mid: '#7566e8', price: 9, pitch: 7, frequency: 391.995 },
  { en: 'Night Opal', th: 'โอปอลราตรี', note: 'F♯4', hue: '#ff78ac', mid: '#e33674', price: 16, pitch: 6, frequency: 369.994 },
] as const
export const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0)
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
export function hash(n: number): number {
  n = Math.imul(n ^ n >>> 16, 0x7feb352d)
  n = Math.imul(n ^ n >>> 15, 0x846ca68b)
  return (n ^ n >>> 16) >>> 0
}
export function isDNA(value: unknown): value is DNA {
  if (!value || typeof value !== 'object') return false
  const d = value as DNA
  return d.version === 1 && d.form === 0 && Number.isInteger(d.grade) && d.grade >= 1 && d.grade <= 5 &&
    Number.isInteger(d.seed) && d.seed >= 0 && d.seed <= 0xffffffff &&
    Array.isArray(d.alloy) && d.alloy.length === 4 && d.alloy.every(x => Number.isInteger(x) && x >= 0 && x <= 16) && sum(d.alloy) === 16
}

/** Largest remainders. Ties break by ore id. Each nonempty input gets at least one step (max input 12). */
export function quantize(input: number[]): number[] {
  const total = sum(input)
  if (input.length !== 4 || !input.every(x => Number.isInteger(x) && x >= 0) || total < 1 || total > 16) {
    throw new RangeError('Use 1 to 16 whole units of ore')
  }
  const weights = input.map(x => Math.floor(16 * x / total))
  const order = input.map((x, i) => ({ i, remainder: 16 * x % total })).sort((a, b) => b.remainder - a.remainder || a.i - b.i)
  const left = 16 - sum(weights)
  for (let i = 0; i < left; i++) weights[order[i].i]++
  return weights
}

export function chord(weights: number[]): 'purity'|'harmony'|'discord' {
  const pitches = ORES.filter((_, i) => weights[i] > 0).map(o => o.pitch)
  if (pitches.length === 1) return 'purity'
  // The untempered second, semitone or tritone makes a discord.
  return pitches.some(p => pitches.some(q => [1, 2, 6].includes(Math.abs(q - p)))) ? 'discord' : 'harmony'
}

export function imprint(d: DNA) {
  return hash(d.alloy.reduce((n, v) => 17 * n + v, 0) ^ d.seed ^ (d.grade << 24) ^ (d.form << 28) ^ d.version)
}
export function stats(d: DNA) {
  if (!isDNA(d)) throw new RangeError('Invalid pick DNA')
  const [glass, brass, pearl, opal] = d.alloy
  const trait = chord(d.alloy)
  const dominant = d.alloy.indexOf(Math.max(...d.alloy))
  const roll = imprint(d)
  // The paid roll is visible before the performance. Mixing or scoring can't reroll it for free.
  const gift = (['breeze', 'vein', 'pulse', 'edge'] as const)[hash(d.seed ^ 0x6eca43a5) & 3]
  return {
    trait, gift, dominant,
    power: 2.1 + .23 * d.grade + .032 * brass + .065 * opal + (gift === 'edge' ? .35 : 0),
    window: .109 + glass * .0018 + (trait === 'harmony' ? .021 : 0) + (gift === 'pulse' ? .018 : 0),
    strikeAir: .68 - pearl * .014 - (gift === 'breeze' ? .12 : 0),
    bonus: .04 + d.grade * .019 + (gift === 'vein' ? .11 : 0) + (trait === 'purity' ? .13 : 0),
    tint: ORES[dominant].hue, roll,
  }
}

const roots = [
  [['Glass','แก้ว'],['Chime','ระฆัง'],['Dew','หยาดน้ำ'],['Tide','คลื่น']],
  [['Sun','ตะวัน'],['Brass','ทอง'],['Ember','เปลวไฟ'],['Dawn','รุ่งอรุณ']],
  [['Moon','จันทร์'],['Pearl','มุก'],['Star','ดารา'],['Mist','สายหมอก']],
  [['Night','ราตรี'],['Hush','ความเงียบ'],['Shade','เงา'],['Dusk','สนธยา']],
]
const endings = [
  ['song','บทเพลงแห่ง'], ['wake','รอยตื่นแห่ง'], ['fall','สายฝนแห่ง'], ['keeper','ผู้พิทักษ์แห่ง'],
  ['whisper','เสียงกระซิบแห่ง'], ['heart','หัวใจแห่ง'], ['weaver','ผู้ทอแสงแห่ง'], ['caller','เสียงเรียกแห่ง'],
]
export function nameOf(d: DNA, reroll = 0): Text {
  const { dominant, roll } = stats(d)
  const ix = ((roll >>> 5) + (reroll % 32) * 13) & 31
  const [a, b] = roots[dominant][ix >> 3]
  const [c, e] = endings[ix & 7]
  return { en: a + c, th: e + b }
}
export function firstWords(d: DNA): Text {
  const { dominant, roll } = stats(d)
  const words = [
    [['I remember every echo.', 'ข้าจำได้ทุกเสียงสะท้อน'], ['Let the stone sing.', 'ให้หินได้ขับขานเถิด']],
    [['I carry the morning fire.', 'ข้าพาไฟยามเช้ามาด้วย'], ['Strike a little sun.', 'ตีประกายตะวันขึ้นมาสิ']],
    [['The moon taught me this song.', 'จันทร์สอนเพลงนี้ให้ข้า'], ['I hear a river in the stone.', 'ข้าได้ยินสายน้ำในหิน']],
    [['Even the dark has a voice.', 'แม้ความมืดก็มีเสียง'], ['I can break the silence.', 'ข้าจะทลายความเงียบเอง']],
  ]
  const [en, th] = words[dominant][(roll >> 4) & 1]
  return { en, th }
}
