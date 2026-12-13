import type { Text } from './lines.ts'

export type DNA = { alloy: number[]; form: number; grade: number; seed: number; version: 1 | 2 }
export const ORES = [
  { en: 'Chimeglass', th: 'แก้วกังวาน', note: 'C4', hue: '#50f6dc', mid: '#02bbbd', price: 3, pitch: 0, frequency: 261.626 },
  { en: 'Sunbrass', th: 'ทองตะวัน', note: 'E4', hue: '#ffca58', mid: '#e5751e', price: 5, pitch: 4, frequency: 329.628 },
  { en: 'Moonpearl', th: 'มุกจันทรา', note: 'G4', hue: '#a9adff', mid: '#7566e8', price: 9, pitch: 7, frequency: 391.995 },
  { en: 'Night Opal', th: 'โอปอลราตรี', note: 'F♯4', hue: '#ff78ac', mid: '#e33674', price: 16, pitch: 6, frequency: 369.994 },
  { en: 'Bell Copper', th: 'ทองแดงระฆัง', note: 'D4', hue: '#ff9166', mid: '#c6502c', price: 18, pitch: 2, frequency: 293.665 },
  { en: 'Kiln Amber', th: 'อำพันเตาไฟ', note: 'A3', hue: '#fff568', mid: '#e9a30c', price: 22, pitch: -3, frequency: 220 },
  { en: 'Steam Jade', th: 'หยกไอน้ำ', note: 'B3', hue: '#79ffac', mid: '#0ac689', price: 30, pitch: -1, frequency: 246.942 },
  { en: 'Heartfire', th: 'เพลิงใจ', note: 'C♯4', hue: '#ff5055', mid: '#df1b36', price: 42, pitch: 1, frequency: 277.183 },
  { en: 'Hushsteel', th: 'เหล็กไร้เสียง', note: 'F3', hue: '#97bbff', mid: '#4768ca', price: 48, pitch: -7, frequency: 174.614 },
  { en: 'Void Salt', th: 'เกลือห้วงลึก', note: 'A♭3', hue: '#d495ff', mid: '#7d39cf', price: 61, pitch: -4, frequency: 207.652 },
  { en: 'Sleep Quartz', th: 'ผลึกนิทรา', note: 'B♭3', hue: '#85ecff', mid: '#15b2ef', price: 82, pitch: -2, frequency: 233.082 },
  { en: 'Last Light', th: 'แสงสุดท้าย', note: 'E♭4', hue: '#fffbe6', mid: '#ffd474', price: 135, pitch: 3, frequency: 311.127 },
] as const
export const FORMS = [
  {en:'Pick', th:'อีเต้อ'}, {en:'Drill', th:'สว่าน'}, {en:'Hammer', th:'ค้อน'},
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
  const count=d.version===1 && d.form===0?4:
    d.version===2 && Number.isInteger(d.form) && d.form>=0 && d.form<FORMS.length?ORES.length:0
  return count > 0 && Number.isInteger(d.grade) && d.grade >= 1 && d.grade <= 5 &&
    Number.isInteger(d.seed) && d.seed >= 0 && d.seed <= 0xffffffff &&
    Array.isArray(d.alloy) && d.alloy.length === count && d.alloy.every(x => Number.isInteger(x) && x >= 0 && x <= 16) && sum(d.alloy) === 16
}

/** Largest remainders. Ties break by ore id. Each nonempty input gets at least one step (max input 12). */
export function quantize(input: number[]): number[] {
  const total = sum(input)
  if ((input.length !== 4 && input.length !== ORES.length) || !input.every(x => Number.isInteger(x) && x >= 0) || total < 1 || total > 16) {
    throw new RangeError('Use 1 to 16 whole units of ore')
  }
  return shares(input,total,16)
}

/** Re-apportion the encoded sixteenths for the HUD only. */
export function alloyPercentages(alloy: number[]) {
  return shares(alloy,16,100)
}
function shares(input:number[],total:number,units:number) {
  const weights = input.map(x => Math.floor(units * x / total))
  const order = input.map((x, i) => ({ i, remainder: units * x % total })).sort((a, b) => b.remainder - a.remainder || a.i - b.i)
  const left = units - sum(weights)
  for (let i = 0; i < left; i++) weights[order[i].i]++
  return weights
}

export function chord(weights: number[]): 'purity'|'harmony'|'discord' {
  const pitches = ORES.filter((_, i) => weights[i] > 0).map(o => o.pitch)
  if (pitches.length === 1) return 'purity'
  // Close seconds, their inversions, and the tritone beat against one another.
  return pitches.some(p => pitches.some(q => [1, 2, 6, 10, 11].includes(Math.abs(q - p)%12))) ? 'discord' : 'harmony'
}

