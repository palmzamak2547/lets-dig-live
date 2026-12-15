import { codeTitle,padButtons,type Settings } from './settings.ts'
import { publicBuild } from '../assets.ts'
import { linkMeta } from './link.ts'

// Also used while the renderer is arriving. Keep the heavy atlas out of the entry.
export const strikeMarks={
  sound:'<path d="M4 9h4l5-5v16l-5-5H4z" fill="currentColor"/><path d="M16 8a5.5 5.5 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  settings:'<path d="m10 2 4 0 .75 2.4 2.1.91 2.46-.99 2.22 3.44-1.82 1.99.14 2.35 2.15 1.7-1.45 3.7-2.57-.03-1.76 1.55-.22 2.57-3.95.51-1.17-2.24-2.1-.61-2.28 1.32-2.8-2.94 1.29-2.22L4.25 13 2 11.86l.62-3.95 2.52-.22L6.5 6l-.02-2.1z"/><circle cx="12" cy="12" r="3.4"/>',
}
export const stampIcon=(path:string)=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">'+path+'</svg>'

export function strikeControls(prefs:Pick<Settings,'lang'|'muted'>,loading=false,opening=false,noOutput=false){
  const th=prefs.lang==='th'
  const key=loading?'data-first':'data-do'
  const tool=(id:string,body:string,label:string,pressed?:boolean)=>
    '<button type="button" '+key+'="'+id+'" class="btn icon-btn" title="'+label+'" aria-label="'+label+'"'+
    (pressed===undefined?'':' aria-pressed="'+pressed+'"')+'>'+body+'</button>'
  return '<div class="cold-tools">'+
    (publicBuild?'<small class="entry-note">'+linkMeta[prefs.lang].notice+'</small>':'')+
    tool('language',th?'<span lang="en">EN</span>':'<span lang="th">ไทย</span>',th?'เปลี่ยนเป็นภาษาอังกฤษ':'Switch to Thai')+
    tool('mute',stampIcon(prefs.muted||noOutput?strikeMarks.mute:strikeMarks.sound),
      noOutput?(th?'เบราว์เซอร์นี้เล่นเสียงไม่ได้':'Audio unavailable in this browser'):(th?'ปิดเสียง':'Mute'),prefs.muted||noOutput)+
    tool('settings',stampIcon(strikeMarks.settings),th?'ตั้งค่า':'Settings',loading?opening:undefined)+'</div>'
}

// The hammer, forge stamp, tuned four-part rim and chisel marks are drawn
// at the same 2:1 stroke ratio as the smaller brass controls.
const dial=Array.from({length:56},(_,i)=>'<path d="M110 15v'+(i%7?'4':'9')+'" transform="rotate('+(i*360/56)+' 110 110)"/>').join('')
const notes=Array.from({length:4},(_,i)=>'<path class="quadrant q'+i+'" d="M115 24A86 86 0 0 1 196 105" transform="rotate('+(i*90)+' 110 110)"/>').join('')
function die(n:number) {
  return `<svg class="die" viewBox="0 0 220 220" aria-hidden="true">
  <defs>
    <linearGradient id="minted" x1="0" x2=".4" y2="1">
      <stop stop-color="#fff1c9"/><stop offset=".24" stop-color="#ffc15a"/><stop offset=".55" stop-color="#98613e"/>
      <stop offset=".7" stop-color="#f4ba70"/><stop offset="1" stop-color="#704126"/>
    </linearGradient>
    <radialGradient id="pit" cx=".45" cy=".5"><stop stop-color="#301b11"/><stop offset="1" stop-color="#100c09"/></radialGradient>
  </defs>
  <g fill="none" stroke="url(#minted)">
    <circle cx="110" cy="110" r="97" opacity=".48"/>
    <circle cx="110" cy="110" r="80" fill="url(#pit)" stroke-width="1.5"/>
    <circle cx="110" cy="110" r="75" opacity=".45"/>
    <g stroke="#b4864e" opacity=".82">${dial}</g>
    <g stroke-width="3" stroke="#5a3d24" class="cuts">${notes}</g>
    <path d="M110 6l4 5-4 5-4-5zm0 198 4 5-4 5-4-5zM6 110l5 4 5-4-5-4zm198 0 5 4 5-4-5-4z" fill="#ffc15a"/>
  </g>
  <g fill="url(#minted)">
    <path d="M53 111h116l-6 10h-21c-12 0-20 9-18 18l17 7v9H81v-9l16-7c3-12-8-16-20-17q-16-1-24-11"/>
    <path d="M80 158h62v3H80z"/>
  </g>
  <path d="M60 114h105M85 149h52" stroke="#fff1c9" opacity=".8"/>
  <path d="m111 117 9 8-9 10-9-10z" fill="#26180e" stroke="#ffc15a"/><path d="m111 121 4 4-4 5-4-5z" fill="#65edbf"/>
  <g class="arm"><g transform="rotate(-27 125 84)">
    <path d="M96 74h64l3 4v5l-3 3H96z" fill="url(#minted)"/><path d="M98 78h62" stroke="#372612" stroke-width="2"/>
    <path d="M86 58h23l3 4-2 9v18l3 7-4 5H85l-4-5 3-7V71l-2-9z" fill="url(#minted)" stroke="#26180e" stroke-width="2"/>
    <path d="M85 65h24m-25 28h26" stroke="#392315" stroke-width="2"/><path d="m96 71 7 8-7 8-6-8z" fill="#3a2515"/>
  </g></g>
  <path class="chips" d="m69 83 8 14m-21-1 14 6m54-3 9-7m-5 13 14-2" stroke="#ffc15a" fill="none" stroke-width="2"/>
  <circle class="soundwave" cx="110" cy="110" r="90" stroke="#ffc15a" fill="none"/>
  </svg><span class="strokes" aria-hidden="true">${[0,1,2,3].map(i=>'<i'+(i<n?' class="on"':'')+'></i>').join('')}</span>`
}
type Seal=Pick<Settings,'lang'|'stage'|'motion'|'keys'|'pad'>
export function strikeHint(prefs:Seal,n:number,resuming=false){
  const mode=document.documentElement.dataset.input
  const button=mode==='pad'?padButtons[prefs.pad.confirm]:codeTitle(prefs.keys.strike)
  return resuming?['เล่นต่อ','Continue']:n>=4?['กำลังเข้าค่าย','Heading to camp']:n>0?['ตีทั่งอีก '+(4-n)+' ครั้ง',n===3?'One more strike':(4-n)+' more strikes']:
    mode==='touch'?['แตะเพื่อตีทั่ง 4 ครั้ง','Tap to strike 4 times']:[`กด ${button} 4 ครั้งเพื่อตีทั่ง`,`Press ${button} to strike 4 times`]
}
export function strikePrompt(prefs:Seal,n:number,loading=false,resuming=false){
  const hint=strikeHint(prefs,n,resuming)
  const l=Number(prefs.lang==='en')
  return '<button type="button" '+(loading?'id="first-tap"':'data-do="strike"')+' data-hits="'+n+'" class="striker '+(loading?'receiving':'cold-prompt')+(n&&!loading?' again':'')+(prefs.motion?' ringing':'')+'">'+
    (!n||loading?die(n):'')+'<b>'+hint[l]+'</b>'+(prefs.stage?'<small>'+hint[1-l]+'</small>':'')+
    (n&&!loading?'<span class="notches">'+[0,1,2,3].map(i=>'<i class="'+(i<n?'on':'')+'"></i>').join('')+'</span>':'')+'</button>'
}
