import { clamp, ORES } from '../core/dna.ts'
import type { History } from '../core/profile.ts'
import { note, pitch, type Note, type Shape } from './score.ts'

export type Haul = Pick<History, 'count' | 'bonus' | 'lost'>

/** Short cuts from the same wood, metal and glass heard underground.
 * The latch hits on the input frame. Any second piece belongs to the rebound. */
function part(id:string, gain:number, rate:number, delay=0, shape:Shape={}, pan=0):Note {
  return {
    ...note(id,gain,rate,pan,delay,'interface'),
    shape:{hold:.043,release:.107,...shape},
  }
}

function latch(rate:number, strength=.33, delay=0) {
  return part('tick',strength,rate,delay,{hold:.013,release:.096})
}
function glass(rate:number, gain=.21, delay=.014) {
  return part('ui',gain,rate,delay,{offset:.026,lowpass:4900,release:.14})
}
function coin(rate:number, delay=0, gain=.53, pan=0) {
  return part('coin',gain,rate,delay,{offset:.026,hold:.075,lowpass:5600,release:.207},pan)
}
function hinge(rate:number, closing=false) {
  return [
    latch(rate*.75,.37),
    part('hammer',.22,rate*.53,0,{lowpass:1840,release:.18}),
    part('anvil',.21,rate*.71,.012,{bend:closing?390:-340,lowpass:2100,release:.22}),
    latch(rate*(closing?.65:1.43),.24,.081),
  ]
}

function colour(action:string) {
  let key=0
  for(const letter of action)key=(key*31+letter.charCodeAt(0))>>>0
  return pitch((key%13)-6)
}

export function controls(action:string):Note[] {
  const [name,value]=action.split('-')
  const index=Number(value)||0
  const rate=colour(action)
  switch(name) {
    // These actions play their materials or an error at the point of contact.
    case 'strike': case 'dive': case 'ping': case 'climb': case 'sound':
    case 'play': case 'first': case 'audition': case 'guess': case 'shake':
    case 'sell': case 'tank': case 'helper': case 'go': return []
    case 'settings': return hinge(.95)
    case 'resume': return hinge(1.07,true)
    case 'back': return hinge(.78,true)
    case 'shop': return [...hinge(1.16),coin(.8,.048,.38)]
    case 'forge': return [latch(.61,.37),part('anvil',.38,.43,.005,{lowpass:1440,release:.34})]
    case 'hall': return [...hinge(.73),part('ore0',.18,2,.061,{attack:.012,release:.38})]
    case 'toggle': return [latch(rate*.93),latch(rate*1.69,.24,.042),glass(rate*.75,.18,.039)]
    case 'slider': {
      const amount=clamp((Number(action.slice(action.lastIndexOf('-')+1))||0)/100)
      const height=colour(value ?? '')*(.78+.68*amount)
      return [latch(height,.195),glass(height*.72,.096,.007)]
    }
    case 'language': return [latch(1.4),glass(.73,.26,0),glass(.97,.23,.068)]
    case 'mute': return [latch(.69),glass(.58,.23,.023)]
    case 'daily': return [latch(.72),coin(1.25,.016),glass(.93,.22,.072)]
    case 'wallet': return [...hinge(.85),coin(.57,.058,.34)]
    case 'radio': return [latch(1.03),part('static',.15,1.1,0,{lowpass:2880,release:.18}),glass(.69)]
    case 'hum': return [latch(.87),part('ore2',.19,1,.015,{attack:.021,release:.26})]
    case 'photo': return [latch(.93),part('hurt',.43,1.25,.01,{offset:.027}),latch(1.32,.28,.053)]
    case 'fire': case 'quick':
      return [latch(name==='quick'?1.36:.92),part('breath',.23,1.34,0,{offset:.51,lowpass:3580,release:.27})]
    case 'gift': return [coin(.77),glass(.72,.25,.039),glass(1.09,.18,.12)]
    case 'etch': return [latch(.69),part('anvil',.35,.82,.011,{hold:.061,release:.16})]
    case 'rename': return [latch(.91),part('crackle',.2,1.13,0,{lowpass:4200}),glass(.88,.24,.091)]
    case 'pick': return [latch(.83),part('hammer',.29,.96,.026,{lowpass:2770,release:.19})]
    case 'form': {
      const speed=[1.43,1.04,.62][index]??1
      const bite=part('hammer',.27,speed,0,{lowpass:3160,release:.16})
      return index===1 ? [bite,latch(1,.26,.038),latch(1.43,.17,.066)] : [bite,latch(speed,.31,.01)]
    }
    case 'add': case 'sub': {
      const inwards=name==='add'
      const grain=pitch(ORES[index]?.pitch ?? 0)
      return [latch(grain*(inwards?1.44:.84),.26),coin(inwards?1.26:.76,.018,.21,inwards?.19:-.19)]
    }
    case 'stones': return [latch(.62),part('rock',.29,.75,0,{offset:.082,lowpass:2090,release:.28})]
    case 'geoprev': case 'geonext':
      return [latch(rate*.8),part('rock',.21,rate,.006,{offset:.08,lowpass:2760},name==='geoprev'?-.34:.34)]
    case 'zone': return [latch(.81),glass([.68,.83,1.02][index]??1)]
    case 'archive': case 'picks': return [latch(rate*.69),glass(name==='archive'?.6:.81),latch(rate,.21,.078)]
    case 'refresh': return [latch(1.27),coin(1.33,.012,.41),glass(1.23,.18,.074)]
    case 'page': case 'prev': case 'next': {
      const direction=name==='prev'||value==='down'?-1:1
      const speed=name==='page'?rate*.74:rate
      return [latch(speed),part('static',.126,speed,.003,{lowpass:1440},direction*.27),latch(speed*(1+direction*.32),.22,.067)]
    }
    default: return [latch(rate,.25),glass(rate*.82,.15,.024)]
  }
}

