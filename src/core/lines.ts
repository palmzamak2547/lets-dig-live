import edits from '../audio/lineEdits.json' with { type: 'json' }
export const HEROES = { kubit: 'Kubit', echo: 'Echo' } as const
export type Lang = 'th' | 'en'
export type Text = { th: string; en: string }
export type Speaker = 'echo' | 'kubit' | 'spirit'
const line = (th: string, en: string, speaker: Speaker = 'echo') => ({ th, en, speaker })

/** Recorded once per locale. Keep IDs stable for the bake cache and review page. */
export const LINES = {
  open: line('ได้ยินไหม ข้างล่างนั่นมีแร่ร้องเพลงอยู่', 'Hear that? The ore down there is singing.'),
  who: line('ใครร้องเพลงอยู่เหรอ', 'Who’s singing down here?', 'kubit'),
  meet: line('แร่ไง! เดี๋ยวผมช่วยขุด ลองส่งเสียงดูสิครับ', 'The rocks! I’ll dig up here. Send out a ping.'),
  ping: line('ฟังเสียงที่ตอบกลับมา แล้วขุดตามแสงเลยครับ', 'Hear them answer? Dig where they glow.'),
  strike: line('พอวงแสงซ้อนกัน ฟาดเลย!', 'When the rings meet, strike!'),
  perfect: line('เป๊ะเลย! แร่ไร้ตำหนิด้วย', 'Right on the beat. A flawless one!'),
  forgeReady: line('พอตีอีเต้อใหม่แล้วครับ กลับขึ้นไปกันเถอะ', 'That’s enough to forge a pick. Let’s head up!'),
  monster: line('เงียบไปตรงนั้น ระวัง! ส่งเสียงให้มันชะงัก แล้วฟาดเลย', 'That patch of silence! Ping to stun it, then strike.'),
  hurt: line('มันขโมยอากาศเราไปแล้ว!', 'It stole some of our air!'),
  low: line('อากาศ… จะหมดแล้ว รีบกลับขึ้นมา!', 'Your air… Come back up. Now!'),
  lost: line('ได้ยินผมไหม ของหายไปครึ่งหนึ่ง แต่ที่ผมขุดไว้ยังอยู่นะ', 'Can you hear me? Half your haul is gone. I kept mine safe.'),
  bank: line('ถึงแล้วครับ เก็บของให้เรียบร้อยแล้ว', 'Safe and sound. Your haul is in the vault.'),
  again: line('คราวนี้เผื่ออากาศไว้ขากลับด้วยนะครับ', 'Save a breath for the ride home this time.'),
  shop: line('รับอะไรดีครับ', 'Welcome back! What can I get you?'),
  rich: line('โอ้โห วันนี้รวยแล้วเรา!', 'Look at that haul. We’re rich!'),
  poor: line('นิดเดียวก็รับซื้อครับ ค่อย ๆ เก็บไป', 'Just a handful? I’ll take it. Every bit helps.'),
  tank: line('ถังใหม่พร้อมแล้ว หายใจได้เต็มปอดเลย', 'New tank fitted. Take a deep breath.'),
  helper: line('ชัดขึ้นไหมครับ คราวนี้ผมได้ยินไกลกว่าเดิมอีก', 'How’s the link? I can hear much farther now.'),
  alloy: line('ลองผสมแร่ดูครับ ฟังให้ดี แต่ละสูตรร้องไม่เหมือนกัน', 'Mix a few ores. Every recipe sings a different chord.'),
  fire: line('สูบลมตามจังหวะ ให้ไฟลุกพอดี', 'Pump on the beat. Keep that fire singing.'),
  answer: line('ฟังก่อน แล้วตีตามนะครับ', 'Listen first. Then hammer it back.'),
  awaken: line('ได้ยินเสียงของข้าไหม', 'Can you hear my voice?', 'spirit'),
  hard: line('หินแข็งไปแล้ว กลับไปตีอีเต้อที่ทั่งยักษ์กันครับ', 'Too hard. Forge a stronger pick at the Great Anvil.'),
  boss: line('เจอสายแร่ใหญ่แล้ว! ตีให้ตรงจังหวะเท่านั้นนะ', 'The Motherlode! Only strikes on the beat will count.'),
  vista: line('ใต้เสียงระฆังนั่น… มีอีกทั้งเมืองเลย', 'Beneath the bells… a whole city.'),
  brass: line('ทองเหลืองยังไหลอยู่เลยครับ ตามเสียงระฆังลงไปนะ', 'The brass still flows. Follow the bells down.'),
  hush: line('ได้ยินไหมครับ… ต่อจากนี้มีแค่แสงจากหมวกคุณแล้วนะ', 'Still with me? Down here, your lamp is all we have.'),
  below: line('ระฆังหยุดแล้ว ฟังสิครับ… ไม่มีเสียงอะไรเลย', 'The bells have stopped. Listen… nothing.'),
  last: line('ได้ยินแล้วครับ! คุณพาเสียงกลับคืนมาแล้ว', 'I can hear it! You brought the sound back.'),
  etched: line('เสียงนี้จะอยู่ในหอเสียงสะท้อนตลอดไป', 'The Hall of Echoes remembers that sound.'),
  emptyStall: line('ไม่มีอะไรจะขายเหรอครับ ไม่เป็นไร เดี๋ยวผมช่วยขุด', 'Empty pockets? Good thing you’ve got me digging too.'),
  backSafe: line('คราวก่อนกลับมาได้สวยเลย รอบนี้ลองลงลึกอีกหน่อยไหมครับ', 'That was a good run. How about going a little deeper?'),
  backBrass: line('คราวก่อนได้ยินเสียงระฆังด้วยใช่ไหมครับ', 'You reached the bells last time. Did you hear them?'),
  backHush: line('คราวก่อนลงไปลึกจนผมแทบไม่ได้ยินเลย ระวังตัวด้วยนะครับ', 'Last time I could barely hear you down there. Take care.'),
  backLost: line('คราวก่อนอากาศหมด รอบนี้อย่าลืมเผื่อขากลับนะครับ', 'You ran out of air last time. Save some for the ride up.'),
  spirit0A: line('ข้าจำได้ทุกเสียงสะท้อน', 'I remember every echo.', 'spirit'),
  spirit0B: line('ให้หินได้ขับขานเถิด', 'Let the stone sing.', 'spirit'),
  spirit1A: line('ข้าพาไฟยามเช้ามาด้วย', 'I carry the morning fire.', 'spirit'),
  spirit1B: line('ตีประกายตะวันขึ้นมาสิ', 'Strike a little sun.', 'spirit'),
  spirit2A: line('จันทร์สอนเพลงนี้ให้ข้า', 'The moon taught me this song.', 'spirit'),
  spirit2B: line('ข้าได้ยินสายน้ำในหิน', 'I hear a river in the stone.', 'spirit'),
  spirit3A: line('แม้ความมืดก็มีเสียง', 'Even the dark has a voice.', 'spirit'),
  spirit3B: line('ข้าจะทลายความเงียบเอง', 'I can break the silence.', 'spirit'),
  spirit4A: line('ปลุกระฆังที่หลับใหล', 'Ring the sleeping bells.', 'spirit'),
  spirit4B: line('ข้าได้ยินระฆังใบแรก', 'I heard the first bell.', 'spirit'),
  spirit5A: line('ข้าจะรักษาไฟไว้', 'I keep the embers warm.', 'spirit'),
  spirit5B: line('แสงของข้าเป็นของเจ้า', 'My light is yours.', 'spirit'),
  spirit6A: line('ข้ายังจำเสียงฝนได้', 'I remember the rain.', 'spirit'),
  spirit6B: line('ให้ไอน้ำลอยขึ้นไป', 'Let the steam rise.', 'spirit'),
  spirit7A: line('หัวใจข้าคือเตาหลอม', 'My heart is a furnace.', 'spirit'),
  spirit7B: line('ข้าเกิดในเปลวเพลิง', 'I was born in flame.', 'spirit'),
  spirit8A: line('ฟังความเงียบระหว่างเสียงสิ', 'Hear the hush between notes.', 'spirit'),
  spirit8B: line('ข้าจะขวางความมืดไว้', 'I will hold the dark.', 'spirit'),
  spirit9A: line('มีมหาสมุทรรออยู่เบื้องล่าง', 'An ocean waits below.', 'spirit'),
  spirit9B: line('ข้าสัมผัสได้ถึงทะเลไกล', 'I taste a distant sea.', 'spirit'),
  spirit10A: line('ปลุกข้าด้วยบทเพลง', 'Wake me with a song.', 'spirit'),
  spirit10B: line('ข้าเคยฝันถึงเจ้า', 'I have dreamed of you.', 'spirit'),
  spirit11A: line('แสงสุดท้ายยังอยู่ตรงนี้', 'The last light is still here.', 'spirit'),
  spirit11B: line('พาข้ากลับไปหาท้องฟ้า', 'Bring me back to the sky.', 'spirit'),
} as const

// The phrase index is part of the existing pick DNA. Keep these pairs in ore order.
export const spiritLines = [
  ['spirit0A', 'spirit0B'],
  ['spirit1A', 'spirit1B'],
  ['spirit2A', 'spirit2B'],
  ['spirit3A', 'spirit3B'],
  ['spirit4A', 'spirit4B'],
  ['spirit5A', 'spirit5B'],
  ['spirit6A', 'spirit6B'],
  ['spirit7A', 'spirit7B'],
  ['spirit8A', 'spirit8B'],
  ['spirit9A', 'spirit9B'],
  ['spirit10A', 'spirit10B'],
  ['spirit11A', 'spirit11B'],
] as const

export const bronzeOres = new Set([1, 3, 4, 5, 7, 8])
const bronzeLines = new Set<string>(spiritLines.flatMap((pair,i) => bronzeOres.has(i) ? [...pair] : []))
export function usesBronzeVoice(line: string) { return bronzeLines.has(line) }

export type LineId = keyof typeof LINES
for (const [id, patch] of Object.entries(edits)) {
  if (Object.hasOwn(LINES, id)) Object.assign(LINES[id as LineId], patch)
}