export function imprint(d: DNA) {
  return hash(d.alloy.reduce((n, v) => Math.imul(17,n) + v, 0) ^ d.seed ^ (d.grade << 24) ^ (d.form << 28) ^ d.version)
}
export function stats(d: DNA) {
  if (!isDNA(d)) throw new RangeError('Invalid pick DNA')
  const [glass, brass, pearl, opal, copper=0, amber=0, jade=0, fire=0, steel=0, salt=0, quartz=0, light=0] = d.alloy
  const depthPower=.211*copper+.28*amber+.265*jade+.352*fire+.409*steel+.47*salt+.532*quartz+.62*light
  const trait = chord(d.alloy)
  const dominant = d.alloy.indexOf(Math.max(...d.alloy))
  const roll = imprint(d)
  // The paid roll is visible before the performance. Mixing or scoring can't reroll it for free.
  const gift = (['breeze', 'vein', 'pulse', 'edge'] as const)[hash(d.seed ^ 0x6eca43a5) & 3]
  const power=2.1 + .23 * d.grade + .032 * brass + .065 * opal + depthPower + (gift === 'edge' ? .35 : 0)
  return {
    trait, gift, dominant,
    power: d.version===2?Math.round(power*100)/100:power,
    window: .109 + (glass+jade+quartz) * .0018 + (trait === 'harmony' ? .021 : 0) + (gift === 'pulse' ? .018 : 0),
    strikeAir: .68 + d.form*.071 - (pearl+copper+salt) * .014 - (gift === 'breeze' ? .12 : 0),
    bonus: .04 + d.grade * .019 + (fire+light)*.005 + (gift === 'vein' ? .11 : 0) + (trait === 'purity' ? .13 : 0),
    tint: ORES[dominant].hue, roll,
  }
}

const roots = [
  [['Glass','แก้ว'],['Chime','ระฆัง'],['Dew','หยาดน้ำ'],['Tide','คลื่น']],
  [['Sun','ตะวัน'],['Brass','ทอง'],['Ember','เปลวไฟ'],['Dawn','รุ่งอรุณ']],
  [['Moon','จันทร์'],['Pearl','มุก'],['Star','ดารา'],['Mist','สายหมอก']],
  [['Night','ราตรี'],['Hush','ความเงียบ'],['Shade','เงา'],['Dusk','สนธยา']],
  [['Bell','ระฆังยักษ์'],['Copper','ทองแดง'],['Rust','สนิม'],['Echo','เสียงก้อง']],
  [['Kiln','เตาไฟ'],['Honey','น้ำผึ้ง'],['Glow','ประกายไฟ'],['Coal','ถ่านแดง']],
  [['Jade','หยก'],['Rain','สายฝน'],['Fern','เฟิร์น'],['Steam','ไอน้ำ']],
  [['Fire','เพลิง'],['Spark','สะเก็ดไฟ'],['Pyre','กองไฟ'],['Flare','เปลวแสง']],
  [['Still','ความสงัด'],['Iron','เหล็ก'],['Frost','น้ำค้างแข็ง'],['Steel','คมเหล็ก']],
  [['Salt','ผลึกเกลือ'],['Deep','ห้วงลึก'],['Wave','เกลียวคลื่น'],['Brine','ทะเล']],
  [['Dream','ความฝัน'],['Snow','หิมะ'],['Sleep','นิทรา'],['Cloud','เมฆา']],
  [['Light','แสง'],['Day','กลางวัน'],['Sky','ฟ้า'],['Life','ชีวิต']],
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
    [['Ring the sleeping bells.', 'ปลุกระฆังที่หลับใหล'], ['I heard the first bell.', 'ข้าได้ยินระฆังใบแรก']],
    [['I keep the embers warm.', 'ข้าจะรักษาไฟไว้'], ['My light is yours.', 'แสงของข้าเป็นของเจ้า']],
    [['I remember the rain.', 'ข้ายังจำเสียงฝนได้'], ['Let the steam rise.', 'ให้ไอน้ำลอยขึ้นไป']],
    [['My heart is a furnace.', 'หัวใจข้าคือเตาหลอม'], ['I was born in flame.', 'ข้าเกิดในเปลวเพลิง']],
    [['Hear the hush between notes.', 'ฟังความเงียบระหว่างเสียงสิ'], ['I will hold the dark.', 'ข้าจะขวางความมืดไว้']],
    [['An ocean waits below.', 'มีมหาสมุทรรออยู่เบื้องล่าง'], ['I taste a distant sea.', 'ข้าสัมผัสได้ถึงทะเลไกล']],
    [['Wake me with a song.', 'ปลุกข้าด้วยบทเพลง'], ['I have dreamed of you.', 'ข้าเคยฝันถึงเจ้า']],
    [['The last light is still here.', 'แสงสุดท้ายยังอยู่ตรงนี้'], ['Bring me back to the sky.', 'พาข้ากลับไปหาท้องฟ้า']],
  ]
  const [en, th] = words[dominant][(roll >> 4) & 1]
  return { en, th }
}
