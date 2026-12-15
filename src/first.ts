import './ui/emboss.css'
import { asset,publicBuild } from './assets.ts'
import { queueRigs } from './world/rigs.ts'
import { Sound } from './audio/index.ts'
import { strikeControls,strikeHint,strikePrompt } from './ui/seal.ts'
import { BEAT,onBeat } from './core/beat.ts'
import { scan } from './ui/scan.ts'
import { boundControl,pollPads,type Control } from './input/pad.ts'
import { profileSlot } from './core/day.ts'
import { preferences,buses,read,keep,settingsKey,switchLanguage } from './ui/settings.ts'
import { linkMeta } from './ui/link.ts'
import { sessionCounter } from './session.ts'

// This entry deliberately has no dependency on Three, the relay or the HUD.
// The first four gestures are real strikes, even over a slow connection.
export const qa=!publicBuild&&new URLSearchParams(location.search).get('qa')==='1'
export const prefs=preferences()
export const count=publicBuild?sessionCounter():undefined
export const boot=document.getElementById('boot')!
export const canvas=document.querySelector<HTMLCanvasElement>('#scene')!
export const audio=new Sound({lang:prefs.lang,stage:prefs.stage,live:!qa})
const touch=matchMedia('(pointer:coarse)').matches
const root=document.documentElement
root.lang=prefs.lang
type Input='keys'|'touch'|'pad'
let input:Input=touch?'touch':'keys'
function device(mode:Input){
 input=mode
 root.dataset.input=prefs.controls==='auto'?mode:prefs.controls
 if(mode==='pad'&&navigator.userActivation?.hasBeenActive===false)root.dataset.unlock='true'
 else if(root.dataset.unlock)delete root.dataset.unlock
}
device(input)
export const readPad=pollPads()
export const title=()=>{document.querySelector('meta[name="description"]')?.setAttribute('content',linkMeta[prefs.lang].description)}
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
let next=false,opening=false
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
 if(!root.dataset.unlock)audio.practice(streak)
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
 if(opening)el.hidden=false
 el.textContent=opening?(prefs.lang==='th'?'กำลังเปิดตั้งค่า':'Opening settings'):next&&carry!==4&&status===3?parts[4][Number(prefs.lang==='en')]:parts[status][Number(prefs.lang==='en')]
 el.style.setProperty('--charged',String([.12,.38,.65,.88,1][status]))
}
export function progress(n:number){
 status=n
 progressText()
}
function show(labelsOnly=false){
 const opened=boot.querySelector('#first-tap')
 const hits=(carry||0)+times.length
 if(opened&&labelsOnly){
   // Keep the dies in place. Recreating the SVG would replay a strike.
   const hint=opening?['พักเกม','Paused']:strikeHint(prefs,hits,carry===4),l=Number(prefs.lang==='en')
   opened.setAttribute('aria-disabled',String(opening))
   opened.querySelector('b')!.textContent=hint[l]
   const other=opened.querySelector('small')
   if(other)other.textContent=hint[1-l]
 }else{
   const markup=strikePrompt(prefs,hits,true,carry===4)
   if(opened){
     const restore=opened===document.activeElement
     opened.outerHTML=markup
     if(restore)boot.querySelector<HTMLElement>('#first-tap')?.focus({preventScroll:true})
   }
   else boot.innerHTML=markup+'<span class="filings" role="status" hidden></span>'+strikeControls(prefs,true)
 }
 if(next&&!opening){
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
function adjust(id:string){
 count?.('start')
 if(id==='language'){
   switchLanguage(prefs)
   root.lang=prefs.lang
   title()
 }else if(id==='mute'){
   prefs.muted=!prefs.muted
   prefs.manual.muted=true
   audio.mute(prefs.muted)
 }else if(id==='settings'){
   opening=!opening
 }else return
 show(true)
 if(id!=='settings')keep(settingsKey,prefs)
 if(!prefs.muted&&!root.dataset.unlock){audio.unlock();audio.ui(id)}
 const focus=document.activeElement
 const ref=focus instanceof HTMLElement&&focus.closest('.cold-tools')?focus.dataset.first:''
 boot.querySelector('.cold-tools')!.outerHTML=strikeControls(prefs,true,opening)
 if(ref)boot.querySelector<HTMLButtonElement>('[data-first="'+ref+'"]')?.focus({preventScroll:true})
}
function hit(e:KeyboardEvent|PointerEvent){
 const tile=e.target instanceof Element&&e.target.closest<HTMLElement>('[data-first]')
 if(e instanceof KeyboardEvent){
   if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||/^(Tab|Shift|Control|Alt|Meta|F\d)/.test(e.code))return
   device('keys')
   if(tile&&(e.code==='Space'||e.code==='Enter'))return
   const id=e.code===prefs.keys.mute?'mute':e.code===prefs.keys.language?'language':
     e.code===prefs.keys.settings||e.code==='Escape'?'settings':''
   if(id){e.preventDefault();adjust(id);return}
 }else{
   if(e.button!==0)return
   device(e.pointerType==='touch'?'touch':'keys')
   if(tile){e.preventDefault();adjust(tile.dataset.first!);return}
 }
 e.preventDefault()
 strike()
}
function earlyPad(button:Control,repeat=false){
 if(repeat)return
 device('pad')
 const c=boundControl(button,prefs.pad)
 if(c==='mute'||c==='language')adjust(c)
 else if(c==='pause'||(c==='back'&&opening))adjust('settings')
 else if(c==='confirm'||c==='strike')strike()
 else show(true)
}
function strike(){
 const now=performance.now()
 if(opening||last&&now-last<105)return
 count?.('start')
 last=now
 if(!root.dataset.unlock)audio.unlock()
 if(times.length+(carry||0)<4){
   times.push(now)
   if(!root.dataset.unlock)audio.fx('anvil',.68+(times.length+(carry||0))*.14)
 }else practice(now)
 show()
}
const arm=new AbortController()
// Keyboard activation and assistive clicks have no matching pointerdown.
boot.addEventListener('click',e=>{
 if(e.detail||!(e.target instanceof Element))return
 const tile=e.target.closest<HTMLElement>('[data-first]')
 if(tile)adjust(tile.dataset.first!)
 else if(e.target.closest('#first-tap'))strike()
},{signal:arm.signal})
const watch=window.setTimeout(()=>{
 const state=boot.querySelector<HTMLElement>('.filings')
 if(state)state.hidden=false
},310)
export function takeOver(){
 arm.abort()
 clearTimeout(watch)
 clearTimeout(deadline)
 const focused=document.activeElement as HTMLElement|null
 const focus=focused&&boot.contains(focused)?focused.dataset.first||(focused.id==='first-tap'?'strike':''):''
 return {times,next,opening,input,focus}
}

export let failed=false
export function rescue(reason:'webgl'|'load'|'play'='load'){
 if(failed)return
 failed=true
 if(reason!=='webgl')count?.('error')
 takeOver()
 audio.hold()
 if(!boot.isConnected)document.body.append(boot)
 const th=prefs.lang==='th'
 const meta=linkMeta[prefs.lang]
 const message=reason==='webgl'?(th?'เครื่องนี้เปิด WebGL 2 ไม่ได้ ลองเปิดลิงก์ใน Chrome หรือ Safari หรือดูรอบเล่นจริงตรงนี้ได้เลย':'This browser can’t start WebGL 2. Try opening the link in Chrome or Safari, or watch a recorded lap here.'):
   reason==='play'?(th?'เกมหยุดชั่วคราว โหลดใหม่เพื่อกลับไปยังจุดที่บันทึกไว้':'The game stopped. Reload to continue from your save.'):
   (th?'เข้าเหมืองไม่ได้ ลองเช็กเน็ตแล้วเปิดใหม่ ระหว่างนี้ดูรอบเล่นจริงได้เลย':'The mine didn’t load. Check your connection and retry, or watch a recorded lap.')
 boot.classList.add('halted')
 boot.innerHTML='<section class="emergency"><p role="alert">'+message+'</p><video controls playsinline preload="metadata" aria-label="'+meta.replay+'" src="'+asset('/lap.mp4')+'"></video><button type="button">'+(th?'ลองอีกครั้ง':'Try again')+'</button><small>'+meta.notice+'</small></section>'
 boot.querySelector('button')!.onclick=()=>location.reload()
 const video=boot.querySelector('video')!
 video.addEventListener('error',()=>{
   const text=document.createElement('p')
   text.textContent=th?'เปิดวิดีโอไม่ได้ เช็กเน็ตแล้วลองใหม่นะครับ':'The recording couldn’t load. Check your connection and try again.'
   video.replaceWith(text)
 },{once:true})
}
// Leave the last part of a slow start for the real first frame.
const loadLimit=30_000
export const rehearseUntil=performance.now()+loadLimit-8_000
const deadline=window.setTimeout(()=>rescue('load'),loadLimit)
show()
window.addEventListener('keydown',hit,{signal:arm.signal})
window.addEventListener('pointerdown',hit,{signal:arm.signal})
performance.mark('first-playable')
const countRefresh=(now:number)=>{
 if(failed)return
 if(!scan.fps)scan.tick(now)
 if(!arm.signal.aborted)readPad(now,earlyPad)
 if(!scan.fps||!arm.signal.aborted)requestAnimationFrame(countRefresh)
}
requestAnimationFrame(countRefresh)
export const localBank=audio.preload(prefs.stage||qa).then(()=>performance.mark('audio-bank'))
// Paint the interactive stamp before asking the driver to open WebGL.
requestAnimationFrame(()=>setTimeout(()=>{
 if(failed)return
 try{
   const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,desynchronized:true,powerPreference:'high-performance',stencil:false})
   if(!gl){rescue('webgl');return}
 }catch{rescue('webgl');return}
 queueRigs()
 void import('./main.ts').catch(()=>rescue('load'))
},0))
