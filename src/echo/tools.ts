import { wordList } from '../core/words.ts'
import { shadowed } from '../core/shades.ts'
import { ORES, nameOf, stats, sum } from '../core/dna.ts'
import type { DigGame } from '../core/game.ts'
import { at, BOTTOM, SIDE } from '../core/mine.ts'
import type { Text } from '../core/lines.ts'
import { labels, pair, traits } from '../ui/copy.ts'

export const actions=['ping','mark','air','memory','alloy','sell'] as const
export type EchoAction=typeof actions[number]
export type Signal={i:number;x:number;y:number;at:number;until:number}
export type EchoResult={message:Text;signal?:Signal;chord?:number[]}
export const available=(g:DigGame,fromPause=false)=>(fromPause||!g.paused) && !g.attract && g.p.met && ['mine','camp','shop','forge','birth'].includes(g.phase)
const clean=(v:string)=>v.normalize('NFC').toLowerCase().trim().replace(/\s+/gu,' ')
function oreID(v:string) {
  const text=clean(v).replace(/\s/gu,'')
  return ORES.findIndex(o=>text.includes(o.th)||text.includes(o.en.toLowerCase().replaceAll(' ','')))
}
/** Free text is interpreted here only. Neither unknown words nor any sale
 * inferred from an unrelated question get sent to the paid audio router. */
