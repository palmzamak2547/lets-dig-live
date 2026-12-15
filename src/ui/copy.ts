import { LINES, type Lang, type Text } from '../core/lines.ts'
import type { Cue } from '../core/game.ts'
import { ORES } from '../core/dna.ts'

export const pair=(th:string,en:string):Text=>({th,en})
const pickThai=(th:string,_en:string)=>th
const pickEnglish=(_th:string,en:string)=>en
export const textFor=(lang:Lang)=>lang==='th'?pickThai:pickEnglish
export type Translate=ReturnType<typeof textFor>
export const labels={
  windfall:pair(LINES.rich.th,'We’re rich!'),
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
  discord:pair('เสียงขัดกัน','Discord'),
  harmony:pair('เสียงประสาน','Harmony'),
  vein:pair('สายแร่ซ้อน','Double vein'),
  edge:pair('คมพิเศษ','Keen edge'),
  breeze:pair('ลมหายใจ','Second wind'),
  pulse:pair('จับจังหวะ','Long pulse'),
}
export const region=[labels.chime,labels.deeps,labels.hush]
export const coreNames=[pair('แก่นเงา','Shade core'),pair('แก่นทองเหลือง','Brass core'),pair('แก่นเงียบ','Hush core')]
export const lodes=[pair('นกฮูกทับทิม','Ruby Owl'),pair('กระทิงทองเหลือง','Brass Bull'),pair('เนตรแห่งความเงียบ','Silent Eye')]
export const cuts=[
  pair('ขุดทีละช่อง','Mines one tile'),
  pair('เจาะลงได้ถึงสองช่อง','Drills up to two tiles down'),
  pair('ฟาดกว้างได้ถึงสามช่อง','Hits up to three across'),
]
export const traits={
  purity:pair('ใช้แร่ชนิดเดียว โอกาสได้แร่เพิ่ม +13%','One ore type adds 13% to your extra ore chance.'),
  harmony:pair('กดเร็วหรือช้าได้อีก 21 มิลลิวินาที','Hit up to 21 ms earlier or later.'),
  discord:pair('มีโอกาส 25% ที่จะขุดแรงขึ้นและใช้อากาศเพิ่ม','25% chance to hit harder and use extra air.'),
}
export const gifts={
  vein:pair('โอกาสได้แร่เพิ่ม +11%','+11% chance of extra ore'),
  edge:pair('เพิ่มแรงขุด 0.35','+0.35 mining power'),
  breeze:pair('ประหยัดอากาศ 0.12 ต่อครั้ง','Save 0.12 air per hit'),
  pulse:pair('กดเร็วหรือช้าได้อีก 18 มิลลิวินาที','Hit up to 18 ms earlier or later'),
}

