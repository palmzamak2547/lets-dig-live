import { profileSlot, utcDay } from '../core/day.ts'
import { publicBuild } from '../assets.ts'
import type { Lang } from '../core/lines.ts'
import type { Look } from '../world/index.ts'
import type { Control } from '../input/pad.ts'

export const buses=['master','music','ambience','effects','voice','interface'] as const
export type Bus = typeof buses[number]
export const switches=['captions','motion','flash','shake','contrast','colour','muted'] as const
export type Switch = typeof switches[number]
export const choices={
  quality:['auto','low','medium','high','ultra'],
  resolution:['auto','56','70','85','100'],
  fps:['auto','30','60','90','120','144','165'],
  detail:['auto','light','full'],
  shade:['auto','contact','soft'],
  hand:['auto','right','left','both'],
  controls:['auto','keys','pad','touch'],
  forgeTempo:['100','125'],
  size:['auto','normal','large','largest'],
  repeat:['auto','hold','toggle','single'],
} as const
export type Choice=keyof typeof choices
export type Visual='quality'|'resolution'|'fps'|'detail'|'shade'
export type Preset='auto'|'smooth'|'balanced'|'beautiful'|'saver'
export type Picture=Pick<Settings,Visual|'preset'>
export const pictures:Record<Preset,Picture>={
  auto:{quality:'auto',resolution:'auto',fps:'auto',detail:'auto',shade:'auto',preset:'auto'},
  smooth:{quality:'low',resolution:'70',fps:'auto',detail:'light',shade:'contact',preset:'smooth'},
  balanced:{quality:'medium',resolution:'auto',fps:'60',detail:'auto',shade:'auto',preset:'balanced'},
  beautiful:{quality:'ultra',resolution:'100',fps:'auto',detail:'full',shade:'soft',preset:'beautiful'},
  saver:{quality:'low',resolution:'56',fps:'30',detail:'light',shade:'contact',preset:'saver'},
}
export const pictureOf=(s:Settings):Picture=>({preset:s.preset,quality:s.quality,resolution:s.resolution,fps:s.fps,detail:s.detail,shade:s.shade})
export const codeTitle=(s:string)=>s.replace(/^Key|^Digit/,'').replace(/^Arrow/,'').replace('BracketLeft','[').replace('BracketRight',']')
export const keyCodes={strike:'Space',jump:'KeyE',ping:'KeyQ',climb:'KeyR',forge:'KeyF',shop:'KeyT',hall:'KeyH',
  left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',photo:'KeyI',radio:'KeyC',stones:'KeyB',language:'KeyL',mute:'KeyM',settings:'Slash'}
export type Binding=keyof typeof keyCodes
export const padButtons={confirm:'A',back:'B',ping:'X',ascend:'Y',prev:'LB',next:'RB',strike:'RT',language:'View',pause:'Menu',radio:'L3',mute:'R3',left:'←',right:'→',up:'↑',down:'↓'} satisfies Record<Control,string>
export type Pin=Switch|Bus|'latency'|'lang'
export type Settings = Look & {[K in Choice]:(typeof choices)[K][number]} & Record<Switch,boolean> & {
  lang:Lang; stage:boolean; day:string; latency:number; preset:Preset
  levels:Record<Bus,number>; manual: Partial<Record<Pin,true>>
  keyVersion:2; keys:Record<Binding,string>; pad:Record<Control,Control>
}
export function read(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function keep(key:string,value:unknown) {
  try { localStorage.setItem(key,JSON.stringify(value));return true }
  catch { return false }
}
export const settingsKey='letsdig.prefs.v1'
export const deviceLang=(lang:string):Lang=>/^th(?:-|$)/i.test(lang)?'th':'en'
export function switchLanguage(prefs:Settings){
  prefs.lang=prefs.lang==='th'?'en':'th'
  prefs.manual.lang=true
  // A language link outranks storage at startup. Keep a reload of that
  // same link from undoing a choice made on either side of the handoff.
  const url=new URL(location.href)
  if(!url.searchParams.has('lang'))return
  url.searchParams.set('lang',prefs.lang)
  try{history.replaceState(history.state,'',url)}catch{/* Some embedded browsers deny history changes. */}
}
export function defaults(stage=false,language=navigator.language,motion=!matchMedia('(prefers-reduced-motion: reduce)').matches,contrast=matchMedia('(prefers-contrast: more)').matches):Settings {
  return {
    ...pictures.auto,stage,lang:stage?'th':deviceLang(language),day:'',captions:true,
    muted:false,motion,shake:motion,flash:motion,contrast,colour:false,latency:0,
    hand:'auto',repeat:'auto',controls:'auto',forgeTempo:'100',size:'auto',manual:{},
    levels:{master:1,music:1,ambience:1,effects:1,voice:1,interface:1},
    keyVersion:2,keys:{...keyCodes},pad:Object.fromEntries(Object.keys(padButtons).map(k=>[k,k])) as Record<Control,Control>,
  }
}
export const isBinding=(b:string):b is Binding=>Object.hasOwn(keyCodes,b)
export const allowedCode=(code:string)=>/^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Comma|Period|Slash|Semicolon|Quote|Backquote|Backslash|Minus|Equal|BracketLeft|BracketRight|Arrow(?:Up|Left|Down|Right))$/.test(code)
export function remap<T extends string>(map:Record<T,string>,key:T,next:string){
  if(!Object.hasOwn(map,key))return
  const owner=(Object.keys(map) as T[]).find(k=>map[k]===next)
  if(owner)map[owner]=map[key]
  map[key]=next
}
export function applyStored(base:Settings,s:Partial<Settings>){
  if(!s||typeof s!=='object')return base
  const options=base.manual
  const pins=s.manual&&typeof s.manual==='object'?s.manual:null
  const explicit=(key:Pin)=>!pins||pins[key]===true
  if(s.day)base.day=utcDay()
  if((s.lang==='en'||s.lang==='th')&&explicit('lang')){base.lang=s.lang;options.lang=true}
  for(const k of switches){
    const v=s[k]
    if(typeof v==='boolean'&&explicit(k)){base[k]=v;options[k]=true}
  }
  for(const k of Object.keys(choices) as Choice[]){
    const v=s[k]
    if(typeof v==='string'&&(choices[k] as readonly string[]).includes(v))Object.assign(base,{[k]:v})
  }
  if(s.preset&&Object.hasOwn(pictures,s.preset))base.preset=s.preset
  if(typeof s.latency==='number'&&Number.isFinite(s.latency)&&Math.abs(s.latency)<=.22&&explicit('latency')){
    base.latency=s.latency
    if(pins||s.latency!==0)options.latency=true
  }
  for(const b of buses){
    const v=s.levels?.[b]
    if(typeof v==='number'&&v>=0&&v<=1&&explicit(b)){base.levels[b]=v;options[b]=true}
  }
  // Upgrade the old default once. Keep an occupied E and any new choice of J.
  const oldJump=!s.keyVersion&&s.keys?.jump==='KeyJ'&&!Object.values(s.keys).includes('KeyE')
  for(const b of Object.keys(base.keys) as Binding[]){
    if(b==='jump'&&oldJump)continue
    const v=s.keys?.[b]
    if(typeof v==='string'&&allowedCode(v))remap(base.keys,b,v)
  }
  for(const b of Object.keys(base.pad) as Control[]){
    const v=s.pad?.[b]
    if(typeof v==='string'&&Object.hasOwn(padButtons,v))remap(base.pad,b,v)
  }
  return base
}
export function preferences():Settings {
  const query=new URLSearchParams(location.search)
  let saved:Partial<Settings>={}
  try{saved=JSON.parse(read(settingsKey)??'{}')??{}}catch{/* defaults */}
  const stage=!publicBuild&&(query.has('stage')?query.get('stage')==='1':document.documentElement.dataset.stage==='1'||saved.stage===true)
  const base=applyStored(defaults(stage),saved)
  const chosen=query.get('daily')
  if(chosen!==null){
    const today=utcDay()
    const archived=/^\d{4}-\d\d-\d\d$/.test(chosen)&&chosen<=today&&
      Number.isFinite(Date.parse(chosen))&&utcDay(Date.parse(chosen))===chosen&&read(profileSlot(false,chosen))
    base.day=chosen==='1'?today:archived?chosen:''
  }
  const lang=query.get('lang')??(publicBuild&&/^\/(en|th)\/?$/.test(location.pathname)&&!base.manual.lang?location.pathname.slice(1,3):null)
  if(lang==='en'||lang==='th'){base.lang=lang;base.manual.lang=true}
  if(!base.motion&&!base.manual.shake)base.shake=false
  if(base.stage)base.captions=true
  return base
}
