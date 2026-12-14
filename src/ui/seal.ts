import type { Settings } from './settings.ts'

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
export function strikePrompt(prefs:Pick<Settings,'lang'|'stage'|'motion'>,n:number,loading=false,resuming=false){
  const mode=document.documentElement.dataset.input
  const hint=resuming?['เล่นต่อ','Continue']:n>=4?['ลงเหมือง','Dive']:n>0?['ตีอีกที','Strike again']:
    mode==='touch'?['แตะเพื่อตีทั่ง','Tap to strike']:mode==='pad'?['กด A เพื่อตีทั่ง','Press A to strike']:['กดปุ่มไหนก็ได้เพื่อตีทั่ง','Press any key to strike']
  const l=Number(prefs.lang==='en')
  return '<button type="button" '+(loading?'id="first-tap"':'data-do="strike"')+' data-hits="'+n+'" class="striker '+(loading?'receiving':'cold-prompt')+(n&&!loading?' again':'')+(prefs.motion?' ringing':'')+'">'+
    (!n||loading?die(n):'')+'<b>'+hint[l]+'</b>'+(prefs.stage?'<small>'+hint[1-l]+'</small>':'')+
    (n&&!loading?'<span class="notches">'+[0,1,2,3].map(i=>'<i class="'+(i<n?'on':'')+'"></i>').join('')+'</span>':'')+'</button>'
}