const thai=new Intl.NumberFormat('th-TH')
const english=new Intl.NumberFormat('en')
export function cueText(n:number,neededOre?:number):Record<Cue,Text>{
  const th=thai.format(n),en=english.format(n)
  const ore=neededOre===undefined?undefined:ORES[neededOre]
  const shortage=pair(`ขาดแร่อีก ${th} ชิ้น`,n===1?'Need 1 more piece of ore':`Need ${en} more pieces of ore`)
  return {
    depth:pair('ลึกลงไปอีก','Deeper still'),miss:pair('พลาดจังหวะ','Off beat'),
    full:pair('เต็มแล้ว เอาแร่ออกก่อน','Mix full. Remove ore first.'),
    vent:pair('เติมอากาศ +'+th,'Air +'+en),
    reserve:pair('เก็บไว้ตีอีเต้อและอัปเกรด ไม่มีส่วนเกินให้ขาย','Supplies saved for forging and upgrades.'),
    short:shortage,
    gained:pair('ได้แร่เพิ่ม','Ore found'),ready:pair('พร้อมแล้ว','Ready'),
    rerolled:pair('ได้โบนัสใหม่แล้ว','New bonus'),
    blocked:pair('สุดทางแล้ว ลองขุดทางอื่น','Dead end. Dig another way.'),
    jumpBlocked:n?pair('รอให้เท้าแตะพื้นก่อนกระโดด','Land before jumping'):pair('เพดานต่ำ กระโดดไม่ได้','Ceiling too low to jump'),
    stunned:pair('เงาหยุดแล้ว เข้าไปตีเลย','Shade stunned. Move in and hit it.'),
    cooldown:n===0?pair('สแกนครบแล้ว ใช้ได้อีกเที่ยวหน้า','Out of pings until your next dive.'):pair(`สแกนได้ใน ${th} วิ`,n===1?'Ping again in 1 second':`Ping again in ${en} seconds`),
    bag:pair('กระเป๋าแร่','Ore bag'),low:pair('อากาศใกล้หมด','Low air'),
    monster:pair('เงากำลังมา กดขุดเมื่อมันเข้าใกล้','Shade ahead. Press Dig when it’s close.'),
    hurt:n?pair(`เงาขโมยอากาศกับแร่ ${th} ชิ้น`,n===1?'Shade took air and 1 piece of ore':`Shade took air and ${en} pieces of ore`):pair('เงาขโมยอากาศไป','Shade stole some air'),
    kill:pair(`ได้แก่นเงา ${th} ชิ้น`,n===1?'Found 1 shade core':`Found ${en} shade cores`),
    sample:pair('ได้ตัวอย่างแร่แล้ว ลองขุดด้านข้าง','Ore sample found. Try digging sideways.'),
    hard:pair(`ต้องใช้แรงขุด ${th} กลับค่ายไปตีอีเต้อใหม่`,`Need ${en} power. Forge a stronger pick.`),
    upgrade:pair('อัปเกรดแล้ว','Upgraded'),
    boss:pair('กดขุดตอนรูปเพชรสว่าง','Press Dig when the diamond glows'),
    fire:pair('สูบลม','Pump the bellows'),
    saved:pair(`เก็บของเข้าคลังแล้ว ${th} ชิ้น`,n===1?'Stored 1 item at camp':`Stored ${en} items at camp`),
    trade:pair(`ได้ ${th} เหรียญ`,n===1?'Earned 1 coin':`Earned ${en} coins`),
    flawless:pair('แร่ไร้ตำหนิ','Flawless ore'),
    listen:pair('ดูจังหวะก่อน ยังไม่ต้องกด','Watch first. Wait to tap.'),reply:pair('ตาคุณแล้ว','Your turn'),
    perfect:pair('ตรงจังหวะ','Right on the beat'),discharge:pair('พลังปะทุ','Power surge'),
    pulse:pair('เกือบเป๊ะ','Close'),pick:pair('อีเต้อของคุณ','Your pick'),
    noOre:pair('แร่ชนิดนี้ไม่พอ','Not enough of this ore'),
    echoOre:ore?pair(`ต้องใช้${ore.th}อีก ${th} ชิ้น`,n===1?`Need 1 more piece of ${ore.en}`:`Need ${en} more pieces of ${ore.en}`):shortage,
    tankCost:pair(`ขาดอีก ${th} เหรียญ`,n===1?'Need 1 more coin':`Need ${en} more coins`),
    noShop:pair('ลงไปเจอเอคโคที่ชั้นแรกก่อน','Meet Echo on the first floor'),
    tooSoon:pair('รอจังหวะ','Wait for the beat'),paid:pair('จ่ายแล้ว','Paid'),
    return:pair('กำลังกลับขึ้นไป','Heading up'),lost:pair('อากาศหมด เสียของไปครึ่งหนึ่ง','Out of air. You lost half your haul.'),
    max:pair('อัปเกรดเต็มแล้ว','Fully upgraded'),needPick:pair('ตีอีเต้อก่อน','Forge a pick first'),
  }
}
export const stageKeys=[
  ['0','เริ่มใหม่','Restart'],['1','ทั่งยักษ์','Title'],['2','พบเอคโค','Meet Echo'],['3','สแกน','Ping'],
  ['4','เงา','Shade'],['5','อากาศใกล้หมด','Low air'],['6','ร้านค้า','Trade'],['7','ตีอีเต้อ','Forge'],
  ['8','เสียงแรก','First words'],['9','สายแร่ยักษ์','Motherlode'],['−','นครทองเหลือง','Brass Deeps'],['=','จารึก','Etch view'],['H','หอเสียงสะท้อน','Hall'],
] as const
