import { publicBuild } from '../assets.ts'
import { profileSlot, utcDay } from '../core/day.ts'
import type { Lang } from '../core/lines.ts'
import type { Look } from '../world/index.ts'

export const buses=['master','music','ambience','effects','voice','interface'] as const
export type Bus = typeof buses[number]
export type Settings = Look & {
  lang:Lang; stage:boolean; day:string; muted:boolean; captions:boolean; latency:number
  levels:Record<Bus,number>
}
export function read(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function keep(key:string,value:unknown) {
  try { localStorage.setItem(key,JSON.stringify(value));return true }
  catch { return false }
}
export const settingsKey='letsdig.prefs.v1'
export function preferences(): Settings {
  const query=new URLSearchParams(location.search)
  const base:Settings = {
    lang:'th',stage:false,day:'',muted:false,captions:true,
    latency:0,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
    flash:true,shake:true,quality:'auto',levels:{master:1,music:1,ambience:1,effects:1,voice:1,interface:1},
  }
  try {
    const s=JSON.parse(read(settingsKey) ?? '{}')
    if (s.day)base.day=utcDay()
    if (s.lang==='en')base.lang='en'
    for(const k of ['stage','muted','captions','motion','flash','shake'] as const) if(typeof s[k]==='boolean')base[k]=s[k]
    if (['low','medium','high','ultra','auto'].includes(s.quality)) base.quality=s.quality
    if (Number.isFinite(s.latency) && Math.abs(s.latency)<=.22)base.latency=s.latency
    for (const bus of buses) if(s.levels?.[bus]>=0 && s.levels?.[bus]<=1)base.levels[bus]=Number(s.levels[bus])
  } catch { /* Fresh profile. */ }
  if(document.documentElement.dataset.stage==='1')base.stage=true
  const chosen=query.get('daily')
  if(chosen!==null){
    const today=utcDay()
    // Previous maps are available only if this device has that save.
    const archived=/^\d{4}-\d\d-\d\d$/.test(chosen) && chosen<=today &&
      Number.isFinite(Date.parse(chosen)) && utcDay(Date.parse(chosen))===chosen && read(profileSlot(false,chosen))
    base.day=chosen==='1'?today:archived?chosen:''
  }
  if(!publicBuild&&query.has('stage'))base.stage=query.get('stage')==='1'
  if(publicBuild)base.stage=false
  if(query.get('lang')==='en' || query.get('lang')==='th')base.lang=query.get('lang') as Lang
  if (!base.motion)base.shake=false
  if(base.stage)base.captions=true
  return base
}
