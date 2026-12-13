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
} as const
export type LineId = keyof typeof LINES
for (const [id, patch] of Object.entries(edits)) {
  if (Object.hasOwn(LINES, id)) Object.assign(LINES[id as LineId], patch)
}
