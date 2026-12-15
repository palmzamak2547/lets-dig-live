import { publicBuild } from '../assets.ts'
import type { DigGame } from '../core/game.ts'
import type { Control } from '../input/pad.ts'
import type { Recovery } from '../storage/recovery.ts'
import { choices,buses,switches,defaults,remap,allowedCode,isBinding,keyCodes,padButtons,pictures,type Settings,type Switch,type Choice,type Pin,type Visual } from './settings.ts'
import { pages,type Cabinet,type Dial,type Page } from './cabinet.ts'
import { pair } from './copy.ts'
import type { PanelState } from './panels.ts'

export const visuals:readonly string[]=['quality','fps','resolution','detail','shade']
export function picture(m:Cabinet,k:Dial,v:string,accept=false){
  if(!accept&&m.policy.warn(k,v)){m.confirm={name:k,value:v};return false}
  m.confirm=undefined
  m.policy.set(k,v)
  return true
}
export function selectOption(m:Cabinet,p:Settings,k:Choice,v:string){
  if(!Object.hasOwn(choices,k)||!(choices[k] as readonly string[]).includes(v))return
  m.status=undefined
  if(visuals.includes(k))picture(m,k as Visual,v)
  else Object.assign(p,{[k]:v})
}
export function bindKey(m:Cabinet,p:Settings,value:string){
  if(!m.bind)return false
  const b=m.bind
  if(value==='Escape'){m.bind=undefined;return true}
  if(b.device==='keys'){
    if(!allowedCode(value)||!isBinding(b.key)){
      m.status=pair('ใช้ปุ่มนี้ไม่ได้ ลองกดปุ่มอื่น','That key isn’t available. Try another.')
      return true
    }
    remap(p.keys,b.key,value)
  }else{
    if(!Object.hasOwn(padButtons,value))return false
    remap(p.pad,b.key as Control,value)
  }
  m.bind=m.status=undefined
  return true
}

export function toggle(p:Settings,k:Switch){
  if(p.stage&&k==='captions'||!(switches as readonly string[]).includes(k))return
  p[k]=!p[k]
  p.manual[k]=true
  if(k==='motion'&&!p.manual.shake)p.shake=p.motion
}
export function restoreSetting(m:Cabinet,p:Settings,k:Pin){
  const d=m.policy.device
  const a=defaults(p.stage,navigator.language,!d.reduced,d.contrast)
  if(k==='latency')p.latency=d.calibrated
  else if(k==='lang')p.lang=a.lang
  else if(Object.hasOwn(a.levels,k))p.levels[k as typeof buses[number]]=1
  else if((switches as readonly string[]).includes(k))p[k as Switch]=a[k as Switch]
  else return
  delete p.manual[k]
}
export function adjust(m:Cabinet,s:PanelState,id:string){
  const p=s.prefs
  const [action,value]=id.split('-')
  m.status=undefined
  s.notice=undefined
  if(id==='remap'){m.page='play';return true}
  if(action==='tab'&&pages.includes(value as Page)&&(value!=='stage'||!publicBuild&&p.stage)){
    m.page=value as Page
    m.bind=m.confirm=undefined
  }else if(id==='factory'){
    const d=m.policy.device
    const a=defaults(p.stage,navigator.language,!d.reduced,d.contrast)
    Object.assign(p,a,{day:p.day,latency:d.calibrated})
    m.policy.reset()
    m.confirm=m.bind=undefined
    m.status=pair('คืนค่าตั้งต้นแล้ว','Default settings restored.')
  }else if(id==='reset-keys'){
    Object.assign(p.keys,keyCodes)
    for(const k of Object.keys(padButtons) as Control[])p.pad[k]=k
    m.bind=undefined
  }else if(action==='bind'){
    if(value==='cancel')m.bind=undefined
    else if(m.gamepad&&Object.hasOwn(padButtons,value))m.bind={device:'pad',key:value as Control}
    else if(!m.gamepad&&isBinding(value))m.bind={device:'keys',key:value}
  }else if(action==='map'){
    m.gamepad=value==='pad'
    m.bind=undefined
  }else if(id==='more-picture')m.details=!m.details
  else if(action==='auto')restoreSetting(m,p,value as Pin)
  else if(action==='preset'&&Object.hasOwn(pictures,value))picture(m,'preset',value)
  else if(id==='decline')m.confirm=undefined
  else if(id==='accept'&&m.confirm)picture(m,m.confirm.name,m.confirm.value,true)
  else if(action==='toggle'&&value!=='stage')toggle(p,value as Switch)
  else return false
  return true
}
export async function progressCode(m:Cabinet,s:PanelState,store:Recovery,id:string,
  swap:(g:DigGame)=>void,redraw:()=>void){
  if(m.busy||s.prefs.stage||!s.g.paused)return
  const owner=s.g
  s.notice=m.status=undefined
  const field=document.getElementById('journey-code') as HTMLTextAreaElement|null
  if(field)m.text=field.value
  if(id==='in'){m.text='';m.code='in';redraw();return}
  if(id==='cancel'){m.code='in';redraw();return}
  if(id==='copy'&&m.code==='out'){
    field?.focus();field?.select()
    let timer=0
    try{
      await Promise.race([navigator.clipboard.writeText(m.text),new Promise<never>((_,fail)=>{timer=window.setTimeout(fail,1900)})])
      m.status=pair('คัดลอกรหัสแล้ว','Code copied.')
    }catch{
      m.status=pair('เลือกรหัสให้แล้ว กดคัดลอก หรือแตะค้างแล้วเลือกคัดลอก','Code selected. Choose Copy, or press and hold the code to copy it.')
    }finally{clearTimeout(timer)}
    redraw()
    document.querySelector<HTMLTextAreaElement>('#journey-code')?.select()
    return
  }
  const code=m.text
  m.busy=true
  redraw()
  try{
    if(id==='export'){
      const value=await store.exportCode(owner)
      if(!value||s.g!==owner||!owner.paused)return
      m.text=value
      m.code='out'
    }
    if(id==='review'&&m.code==='in'&&await store.checkCode(code)&&s.g===owner&&owner.paused)m.code='replace'
    if(id==='apply'&&m.code==='replace'){
      const game=await store.importCode(code)
      if(game&&s.g===owner){
        m.code=undefined
        m.text=''
        m.status=pair('เปิดเซฟแล้ว กดเล่นต่อได้เลย','Save restored. Select Resume game to continue.')
        swap(game)
      }
    }
  }finally{m.busy=false;redraw()}
}