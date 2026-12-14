import { keyCodes,padButtons,type Settings,type Binding } from './settings.ts'
import type { Control } from '../input/pad.ts'
import { ORES } from '../core/dna.ts'

/** Original interface marks. The same silhouettes appear in ore, bag, forge and Hall. */
const marks = {
  sound:'<path d="M4 9h4l5-5v16l-5-5H4z" fill="currentColor"/><path d="M16 8a5.5 5.5 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  settings:'<path d="m10 2 4 0 .75 2.4 2.1.91 2.46-.99 2.22 3.44-1.82 1.99.14 2.35 2.15 1.7-1.45 3.7-2.57-.03-1.76 1.55-.22 2.57-3.95.51-1.17-2.24-2.1-.61-2.28 1.32-2.8-2.94 1.29-2.22L4.25 13 2 11.86l.62-3.95 2.52-.22L6.5 6l-.02-2.1z"/><circle cx="12" cy="12" r="3.4"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  play:'<path d="M6 4v16l14-8z" fill="currentColor"/>',
  pick:'<path d="m4 19 12-12 2 2L6 21H3zm0-15c7.2-1.1 16.8 7.2 16.9 15.8l-6-8.1-2.7-2.6z" fill="currentColor"/>',
  drill:'<path d="M5 4h10l3 3v4h-6L5 21H2l6-10H4l-2-5z" fill="currentColor"/><path d="M18 7l4 2-4 2M8 4V2h4v2"/>',
  hammer:'<path d="m4 18 9-10 3 3-10 10H3zM9 6l5-5 9 9-5 5z" fill="currentColor"/>',
  strike:'<path d="m4 20 10-10m-6-6 4-2 9 9-2 4-5-3-4-4zm7 16h6m-4-3 4-1M4 6v4M2 8h4"/>',
  wallet:'<path d="m5 5 12-3v4H5a2 2 0 0 1-2-2v14a2 2 0 0 0 2 2h16V7H6M21 11h-5a2 2 0 0 0 0 4h5"/><circle cx="16" cy="13" r=".72"/>',
  flag:'<path d="M5 22V3m0 1C11 0 14 9 21 4v10c-7 4-10-4-16 0z" fill="currentColor"/>',
  geode:'<path d="m2.5 11 4-7L15 2l6 6 .5 7-6 6-8.5-.7-4-5zm4.5 1 2.5-4.5L14 7l3 4-.5 4-5 2-4-3z"/><path d="M13 2 11 7m5 8 3 3M3 12l4 1"/>',
  anvil:'<path d="M2 6h20v4h-3l-3 3v3l3 2v2H7v-2l3-2v-3L5 11z" fill="currentColor"/><path d="M10 6V4h9v2M2 20h20"/>',
  dive:'<path d="M12 2v14M6 10l6 6 6-6M3 16l9 6 9-6"/>',
  shop:'<path d="M4 12v9h16v-9M3 9l2-6h14l2 6M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 9l1-6m5 6-1-6M8 21v-6h5v6"/>',
  hall:'<path d="M2 9h20L12 3zM4 19h16M2 22h20M6 10v8m6-8v8m6-8v8"/>',
  bag:'<path d="M5 10a7 7 0 0 1 14 0v9q0 2-2 2H7q-2 0-2-2zM9 4V2h6v2M4 12H2v6h3m15-6h2v6h-3M8 17v-4h8v4z"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  right:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  link:'<path d="M12 5H4v15h15v-7M14 3h7v7m0-7L10 14"/>',
  floor:'<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  clamp:'<path d="M3 7V3h4m10 0h4v4m0 10v4h-4M7 21H3v-4"/><circle cx="12" cy="12" r="4"/>',
  recall:'<path d="M12 21V4M5 11l7-7 7 7M3 20h18"/>',
  echo:'<path d="M10 7v7m4-7v7M10 17q2 3 4 0M6 6q-5 6 0 12m12-12q5 6 0 12M3 4q-6 8 0 16M21 4q6 8 0 16"/>',
  ping:'<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M7 7a7 7 0 0 0 0 10m10-10a7 7 0 0 1 0 10M4 4a11.3 11.3 0 0 0 0 16M20 4a11.3 11.3 0 0 1 0 16"/>',
  tank:'<path d="M10 6V3m4 3V3M8 3h8M6 11q0-5 6-5t6 5v8q0 2-2 2H8q-2 0-2-2zM6 12h12M6 17h12"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 5h2m3 0h2m3 0h.1"/>',
  camera:'<path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4.4"/><path d="M18.5 9h.2"/>',
  mic:'<rect x="8.3" y="2" width="7.4" height="13" rx="3.7"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-3 0h6"/>',
  wave:'<path d="M2 12h3l2-6 4 13 3-16 3 14 2-5h3"/>',
  coin:'<circle cx="12" cy="12" r="9.5" fill="#b4702d" stroke="#ffca5b"/><circle cx="12" cy="12" r="7" fill="#ffcf63" stroke="#f9ae37"/><path d="m12 8 3 4-3 4-3-4z" stroke="#a96222" fill="#ffde8a"/>',
  shadow:'<path fill="#5d416f" stroke="#c796ec" d="m3 3 5 4h8l5-4-1 9v4l-4 4-4-2-4 2-4-4v-4z"/><path stroke="#fff" d="m7 11 3 1.5m7-1.5-3 1.5"/>',
  reroll:'<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
  minus:'<path d="M5 12h14"/>', plus:'<path d="M5 12h14M12 5v14"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  check:'<path d="m3 12 6 6L21 5"/>',
  record:'<path d="M2 7 12 2l10 5v10l-10 5-10-5zM2 7l10 5 10-5m-10 5v10M7 4l10 5"/>',
  star:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z" fill="currentColor"/>',
  flame:'<path d="M11 2c5 3 6 8 4 10 2-.2 4-2 4-4 5 10-3 14-7 14-6 0-10-6-7-12 1 1 2 2 3 2-1-4 3-6 3-10z" fill="currentColor"/>',
  music:'<path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="18.5" rx="3" ry="2.5" fill="currentColor"/><ellipse cx="17" cy="16" rx="3" ry="2.5" fill="currentColor"/>',
}
export type Mark = keyof typeof marks
export const icon=(id:Mark)=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">'+marks[id]+'</svg>'
const ores=[
  '<path fill="#00b8ba" d="m17 4 6 9-4 13-6 4-5-6 2-14zM9 17l-5-4-3 5 5 9 5 2m11-10 6-6 3 6-5 7-6 2"/><path fill="#8cfff2" d="m17 4-1 11-6-5zm-4 26 3-15 7-2-4 13zm10-10 5-7-2 9z"/><path fill="#fff" d="m16 15 1-11 6 9z"/>',
  '<path fill="#e88b20" d="m2 20 8-7 6 12-8 5-6-3zM7 7l12-5 8 4 3 13-11 6-9-5z"/><path fill="#ffd370" d="m7 7 9 4 3 14-9-5zM2 20l7-4 4 6-6 3z"/><path fill="#fff3c2" d="m7 7 12-5 8 4-11 5z"/><path fill="#ffb928" d="m16 11 11-5 3 13-11 6z"/>',
  '<circle cx="16" cy="16" r="11.2" fill="#9d91fb"/><circle cx="13" cy="13" r="7.4" fill="#c0bfff"/><ellipse cx="16" cy="16" rx="15.3" ry="5.5" transform="rotate(-32 16 16)" stroke="#f8e9ff" stroke-width="1.65"/><circle cx="12" cy="10" r="3" fill="white"/>',
  '<path d="m16 1 5 9 10 2-8 8 2 10-9-5-10 5 2-11-7-7 10-2z" fill="#ea386e"/><path d="m16 1 3 13 12-2-11 6 5 12-9-9-10 9 6-12-11-6 12 2z" fill="#ff90b9"/><path d="m16 9 5 7-5 6-5-6z" fill="#ffe4f1"/>',
  '<g stroke-width="4" fill="none"><path stroke="#c6502c" d="m3 13 8-9 11 1 7 9-2 9-10 6-11-3Z"/><path stroke="#ff9166" d="m3 11 8-9 11 1 7 9-2 9-10 6-11-3Z"/><path stroke-width="2.4" stroke="#ffe4d7" d="m7 12 6-6 7 1"/></g>',
  '<path fill="#eda20d" d="M16 1 27 19 23 28 14 31 5 25 4 18Z"/><path d="M16 1 20 21 14 29 5 18Z" fill="#fff568"/><path fill="#fffddb" d="m16 5-5 14 2 4-6-4z"/><circle cx="19" cy="21" r="4.6" fill="#fffbd9"/>',
  '<path fill="#07aa80" d="M15 29 1 17l7 1L3 6l11 7L16 2l3 10L30 6l-6 12 7-2-12 13z"/><path fill="#83ffb1" d="m15 23-12-17 9 6zm4 0 11-17-9 6z"/><path fill="#deffed" d="m16 2 4 14-4 14-4-14z"/>',
  '<path fill="#ee2943" d="M16 30 2 16 1 10l4-6 6-1 5 5 6-5 6 1 3 7-1 5Z"/><path d="M16 26 3 12l4-7 5 1 4 6 6-6 5 1 2 6z" fill="#ff6058"/><path d="M8 6l4 1-6 7-2-3z" fill="#ffe0bd"/>',
  '<path stroke="#4556a2" stroke-width="5" d="M4 29 12 6 M11 29 19 6 M18 29 26 6"/><path stroke="#97bbff" stroke-width="4" d="M4 26 12 3 M11 26 19 3 M18 26 26 3"/><path stroke="white" stroke-width="4" d="M11 6 12 3 M18 6 19 3 M25 6 26 3"/>',
  '<path fill="none" stroke="#ae62ec" stroke-width="3" d="M16 2 27 12 16 23 5 12z"/><path fill="none" stroke="#e3aaff" stroke-width="2" d="M16 8 28 20 16 30 4 20z"/><path fill="#ffffff" d="m16 10 4 6-4 6-4-6z"/>',
  '<path fill="#22bbef" d="M23 2 9 6 2 16l5 10 12 4 9-5-12-4-3-9z"/><path fill="#a7f8ff" d="M23 2 9 6l-7 10 6 6 5-10Z"/><path fill="white" d="m22 8 4 6-4 6-4-6z"/>',
  '<circle cx="16" cy="16" r="10" fill="none" stroke="#ffd470"/><path fill="#ffe587" d="m16 0 3 11 8-6-5 9 10 2-10 2 5 9-8-6-3 11-3-11-8 6 5-9-10-2 10-2-5-9 8 6z"/><path fill="#fffbe8" d="m16 2 2 12 12 2-12 2-2 12-2-12-12-2 12-2z"/>',
]
// The assay marks carry the same 1–4 count on the bank, buttons and rock.
const assay=Array.from({length:4},(_,k)=>{
  let path=''
  for(let i=0;i<=k;i++)path+='M'+(15+(2*i-k)*3)+' 22h2v8h-2Z'
  return '<g class="assay"><path fill="#151716" d="M3 20h26v12H3Z"/><path fill="#fff1d0" d="'+path+'"/></g>'
})
export function gem(i:number){
  return '<svg viewBox="0 0 32 32" class="gem" aria-hidden="true" style="--tint:'+ORES[i].hue+'">'+ores[i]+assay[i%4]+'</svg>'
}
const faces:Record<string,Control>={Q:'ping',R:'ascend',Space:'confirm',Esc:'back',C:'radio',L:'language',M:'mute','/':'pause'}
const names:Record<string,string>={}
let controls:Settings['pad']|undefined
export const codeTitle=(s:string)=>s.replace(/^Key|^Digit/,'').replace(/^Arrow/,'').replace(/^Slash$/,'/').replace('BracketLeft','[').replace('BracketRight',']')
export function prompts(p:Settings){
  controls=p.pad
  for(const k of Object.keys(keyCodes) as Binding[])names[codeTitle(keyCodes[k])]=codeTitle(p.keys[k])
  document.documentElement.style.setProperty('--prev','"'+padButtons[p.pad.prev]+'"')
  document.documentElement.style.setProperty('--next','"'+padButtons[p.pad.next]+'"')
}
export function key(k:string){
  const b=faces[k],face=b?padButtons[controls?.[b]??b]:''
  return '<kbd'+(face?' data-face="'+face+'"':'')+'>'+esc(names[k]??k)+'</kbd>'
}
export const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

