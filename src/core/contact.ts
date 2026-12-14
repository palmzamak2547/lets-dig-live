import type { GameEvent } from './game.ts'

// Short powered downswing. The servo can interrupt at any time during its
// longer recoil. Air, collision, beat and yield still use the input clock.
export const DRIVE=.024
export class Contact {
  private at=Infinity
  private queue:GameEvent[]=[]
  capture(e:GameEvent,when:number){
    if(e.type!=='impact' && !(e.type==='fx'&&(
      e.id==='hit'||e.id==='rock'||e.id==='resonant'||e.id==='flawless'||e.id==='kill'||e.id==='break'
    )))return false
    if(!this.queue.length)this.at=when+DRIVE
    this.queue.push(e)
    return true
  }
  land(time:number,send:(e:GameEvent)=>void){
    if(time<this.at)return
    for(const e of this.queue)send(e)
    this.clear()
  }
  clear(){this.queue.length=0;this.at=Infinity}
}
