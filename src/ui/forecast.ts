import { quantize, stats, sum, type DNA } from '../core/dna.ts'
import { MAX_MIX } from '../core/game.ts'
import { pair, type Translate } from './copy.ts'

// In an empty or full crucible there is no valid one-piece comparison.
const force=pair('เพิ่มแรงขุด','More power')
const timing=pair('ตีตรงจังหวะง่ายขึ้น','Easier timing')
const air=pair('ใช้อากาศน้อยลงต่อครั้ง','Less air per hit')
const yieldOre=pair('มีโอกาสได้แร่เพิ่ม','More frequent bonus ore')
const strengths=[
  [timing],[force],[air],[force],
  [force,air],[force],[force,timing],[force,yieldOre],
  [force],[force,air],[force,timing],[force,yieldOre],
]

// Keep the same grade, form and gift. Round each result exactly as on the pick
// before subtracting so the difference matches the two displayed readings.
export function oreForecast(t:Translate,mix:number[],i:number,sample:DNA|null,base:ReturnType<typeof stats>|null) {
  const fields:string[]=[]
  if(!sample||!base||sum(mix)>=MAX_MIX) {
    for(const s of strengths[i])fields.push('<span>'+t(s.th,s.en)+'</span>')
  }else{
    const added=mix.slice()
    added[i]++
    const next=stats({...sample,alloy:quantize(added)})
    const change=(label:string,value:number,unit='',lower=false)=>{
      if(!value)return
      const good=lower?value<0:value>0
      fields.push('<span data-benefit="'+good+'">'+label+' <b>'+(value>0?'+':'−')+Math.abs(value)+unit+'</b></span>')
    }
    const diff=(after:number,before:number)=>Math.round((Number(after.toFixed(2))-Number(before.toFixed(2)))*100)/100
    change(t('แรงขุด','Power'),diff(next.power,base.power))
    change(t('ใช้อากาศ','Air use'),diff(next.strikeAir,base.strikeAir),'',true)
    change(t('ช่วงกด','Beat'),Math.round(next.window*1000)-Math.round(base.window*1000),' ms')
    const bonus=Math.round(next.bonus*1000)-Math.round(base.bonus*1000)
    if(bonus)fields.push('<span data-benefit="'+(bonus>0)+'">'+t('โอกาสได้แร่เพิ่ม','Bonus ore')+
      ' <b>'+(bonus>0?'↑':'↓')+(Math.round(next.bonus*1000)/10)+'%</b></span>')
    if(!fields.length)fields.push('<span>'+t('ค่าเดิมทุกด้าน','Same stats')+'</span>')
  }
  return '<div class="ore-forecast" id="forecast-'+i+'">'+fields.join(' ')+'</div>'
}
