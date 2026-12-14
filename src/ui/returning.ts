import type { DigGame } from '../core/game.ts'
import type { Lang, Text } from '../core/lines.ts'
import type { SaveIssue } from '../storage/recovery.ts'
import { pair,textFor } from './copy.ts'
import { esc,icon } from './symbols.ts'

export const interruption:Record<SaveIssue,Text>={
  conflict:pair('มีอีกแท็บเล่นเหมืองนี้อยู่ ปิดแท็บนั้นแล้วโหลดใหม่เพื่อใช้เซฟล่าสุด','Another tab has this mine open. Close it, then reload the latest save here.'),
  unavailable:pair('เครื่องนี้บันทึกไม่ได้ เก็บรหัสเซฟในหน้าตั้งค่าก่อนออกนะครับ','Storage is unavailable. Copy a progress code from Settings before leaving.'),
  repaired:pair('เก็บของไว้ให้แล้วครับ แต่จุดที่ค้างไว้เปิดไม่ได้ เริ่มที่ค่ายนะครับ','Your gear is safe. We couldn’t restore the last move, so we’ll meet at camp.'),
  reset:pair('เซฟเดิมเปิดไม่ได้ เริ่มเหมืองใหม่ให้แล้ว ถ้ามีรหัสเซฟ ให้นำเข้าจากหน้าตั้งค่า','That save was unreadable. We started a fresh mine. You can still enter a progress code in Settings.'),
  invalid:pair('อ่านรหัสนี้ไม่ได้ ลองคัดลอกมาให้ครบอีกครั้งนะครับ','That code didn’t open. Copy the whole code and try again.'),
  'different-day':pair('รหัสนี้เป็นของอีกเหมือง เปิดเหมืองเดิมหรือเลือกวันให้ตรงกันก่อนครับ','Open the matching story or daily mine before importing this code.'),
  pending:pair('แสงสุดท้ายยังรอยืนยันอยู่ ต่อเน็ตแล้วรอผลก่อนเปลี่ยนเซฟนะครับ','Last Light is still pending. Reconnect and let it settle before replacing this save.'),
}

export function returning(g:DigGame,awayMs:number,mode:'continue'|'back'='continue'):Text{
  if(mode==='back')return pair('พักไว้ให้แล้วครับ พร้อมเมื่อไรก็ไปต่อได้เลย','I kept your place. Ready when you are.')
  const d=Math.floor(awayMs/86_400_000),n=Math.floor(awayMs/60_000)
  if(g.inPit){
    const air=Math.ceil(g.air)
    const th=d?`หายไป ${d} วัน`:n?`หายไป ${n} นาที`:'กลับมาแล้วเหรอครับ'
    const en=d?`Back after ${d} ${d===1?'day':'days'}?`:n?`Back after ${n} ${n===1?'minute':'minutes'}?`:'You’re back.'
    return pair(`${th} ผมหยุดเวลาไว้ให้ ยังอยู่ชั้น ${g.floor} เหลือลมอีก ${air} หน่วยครับ`,
      `${en} Still on floor ${g.floor}. You have ${air} ${air===1?'unit':'units'} of air left.`)
  }
  if(g.phase==='fire'||g.phase==='forge'||g.phase==='quench')
    return pair('เฝ้าเตาไว้ให้แล้วครับ เริ่มต่อจากจังหวะเดิมได้เลย','I kept the forge hot. Pick up where we left off.')
  if(g.phase==='geode')return pair('ได้ยินเสียงข้างในไหมครับ หินยังอยู่ดี','That geode still rattles. Have another listen.')
  if(g.phase==='birth'||g.phase==='hall')return pair('ยังจำเสียงอีเต้อเล่มนั้นได้ไหมครับ','Remember how that pick sings?')
  const h=g.p.history[0]
  if(d&&h)return pair('หายไป '+d+' วัน รอบก่อนเราถึงชั้น '+h.floor+' ครับ','It’s been '+d+(d===1?' day':' days')+'. Last time we reached floor '+h.floor+'.')
  if(h)return pair(`รอบก่อนเราไปถึงชั้น ${h.floor} ครับ`,`Last time we reached floor ${h.floor}.`)
  return pair('กลับมาแล้วเหรอครับ ผมเฝ้าของไว้ให้','You’re back. I kept an eye on your gear.')
}

export type Notice='continue'|'back'|'graphics'|'conflict'
export function resumePlate(g:DigGame,l:Lang,kind:Notice,away:number){
  const t=textFor(l),reload=kind==='conflict',lost=kind==='graphics'
  const copy=reload?interruption.conflict[l]:
    lost?t('ภาพหยุดชั่วคราว กำลังเรียกเหมืองกลับมา','The picture stopped. Restoring the mine now.'):
      returning(g,away,kind)[l]
  const action=reload?t('โหลดเซฟล่าสุด','Reload save'):lost?t('โหลดใหม่','Reload'):t('เล่นต่อ','Continue')
  const language='<div class="upper"><input type="button" class="btn language" data-do="language" lang="'+
    t('en','th')+'" value="'+t('English','ภาษาไทย')+'" title="'+t('เปลี่ยนเป็นภาษาอังกฤษ','Switch to Thai')+'"></div>'
  return '<div class="resume-box"><div class="plate-maker" id="resume-title">'+icon(reload?'flag':lost?'reroll':'echo')+
    (reload?t('เปิดอยู่สองแท็บ','Two tabs open'):lost?t('กำลังคืนภาพ','Restoring graphics'):'Echo')+'</div>'+
    '<p id="resume-copy">'+esc(copy)+'</p><button type="button" autofocus class="btn gold full">'+icon(reload||lost?'reroll':'play')+action+'</button></div>'+language
}
