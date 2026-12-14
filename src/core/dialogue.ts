import type { DigGame, GameEvent } from './game.ts'
import type { LineId } from './lines.ts'

type Remark = Extract<GameEvent,{type:'remark'}>
type Request = {line:LineId; facts?:Remark; due:number; until:number; priority:number}
const priority:Partial<Record<LineId,number>>={
  low:10, boss:8, answer:7, monster:6, hurt:6, hard:6, lost:6, fire:5, etched:5,
  forgeReady:4, who:4, meet:4, shop:4, rich:4, poor:4, tank:3, helper:3, ping:3, strike:2, perfect:2,
}
const lifetime:Partial<Record<LineId,number>>={
  who:2.7, meet:3.4, monster:2.15, hurt:1.45, strike:1.3, perfect:1.6, fire:1.14,
  answer:.38, ping:1.56, rich:5, poor:5, shop:4, again:2, bank:2.4, lost:4,
}
// Greetings and routine recaps can sit out a quick return visit.
const repeatDelay:Partial<Record<LineId,number>>={again:60,bank:30,shop:30}

/** Wait for a speaker to finish and discard cues whose subject has passed.
 * The air alarm can interrupt. A queued tip can never delay a game action.
 */
export class Dialogue {
  private queue:Request[]=[]
  private rest=0
  private readUntil=0
  private session?:DigGame
  private repeatAt:Partial<Record<LineId,number>>={}
  clear(){this.queue.length=0;this.rest=this.readUntil=0}
  captionTime(time:number,spoken:number,characters:number){
    const duration=Math.max(2.7,spoken+.6,characters/14)
    this.readUntil=time+duration
    return duration
  }
  ping(){
    this.queue=this.queue.filter(q=>!['meet','who','again'].includes(q.line))
  }
  line(time:number,line:LineId,delay=0,facts?:Remark){
    const due=time+delay
    if(line==='low')this.clear()
    // A collapse already had its own summary. Give the restart to the player.
    if(facts?.kind==='memory'&&facts.collapsed)return
    if(facts?.kind==='haul') {
      // A sale answers the pending welcome. Let any active voice finish.
      this.queue=this.queue.filter(q=>q.line!=='shop')
      const pending=this.queue.find(q=>q.facts?.kind==='haul')
      if(pending?.facts) {
        pending.facts.coins+=facts.coins
        pending.line=pending.facts.coins>=20?'rich':'poor'
        return
      }
    }
    this.queue=this.queue.filter(q=>q.line!==line)
    this.queue.push({line,facts,due,until:due+(lifetime[line]??3.2),priority:priority[line]??1})
  }
  next(g:DigGame,remaining:number) {
    if(!this.queue.length||g.paused||g.air<=0)return
    if(this.session!==g){this.session=g;this.repeatAt={}}
    this.queue=this.queue.filter(q=>q.until>=g.time && (q.line!=='monster'||!!g.mob&&g.pingsLeft>0) && (q.line!=='meet'||g.pingsLeft>0) &&
      g.time>=(this.repeatAt[q.line]??0) &&
      (q.line!=='again'||g.lastStrike<g.entered) &&
      (g.phase==='mine'||!['low','hurt','hard','boss','monster','forgeReady'].includes(q.line)) &&
      (q.line!=='ping'||g.lastStrike<g.lastPing) &&
      (q.line!=='forgeReady'||!g.hard) && (!g.low||g.phase!=='mine'||q.line==='low'||q.line==='boss'))
    let best:Request|undefined
    for(const q of this.queue)if(q.due<=g.time && (!best||q.priority>best.priority))best=q
    if(!best || (g.listening && best.priority<6))return
    if(remaining>.01)this.rest=g.time+Math.min(remaining,.22)+.145
    if(best.line!=='low' && (remaining>.01||g.time<this.rest))return
    // Leave the caption visible even when the player is muted. Hazard
    // warnings and the timed teaching calls at the forge still take priority.
    if(best.priority<6 && best.line!=='fire' && best.facts?.kind!=='haul' && g.time<this.readUntil)return
    this.queue.splice(this.queue.indexOf(best),1)
    const delay=repeatDelay[best.line]
    if(delay)this.repeatAt[best.line]=g.time+delay
    this.rest=g.time+.12
    return best
  }
}
