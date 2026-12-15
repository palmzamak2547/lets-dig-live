import type { DigGame } from '../core/game.ts'
import type { Lang, Text } from '../core/lines.ts'
import type { SaveIssue } from '../storage/recovery.ts'
import { pair,textFor } from './copy.ts'
import { esc,icon } from './symbols.ts'

export const interruption:Record<SaveIssue,Text>={
  conflict:pair('เหมืองนี้เปิดอยู่ในอีกแท็บ ปิดแท็บนั้นแล้วโหลดเซฟล่าสุดที่นี่','This mine is open in another tab. Close that tab, then reload your save here.'),
  unavailable:pair('เครื่องนี้บันทึกไม่ได้ ก่อนออกให้เปิดตั้งค่า เลือกเซฟ แล้วคัดลอกรหัสไว้','This device can’t save your game. Open Settings, choose Save and copy your code before leaving.'),
  repaired:pair('ของยังอยู่ครับ แต่กลับไปจุดเดิมไม่ได้ เลยพาคุณกลับค่าย','Your gear is safe. I couldn’t restore your last move, so we’re back at camp.'),
  reset:pair('อ่านเซฟเดิมไม่ได้ จึงเริ่มเหมืองใหม่ให้ ถ้ามีรหัสเซฟ ให้เปิดตั้งค่าแล้วเลือกเซฟ','I couldn’t read your save, so I started a new mine. Have a code? Enter it under Save in Settings.'),
  invalid:pair('รหัสนี้ใช้ไม่ได้ ลองคัดลอกมาให้ครบอีกครั้ง','That code didn’t work. Copy the full code and try again.'),
  'different-day':pair('รหัสนี้เป็นของอีกเหมือง เปิดโหมดเดิม ถ้าเล่นรายวันให้เลือกวันเดิมด้วย','Open the same mine first. For Daily, choose the date you saved.'),
  pending:pair('กำลังรอยืนยันแสงสุดท้าย ต่ออินเทอร์เน็ตแล้วรอผลก่อนเปลี่ยนเซฟ','Last Light is awaiting confirmation. Reconnect and wait for the result before replacing your save.'),
}

export function returning(g:DigGame,awayMs:number,mode:'continue'|'back'='continue'):Text{
  if(mode==='back')return pair('ผมพักเกมไว้ให้แล้วครับ พร้อมแล้วกดเล่นต่อได้เลย','I paused the game for you. Continue when you’re ready.')
  const d=Math.floor(awayMs/86_400_000),n=Math.floor(awayMs/60_000)
  if(g.inPit){
    const air=Math.ceil(g.air)
    const th=d?`ผ่านไป ${d} วัน`:n?`ผ่านไป ${n} นาที`:'กลับมาแล้ว!'
    const en=d?`You’ve been away ${d} ${d===1?'day':'days'}.`:n?`You’ve been away ${n} ${n===1?'minute':'minutes'}.`:'You’re back.'
    return pair(`${th} ผมพักเกมไว้ให้ที่ชั้น ${g.floor} เหลืออากาศ ${air} หน่วยครับ`,
      `${en} I paused the game on floor ${g.floor} with ${air} ${air===1?'unit':'units'} of air left.`)
  }
  if(g.phase==='fire'||g.phase==='forge'||g.phase==='quench')
    return pair('เฝ้าเตาไว้ให้แล้วครับ เริ่มต่อจากจังหวะเดิมได้เลย','I kept the forge hot. Pick up where we left off.')
  if(g.phase==='geode')return pair('ได้ยินเสียงข้างในไหมครับ หินยังอยู่ดี','That geode still rattles. Have another listen.')
  if(g.phase==='birth'||g.phase==='hall')return pair('จำเสียงอีเต้อของคุณได้ไหมครับ','Remember the sound of your pick?')
  const h=g.p.history[0]
  if(d&&h)return pair('หายไป '+d+' วัน รอบก่อนเราถึงชั้น '+h.floor+' ครับ','It’s been '+d+(d===1?' day':' days')+'. Last time we reached floor '+h.floor+'.')
  if(h)return pair(`รอบก่อนเราไปถึงชั้น ${h.floor} ครับ`,`Last time we reached floor ${h.floor}.`)
  return pair('กลับมาแล้ว! ผมเฝ้าของไว้ให้ครับ','Welcome back. I kept an eye on your gear.')
}

export type Notice='continue'|'back'|'graphics'|'conflict'
export function resumePlate(g:DigGame,l:Lang,kind:Notice,away:number){
  const t=textFor(l),reload=kind==='conflict',lost=kind==='graphics'
  const copy=reload?interruption.conflict[l]:
    lost?t('กำลังคืนภาพเกม ถ้ายังไม่เห็นภาพ ให้กดโหลดใหม่','Restoring the game view. If the screen stays blank, select Reload.'):
      returning(g,away,kind)[l]
  const action=reload?t('โหลดเซฟล่าสุด','Reload save'):lost?t('โหลดใหม่','Reload'):t('เล่นต่อ','Continue')
  const language='<div class="upper"><input type="button" class="btn language" data-do="language" lang="'+
    t('en','th')+'" value="'+t('English','ภาษาไทย')+'" title="'+t('เปลี่ยนเป็นภาษาอังกฤษ','Switch to Thai')+'"></div>'
  return '<div class="resume-box"><div class="plate-maker" id="resume-title">'+icon(reload?'flag':lost?'reroll':'echo')+
    (reload?t('เปิดอยู่สองแท็บ','Two tabs open'):lost?t('กำลังคืนภาพ','Restoring graphics'):'Echo')+'</div>'+
    '<p id="resume-copy">'+esc(copy)+'</p><button type="button" autofocus class="btn gold full">'+icon(reload||lost?'reroll':'play')+action+'</button></div>'+language
}
