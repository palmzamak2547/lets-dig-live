import './ui/emboss.css'
import { Sound } from './audio/index.ts'
import { strikePrompt } from './ui/seal.ts'
import { preferences,buses } from './ui/settings.ts'

// This entry deliberately has no dependency on Three, the relay or the HUD.
// The first four gestures are real strikes, even over a slow connection.
export const qa=import.meta.env.MODE!=='public'&&new URLSearchParams(location.search).get('qa')==='1'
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

const times:number[]=[]
let next=false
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
 el.textContent=next?parts[4][Number(prefs.lang==='en')]:parts[status][Number(prefs.lang==='en')]
 el.style.setProperty('--charged',String([.12,.38,.65,.88,1][status]))
}
export function progress(n:number){
 status=n
 progressText()
}
function show(){
 const opened=boot.querySelector('button')
 const markup=strikePrompt(prefs,times.length,true)
 if(opened)opened.outerHTML=markup
 else boot.innerHTML=markup+'<span class="filings" role="status" hidden></span>'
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
 if(times.length<4){
   times.push(now)
   audio.fx('anvil',.68+times.length*.14)
 }else{
   next=true
   audio.fx('hammer',.62)
 }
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
 boot.innerHTML='<section class="emergency"><p role="alert">'+message+'</p><video controls playsinline preload="metadata" src="/lap.mp4"></video><button type="button">'+(th?'ลองอีกครั้ง':'Try again')+'</button></section>'
 boot.querySelector('button')!.onclick=()=>location.reload()
}
const deadline=window.setTimeout(()=>rescue('load'),30_000)
show()
window.addEventListener('keydown',hit,{signal:arm.signal})
window.addEventListener('pointerdown',hit,{signal:arm.signal})
performance.mark('first-playable')
export const localBank=audio.preload(prefs.stage||qa).then(()=>performance.mark('audio-bank'))
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',stencil:false})
if(!gl)rescue('webgl')
else void import('./main.ts').catch(()=>rescue('load'))
