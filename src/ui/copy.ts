import type { Lang,Text } from '../core/lines.ts'
import type { Cue } from '../core/game.ts'

export const pair=(th:string,en:string):Text=>({th,en})
export const textFor=(lang:Lang)=>(th:string,en:string)=>lang==='th'?th:en
export type Translate=ReturnType<typeof textFor>
export const labels={
  chime:pair('ถ้ำผลึกกังวาน','Chime Caverns'),
  camp:pair('ทั่งยักษ์','The Great Anvil'),
  stall:pair('ร้านของเอคโค','Echo’s Stall'),
  boss:pair('สายแร่ยักษ์','The Motherlode'),
  deeps:pair('นครทองเหลือง','The Brass Deeps'),
  hush:pair('ห้วงไร้เสียง','The Hush'),
  song:pair('เสียงที่หวนคืน','The Returning Song'),
  foundryLode:pair('หัวใจเตาหลอม','Furnace Heart'),
  lastLode:pair('ดวงตาแห่งความเงียบ','Eye of Silence'),
  hall:pair('หอเสียงสะท้อน','Hall of Echoes'),
  purity:pair('บริสุทธิ์','Purity'),
  discord:pair('เสียงขัด','Discord'),
  harmony:pair('ประสานเสียง','Harmony'),
  vein:pair('สายแร่ซ้อน','Double vein'),
  edge:pair('คมพิเศษ','Keen edge'),
  breeze:pair('ลมหายใจ','Second wind'),
  pulse:pair('จับจังหวะ','Long pulse'),
}
export const region=[labels.chime,labels.deeps,labels.hush]
export const lodes=[labels.boss,labels.foundryLode,labels.lastLode]
export const cuts=[pair('แม่นทีละช่อง','One precise cut'),pair('เจาะลงได้อีกหนึ่งช่อง','Cuts a second tile down'),pair('ฟาดกว้างสามช่อง','Cuts three across')]
export const traits={
  purity:pair('แร่ชนิดเดียว มีโอกาสได้แร่เพิ่ม','A single ore yields extra fragments.'),
  harmony:pair('เสียงเข้ากัน ตีตรงจังหวะง่ายขึ้น','A consonant chord widens the beat.'),
  discord:pair('บางครั้งตีแรงขึ้น แต่ใช้อากาศเพิ่ม','Surges hit harder and cost more air.'),
}
export const gifts={
  vein:pair('โอกาสได้แร่เพิ่ม +11%','+11% bonus ore chance'),
  edge:pair('แรงขุด +0.35','+0.35 mining power'),
  breeze:pair('ประหยัดอากาศ 0.12 ต่อครั้ง','Save 0.12 air per hit'),
  pulse:pair('ช่วงตีตรงจังหวะ +18 ms','+18 ms beat window'),
}
export const cueText = (n:number):Record<Cue,Text>=>({
  depth:pair('ลึกลงไปอีก','Deeper still'),miss:pair('พลาดจังหวะ','Off beat'),
  full:pair('เบ้าหลอมเต็มแล้ว','Crucible full'),
  reserve:pair('เก็บส่วนนี้ไว้ตีอีเต้อและอัปเกรด','Reserved for crafting and upgrades'),
  short:pair('ต้องใช้แร่อีก '+n+' ชิ้น','Need '+n+' more ore'),
  gained:pair('ได้แร่เพิ่ม','Ore found'),ready:pair('พร้อมแล้ว','Ready'),
  rerolled:pair('สุ่มพรใหม่แล้ว','New gift rolled'),
  blocked:pair('สุดทางแล้ว','Edge of the shaft'),
  stunned:pair('เงาชะงักแล้ว ฟาดเลย!','Stunned! Strike now'),
  cooldown:pair('รออีก '+n+' วิ','Ready in '+n+'s'),
  bag:pair('กระเป๋าแร่','Ore bag'),low:pair('อากาศใกล้หมด','Low air'),
  monster:pair('เสียงหายไป… เงากำลังมา','A hole in the sound… a shade!'),
  hurt:n?pair('โดนแย่งอากาศและแร่ '+n+' ชิ้น','Lost air and '+n+' ore'):pair('โดนแย่งอากาศ','Air stolen'),
  kill:pair('ได้แก่นเงา +'+n,(n>1?'Shade cores +':'Shade core +')+n),
  sample:pair('ได้ตัวอย่างแร่ ลองขุดข้าง ๆ แล้วนำไปตีใหม่','Core sample found. Mine sideways or forge it.'),
  hard:pair('ต้องใช้แรงขุด '+n+' ตีอีเต้อที่แรงกว่านี้ครับ','Needs '+n+' power. Forge a stronger tool.'),
  upgrade:pair('อัปเกรดแล้ว','Upgraded'),
  boss:pair('ตีตอนวงแสงซ้อนกัน','Strike when the rings meet'),
  fire:pair('สูบลม','Bellows'),saved:pair('ฝากของแล้ว '+n+' ชิ้น','Banked '+n+' items'),
  trade:pair('ได้ '+n+' เหรียญ','Earned '+n+' coins'),
  flawless:pair('แร่ไร้ตำหนิ!','Flawless ore!'),
  listen:pair('ฟังก่อน…','Listen first…'),reply:pair('ตาคุณแล้ว','Your turn'),
  perfect:pair('ตรงจังหวะ!','Resonant!'),discharge:pair('พลังปะทุ','Power surge'),
  pulse:pair('เกือบเป๊ะ','Close'),pick:pair('อีเต้อของคุณ','Your pick'),
  noOre:pair('ไม่มีแร่ชนิดนี้','None left'),
  echoOre:pair('ต้องใช้โอปอลราตรีอีก '+n+' ชิ้น','Need '+n+' more Night Opal'),
  tankCost:pair('ขาดอีก '+n+' เหรียญ','Need '+n+' more coins'),
  noShop:pair('ลงไปเจอเอคโคที่ชั้นแรกก่อน','Meet Echo on the first floor'),
  tooSoon:pair('รอจังหวะ','Wait for the beat'),paid:pair('จ่ายแล้ว','Paid'),
  return:pair('กำลังกลับขึ้นไป','Ascending'),lost:pair('อากาศหมด เสียของครึ่งหนึ่ง','Out of air. Half the bag lost.'),
  max:pair('อัปเกรดเต็มแล้ว','Fully upgraded'),needPick:pair('ตีอีเต้อก่อน','Forge a pick first'),
})
export const stageKeys=[
  ['0','เริ่มใหม่','Fresh'],['1','ทั่งยักษ์','Title'],['2','พบเอคโค','Meet'],['3','ส่งเสียง','Ping'],
  ['4','เงา','Shade'],['5','อากาศต่ำ','Low air'],['6','ร้านค้า','Trade'],['7','หลอมแร่','Forge'],
  ['8','กำเนิด','Birth'],['9','สายแร่ยักษ์','Motherlode'],['−','นครทองเหลือง','Vista'],['=','จารึก','Etch view'],['H','หอเสียงสะท้อน','Hall'],
] as const