export function logo(){
  // A single hand-lettered face with an inset bevel and a stepped bronze extrusion.
  const path='M43 82H158L189 111V209L157 240H43ZM96 124V199H127L137 189V134L126 124ZM211 82H298V119H282V203H298V240H211V203H227V119H211ZM352 82H470L491 106V135H438V126L430 119H383L373 129V194L383 204H427L438 194V180H405V147H491V213L461 240H351L320 210V113Z'
  const small="M116 11H135V53H162V68H116ZM171 11H216V24H188V33H212V45H188V54H216V68H171ZM225 11H278V26H260V68H243V26H225ZM289 8H305L299 31H287ZM327 11H371L377 18V27H355V24H334V33H364L377 43V57L366 68H325L314 59V51H334V55H356V46H329L315 36V21Z"
  return `<svg class="logo" viewBox="0 -4 532 277" aria-label="Let's Dig" role="img">
  <defs>
    <linearGradient id="amber" x2="0" y2="1"><stop stop-color="#fff7ac"/><stop offset=".39" stop-color="#ffda5e"/><stop offset=".4" stop-color="#ffcd4a"/><stop offset="1" stop-color="#f79722"/></linearGradient>
    <linearGradient id="ice" x2="0" y2="1"><stop stop-color="#fffce8"/><stop offset="1" stop-color="#b8dfd9"/></linearGradient>
    <path id="deep" d="${path}" fill-rule="evenodd"/><path id="lets" d="${small}"/>
  </defs>
  <g transform="translate(1 0) skewX(-3)" stroke-linejoin="round">
    <g stroke="#111522" stroke-width="24"><use href="#deep" y="12"/><use href="#deep"/><use href="#lets" x="19"/></g>
    <use href="#deep" stroke="#834318" stroke-width="7" y="12"/><use href="#deep" fill="#ca7021" y="7"/>
    <use href="#deep" fill="url(#amber)" stroke="#ffe592" stroke-width="3"/>
    <path fill="#fff8cc" d="M45 84h112l7 6H52v142l-7 6zm169 0h82v5h-82zm139 0h114l5 5H355l-27 27v87l-6 6v-94z"/>
    <path fill="#b5722a" d="m114 82 7 12-11 9 5-11-6-10zm241 157 20-19-5 13 8 6zm100-92 8 6-14 12 6-11-9-7zm-206 93 6-13 7 13z"/>
    <path fill="#fff2a9" d="m190 103 18-2v33zM46 179l36-9-36 22zM326 182l34-17-34 28z" opacity=".14"/>
    <use href="#lets" x="19" y="5" fill="#6d746d" stroke="#111522" stroke-width="13" stroke-linejoin="round"/>
    <use href="#lets" x="19" fill="url(#ice)" stroke="#fff6d5" stroke-width="1.6"/>
    <path d="m101 31 12 8-12 8-37-8zm331 0-12 8 12 8 37-8z" fill="#ffd264" stroke="#221b25" stroke-width="4"/>
    <path d="M488 59q4 24 25 27-22 5-25 26-4-21-27-26 22-3 27-27M49 200q3 16 17 19-15 3-17 18-3-15-19-18 16-3 19-19" fill="#fffcda"/>
  </g></svg>`
}