/** Trigger only after a successful mutation. The sale, oxygen valve and
 * receiver have different attacks even when all three use the same coin. */
export function transaction(action:string,take:number):Note[] {
  if(action==='tank')return [
    latch(.65,.46),coin(.64,.008),
    part('brassBreak',.34,.76,.044,{offset:.046,lowpass:3180,hold:.084,release:.36}),
    part('ore0',.23,1,.188,{attack:.012,release:.34}),
  ]
  if(action==='helper')return [
    latch(1.21),part('static',.19,1.16,.009,{lowpass:2030}),glass(.64,.33,.04),
    part('ore1',.22,2,.072,{release:.29}),part('ore2',.21,2,.166,{release:.33}),
  ]
  const whole=action==='sell'||action==='strike'
  const i=whole ? 0 : Number(action.split('-')[1])||0
  const rate=pitch([0,3,-2,2][take%4])*(whole?.87:1.08)
  const result=[latch(.75,.34),coin(rate,.006,.73,-.16),coin(rate*1.25,.073,.49,.16)]
  if(whole)result.push(coin(rate*1.61,.135,.42),glass(.75,.22,.172))
  else if(ORES[i])result.push(part('ore'+i,.2,2,.061,{attack:.008,release:.206}))
  return result
}

/** Count controls the amount of metal in the tray. A loss leaves a single
 * falling latch. Keep the centre free for the report a half second later. */
export function deposit(result:Haul):Note[] {
  const notes:Note[]=[
    {...note('beat',.46,1.86,0,.012,'effects'),shape:{bend:216,slide:.033,release:.38}},
    latch(.68,.47,.017),
    part('hammer',.37,.72,.02,{lowpass:2060,release:.23}),
  ]
  if(result.lost) {
    notes.push(latch(.47,.33,.146),part('rock',.24,.61,.085,{offset:.084,lowpass:1510,release:.31}))
    return notes
  }
  if(result.count+result.bonus<=0)return notes
  const count=Math.min(5,1+Math.ceil(Math.sqrt(result.count+result.bonus)))
  for(let i=0;i<count;i++)notes.push(coin(.7+i*.18,.034+i*.056,.55-i*.047,i%2?.27:-.27))
  notes.push(part('ore0',.24,1,.079,{attack:.008,release:.41}),
    part('ore2',.21,1,.229,{attack:.012,release:.34}))
  if(result.bonus>0)notes.push(glass(.78,.2,.326))
  return notes
}
