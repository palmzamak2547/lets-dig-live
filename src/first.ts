import './ui/emboss.css'
import { asset,publicBuild } from './assets.ts'
import { queueRigs } from './world/rigs.ts'
import { Sound } from './audio/index.ts'
import { strikePrompt } from './ui/seal.ts'
import { BEAT,onBeat } from './core/beat.ts'
import { scan } from './ui/scan.ts'
import { profileSlot } from './core/day.ts'
import { preferences,buses,read } from './ui/settings.ts'

// This entry deliberately has no dependency on Three, the relay or the HUD.
// The first four gestures are real strikes, even over a slow connection.
export const qa=!publicBuild&&new URLSearchParams(location.search).get('qa')==='1'
export const prefs=preferences()
export const boot=document.getElementById('boot')!
export const canvas=document.querySelector<HTMLCanvasElement>('#scene')!
export const audio=new Sound({lang:prefs.lang,stage:prefs.stage,live:!qa})
const touch=matchMedia('(pointer:coarse)').matches
const root=document.documentElement
root.lang=prefs.lang
root.dataset.input=touch?'touch':'keys'
const title=()=>{document.title="Let's Dig · "+(prefs.lang==='th'?'ฟังให้ดี แล้วขุดให้ลึก':'Listen before you dig.')}
title()
audio.mute(prefs.muted)
for(const bus of buses)audio.volume(bus,prefs.levels[bus])

// Only inspect the optional checkpoint header here. Full validation happens
// in Recovery once the main module is ready.
const carry=(()=>{
 if(prefs.stage)return null
 try{
   const s=read(profileSlot(false,prefs.day))
   if(!s||s.length>1_048_576||!s.includes('"resume"'))return null
   const f=JSON.parse(s).resume?.[1]?.[3]
   if(!f)return null
   return f.phase==='cold'?Math.min(3,Math.max(0,Number(f.values?.strikes||0))):4
 }catch{return null}
})()
const times:number[]=[]
let next=false
let lead=0,beat=-1,streak=0
// Keep the forge's pulse playable while a large rig is still on the wire.
// Nothing played here is queued against the player's air or inventory.
function practice(now:number){
 if(!next)lead=now
 next=true
 const elapsed=(now-lead)/1000
 const index=Math.round(elapsed/BEAT)
 if(index>beat&&onBeat(elapsed)){
   streak=index===beat+1?streak+1:1
   beat=index
 }else streak=0
 audio.practice(streak)
}
let last=0
let status=0
const parts=[
 ['กำลังก่อไฟ','Lighting the forge'],
 ['เปิดท่อส่งเสียง','Tuning the pipes'],
 ['ยกทั่งเข้าที่','Raising the anvil'],
 ['ปลุกคูบิต','Waking Kubit'],
 ['ลงเหมืองกัน','Into the mine'],
]
function progressText(){
 const el=boot.querySelector<HTMLElement>('.filings')
 if(!el)return
 el.textContent=next&&carry!==4&&status===3?parts[4][Number(prefs.lang==='en')]:parts[status][Number(prefs.lang==='en')]
 el.style.setProperty('--charged',String([.12,.38,.65,.88,1][status]))
}
export function progress(n:number){
 status=n
 progressText()
}
function show(){
 const opened=boot.querySelector('button')
 const markup=strikePrompt(prefs,(carry||0)+times.length,true,carry===4)
 if(opened)opened.outerHTML=markup
 else boot.innerHTML=markup+'<span class="filings" role="status" hidden></span>'
 if(next){
   const btn=boot.querySelector('button')!
   btn.dataset.streak=String(streak)
   const cues=['ตีตามจังหวะ','Keep the beat']
   const lang=Number(prefs.lang==='en')
   btn.querySelector('b')!.textContent=cues[lang]+'  ×'+streak
   const other=btn.querySelector('small')
   if(other)other.textContent=cues[1-lang]
   const dots=btn.querySelectorAll('.strokes i')
   dots.forEach((dot,i)=>dot.classList.toggle('on',i<((streak-1)%4+1)))
   btn.style.setProperty('--pulse',BEAT+'s')
   btn.style.setProperty('--elapsed',(-(performance.now()-lead)/1000%BEAT)+'s')
 }
 progressText()
}
function hit(e:KeyboardEvent|PointerEvent){
 if(e instanceof KeyboardEvent){
   if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||/^(Tab|Shift|Control|Alt|Meta|F\d|Escape)/.test(e.code))return
   root.dataset.input='keys'
 }else{
   if(e.button!==0)return
   root.dataset.input=e.pointerType==='touch'?'touch':'keys'
 }
 e.preventDefault()
 const now=performance.now()
 if(last&&now-last<105)return
 last=now
 audio.unlock()
 if(times.length+(carry||0)<4){
   times.push(now)
   audio.fx('anvil',.68+(times.length+(carry||0))*.14)
 }else practice(now)
 show()
}
const arm=new AbortController()
const watch=window.setTimeout(()=>{
 const state=boot.querySelector<HTMLElement>('.filings')
 if(state)state.hidden=false
},310)
export function takeOver(){
 arm.abort()
 clearTimeout(watch)
 clearTimeout(deadline)
 return {times,next}
}

let failed=false
export function rescue(reason:'webgl'|'load'|'play'='load'){
 if(failed)return
 failed=true
 takeOver()
 audio.hold()
 if(!boot.isConnected)document.body.append(boot)
 const th=prefs.lang==='th'
 const message=reason==='webgl'?(th?'เครื่องนี้เปิด WebGL 2 ไม่ได้ ดูรอบเล่นจริงที่นี่ หรือเปิดในเบราว์เซอร์อื่น':'WebGL 2 is unavailable. Watch a recorded lap here or open the game in another browser.'):
   reason==='play'?(th?'เกมหยุดชั่วคราว โหลดใหม่เพื่อกลับไปยังจุดที่บันทึกไว้':'The game stopped. Reload to continue from your save.'):
   (th?'เข้าเหมืองไม่ได้ ลองเช็กเน็ตแล้วเปิดใหม่ ระหว่างนี้ดูรอบเล่นจริงได้เลย':'The mine didn’t load. Check your connection and retry, or watch a recorded lap.')
 boot.innerHTML='<section class="emergency"><p role="alert">'+message+'</p><video controls playsinline preload="metadata" src="'+asset('/lap.mp4')+'"></video><button type="button">'+(th?'ลองอีกครั้ง':'Try again')+'</button></section>'
 boot.querySelector('button')!.onclick=()=>location.reload()
}
const deadline=window.setTimeout(()=>rescue('load'),30_000)
show()
window.addEventListener('keydown',hit,{signal:arm.signal})
window.addEventListener('pointerdown',hit,{signal:arm.signal})
performance.mark('first-playable')
const countRefresh=(now:number)=>{if(!scan.tick(now)&&!failed)requestAnimationFrame(countRefresh)}
requestAnimationFrame(countRefresh)
export const localBank=audio.preload(prefs.stage||qa).then(()=>performance.mark('audio-bank'))
// Paint the interactive stamp before asking the driver to open WebGL.
requestAnimationFrame(()=>setTimeout(()=>{
 if(failed)return
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,desynchronized:true,powerPreference:'high-performance',stencil:false})
 if(!gl){rescue('webgl');return}
 queueRigs()
 void import('./main.ts').catch(()=>rescue('load'))
},0))