export function explicitSale(input:string){
  const v=clean(input).replace(/[.!。]+$/u,'')
  return /^(?:(?:echo|please|can you|could you)[ ,]+){0,2}sell (?:my |the )?(?:surplus|spare ore|extra ore|excess ore)(?:,? please)?$/u.test(v)||
    /^(?:เอคโค[ ,]*)?(?:ช่วย)?ขาย(?:แร่|ของ)?(?:ที่)?(?:ส่วนเกิน|เหลือ|เกิน)(?:ให้(?:ที|หน่อย)|หน่อย|เลย)?(?:ครับ|ค่ะ|คะ)?$/u.test(v)
}
export function parse(input:string): EchoAction|undefined {
  const v=clean(input)
  if(!v || v.length>180)return
  if(explicitSale(v))return 'sell'
  if(/\b(?:buy|sell|pay|trade|transfer|mint|don['’]?t|never|cancel)\b|ขาย|ซื้อ|โอน|ยกเลิก|อย่า|ไม่ต้อง/iu.test(v))return
  if(/\b(?:past|again|history|memory|remember|last|previous|collapse)\b|ครั้งก่อน|รอบก่อน|ความจำ|ครั้งที่แล้ว|ประวัติ|จำได้/u.test(v))return 'memory'
  if(/\b(?:air|ascent|ascend|oxygen|climb|o2|o₂|tank|breath|surface)\b|อากาศ|หายใจ|ออกซิเจน|พอขึ้น|กลับทัน|ขากลับ/u.test(v))return 'air'
  if(/\b(?:alloy|chord|forge|tool|pick|pickaxe|recipe|mix|tune)\b|สูตร|คอร์ด|ตีเหล็ก|ผสม|อีเต้อ|โลหะ/u.test(v))return 'alloy'
  if(/\b(?:ore|rare|rarest|mark|locate|find|where)\b|หาแร่|ชี้|ปักหมุด|หายาก|อยู่ไหน/u.test(v)||oreID(v)>=0)return 'mark'
  if(/\b(?:ping|pulse|sonar|listen|scan)\b|ส่งเสียง|ปิง|ฟัง|โซนาร์|สแกน/u.test(v))return 'ping'
}
const say=(th:string,en:string):EchoResult=>({message:pair(th,en)})
const spent=()=>say('ใช้เสียงครบแล้วครับ ลงเหมืองเที่ยวใหม่จะได้คืนทั้งหมด','No pings left. They refill on your next dive.')
const diveFirst=()=>say('ลงเหมืองก่อนครับ แล้วค่อยให้ผมส่งเสียงหาแร่','Meet me underground and I can sound the rock.')
const silent=(g:DigGame,x:number,y:number)=>shadowed(g.mob,x,y)
function mark(g:DigGame,request:string):EchoResult {
  if(g.phase!=='mine')return diveFirst()
  const i=oreID(request), near=/nearest|closest|ใกล้/i.test(request)
  if(!g.cooldown){
    if(!g.pingsLeft)return spent()
    g.ping()
  }
  const origin=g.pingOrigin
  const hits:Signal[]=[]
  for(let y=Math.max(1,origin.y-3);y<=Math.min(BOTTOM-1,origin.y+g.range);y++){
    for(let x=-SIDE;x<=SIDE;x++){
      const ore=g.get(x,y)
      if(ore<0 || i>=0 && i!==ore || silent(g,x,y) || Math.hypot(x-origin.x,y-origin.y)>g.range)continue
      const arrived=g.lastPing+g.arrival(x,y)
      if(arrived<g.time && g.flash[at(x,y)]<g.lastPing)continue
      hits.push({x,y,i:ore,at:arrived,until:Math.max(g.time,arrived)+6.5})
    }
  }
  const dist=(p:Signal)=>Math.hypot(g.x-p.x,g.y-p.y)
  hits.sort((a,b)=>(near?0:ORES[b.i].price-ORES[a.i].price)||dist(a)-dist(b))
  const hit=hits[0]
  if(!hit)return say('ตรงนี้ไม่มีเสียงตอบที่ตามหา ขยับไปอีกหน่อยแล้วลองใหม่นะครับ','No matching note reached me. Move a little and try again.')
  return {...say('คอยดูรูปดาวนะครับ ผมจะปักหมุดตอนเสียงสะท้อนกลับมา','Watch for the star. I’ll mark the vein as soon as it answers.'),signal:hit}
}
function memory(g:DigGame):EchoResult {
  const h=g.p.history[0]
  if(!h)return say('ครั้งแรกของเราเลยนะ กดกลับค่ายก่อนอากาศหมดนะครับ','Our first trip. Head back before your air runs out.')
  const pieces=(n:number)=>n===1?'1 piece':n+' pieces'
  if(h.lost){
    const m=g.p.marks[0]
    const th=m?' แถว '+m.y+(m.x?' ทาง'+(m.x<0?'ซ้าย':'ขวา')+' '+Math.abs(m.x)+' ช่อง':' ตรงกลาง'):''
    const en=m?', row '+m.y+(m.x?', '+Math.abs(m.x)+(Math.abs(m.x)===1?' step':' steps')+' to the '+(m.x<0?'left':'right'):', in the middle'):''
    return h.bonus?
      say('คราวก่อนอากาศหมดที่ชั้น '+h.floor+th+' ผมเก็บแร่ไว้ให้ '+h.bonus+' ชิ้น คราวนี้กลับเร็วขึ้นนิดนะครับ',
        'We ran dry on floor '+h.floor+en+'. I saved '+pieces(h.bonus)+'. Earlier lift this time?'):
      say('คราวก่อนอากาศหมดที่ชั้น '+h.floor+th+' คราวนี้กดกลับค่ายก่อนลมหมดนะครับ',
        'We ran dry on floor '+h.floor+en+'. Head back before your air runs out.')
  }
  const duration=h.seconds===1?'1 second':h.seconds+' seconds'
  const trip='Floor '+h.floor+' in '+duration+' last time.'
  if(!h.count)return say('รอบก่อนถึงชั้น '+h.floor+' ใน '+h.seconds+' วินาที กลับมาตัวเปล่าแต่ปลอดภัยครับ',
    trip+' Empty bag, full lungs.')
  const cargo=' You brought back '+pieces(h.count)+'.'
  return h.bonus?
    say('รอบก่อนถึงชั้น '+h.floor+' ใน '+h.seconds+' วินาที คุณขนกลับมา '+h.count+' ชิ้น ผมขุดเพิ่มให้อีก '+h.bonus+' ชิ้นครับ',
      trip+cargo+' I dug up '+pieces(h.bonus)+' too.'):
    say('รอบก่อนถึงชั้น '+h.floor+' ใน '+h.seconds+' วินาที ขนกลับมาได้ '+h.count+' ชิ้นครับ',trip+cargo)
}
function alloy(g:DigGame):EchoResult {
  const recipe=g.phase==='forge' && g.mixTotal
  const dna=recipe?g.dna(1):g.pick?.dna
  if(!dna)return say('ผสมแก้วกังวานกับทองตะวัน เสียงที่เข้ากันช่วยให้ตีตรงจังหวะง่ายขึ้นครับ','Try Chimeglass with Sunbrass. A consonant chord gives you more room on the beat.')
  const trait=stats(dna).trait
  const notes=ORES.filter((_,i)=>dna.alloy[i]).map(o=>o.note)
  return {message:pair('สูตรนี้ให้'+labels[trait].th+' จากเสียง '+wordList(notes,'th')+' '+traits[trait].th,
    'I hear '+wordList(notes,'en')+'. That gives you '+labels[trait].en+'. '+traits[trait].en),chord:dna.alloy.slice()}
}
export function respond(g:DigGame,cmd:EchoAction|undefined,input='',consent=false):EchoResult{
  if(!available(g))return say('ไว้คุยกันตอนถึงร้านนะครับ','Catch me back at the stall.')
  switch(cmd){
    case 'memory':return memory(g)
    case 'mark':return mark(g,input)
    case 'alloy':return alloy(g)
    case 'air':{
      if(g.phase==='return')return say('ขึ้นลิฟต์แล้ว ปลอดภัยครับ','You’re safe aboard the lift.')
      if(g.phase==='collapse')return say('อากาศหมดแล้ว รอบหน้ากดกลับค่ายก่อนถึงศูนย์นะครับ','Out of air. Next time, ascend before zero.')
      if(g.phase!=='mine'&&g.phase!=='vista')return say('ถังเต็ม '+g.cap+' หน่วย พร้อมลงเหมืองครับ','A full tank holds '+g.cap+' O₂. Ready for the next dive.')
      const air=Math.ceil(g.air)
      if(g.air<=g.alarmAt)return say('เหลือ '+air+' หน่วย กดกลับค่ายตอนนี้ยังทันครับ','Only '+air+' O₂ left. Ascend now and you’re safe.')
      return say('เหลือ '+air+' หน่วย กดกลับค่ายก่อนหมดก็ปลอดภัยครับ',
        'You have '+air+' O₂. Ascend before zero and you’re safe.')
    }
    case 'ping':{
      if(g.phase!=='mine')return diveFirst()
      if(!g.pingsLeft)return spent()
      if(g.cooldown>0)return say('ขออีก '+Math.ceil(g.cooldown)+' วิครับ กำลังฟังอยู่',g.cooldown<=1?'Give me one more second.':'Give me '+Math.ceil(g.cooldown)+' more seconds.')
      g.ping()
      return say('ส่งเสียงแล้วครับ จุดที่เงียบอาจมีเงาซ่อนอยู่','Pulse sent. A silent patch can hide a shade.')
    }
    case 'sell':{
      if(g.phase!=='shop')return say('เจอกันที่ร้านก่อนครับ กด T ที่ค่าย','Come to my stall first. Press T at camp.')
      if(!consent)return say('บอกผมว่า “ขายส่วนเกิน” หรือกดปุ่มขายได้เลยครับ','Say “sell surplus” or press the sale button at my counter.')
      const before=g.p.coins
      g.sell()
      const gain=g.p.coins-before
      return gain?say('ขายแล้วครับ ได้ '+gain+' เหรียญ รวมเป็น '+g.p.coins+' เหรียญ','That earned '+gain+' coins. You now have '+g.p.coins+'.'):
        say('รอบนี้ไม่มีของเหลือขายครับ','Nothing spare to sell this time.')
    }
    default:return say('ลองถามเรื่องอากาศ แร่ สูตรอีเต้อ หรือรอบก่อนดูครับ','Try “air”, “mark rare ore”, “alloy” or “last dive”.')
  }
}

/** Only bounded gameplay facts, never guest identifiers, receipts or chat. */
export function summary(g:DigGame) {
  const pick=g.pick
  return JSON.stringify({scene:g.phase,floor:g.inPit?g.floor:0,air:g.inPit?Math.ceil(g.air):g.cap,
    ascent:0,cargo:sum(g.bag),coins:g.p.coins,tank:g.p.tank,helper:g.p.helper,
    notes:g.phase==='forge'?g.mix.map((n,i)=>n?ORES[i].note+' x'+n:'').filter(Boolean):[],
    pick:pick?nameOf(pick.dna,pick.reroll).en:null,threat:!!g.mob,assisted:g.stage,
    recent:g.p.history.slice(0,3).map(h=>({floor:h.floor,lost:h.lost,count:h.count,seconds:h.seconds,assisted:h.assisted}))})
}
