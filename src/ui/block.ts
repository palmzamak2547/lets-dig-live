import { keys, phrase, type BlockSong } from '../chain/song.ts'
import type { Sound } from '../audio/index.ts'
import { textFor } from './copy.ts'
import type { Lang } from '../core/lines.ts'

/** The audio transport owns the flash timing, even in silent mode. No timers
 * can fire after a pause or reach the next Hall visit. */
export class BlockRound {
  private state: 'idle'|'listen'|'answer'|'won'|'retry' = 'idle'
  private notes:number[]=[]
  private entered:number[]=[]
  private stamp=''
  private root?:HTMLElement
  get won(){return this.state==='won'}
  get idle(){return this.state==='idle'}

  reset(audio:Sound) {
    if(this.state!=='idle')audio.stopReplies()
    this.state='idle'
    this.root=undefined
    this.entered=[]
    this.stamp=''
  }

  start(song:BlockSong,audio:Sound) {
    this.notes=phrase(song)
    this.entered=[]
    this.state='listen'
    audio.playGems(this.notes)
  }

  tap(index:number,audio:Sound) {
    const ore=keys[index]
    if(ore===undefined||this.state==='listen')return
    audio.playGems([ore])
    if(this.state==='idle'||this.state==='won')return
    if(this.state==='retry'){this.entered=[];this.state='answer'}
    if(this.notes[this.entered.length]!==ore){this.entered=[];this.state='retry';return}
    this.entered.push(ore)
    if(this.entered.length===this.notes.length){
      this.state='won'
      return true
    }
  }

  draw(root:HTMLElement,lang:Lang,audio:Sound,bonus=0) {
    const step=audio.replyStep
    if(this.state==='listen'&&step===-2)this.state='answer'
    const stamp=this.state+this.entered.length+step+audio.reply+lang
    if(this.root===root&&this.stamp===stamp)return
    this.root=root
    this.stamp=stamp
    const t=textFor(lang)
    const listening=this.state==='listen'
    const win=this.state==='won'
    if(root.dataset.mode!==this.state)root.dataset.mode=this.state
    root.querySelector('[role=status]')!.textContent=
      listening?t('จำลำดับที่แร่สว่าง รอให้ครบ 4 เสียง','Watch the gems. Wait for all 4 notes.') :
      win&&bonus?t('ถูกครบ! กลับค่ายแล้วลงเหมือง สแกนครั้งแรกไกลขึ้น '+bonus+' ช่อง','Matched! Go back and dive. Your first Ping reaches '+bonus+(bonus===1?' tile':' tiles')+' farther.'):
      win?t('ถูกครบทั้ง 4 เสียง!','All 4 notes matched!') :
      this.state==='retry'?t('ลองใหม่ตั้งแต่เสียงแรก หรือกดฟังอีกครั้ง','Start at the first note or press Replay.') :
      this.state==='answer'?t('ตาคุณแล้ว แตะแร่ตามลำดับ','Your turn. Tap the gems in order.') :
      t('กดฟังทำนอง แล้วแตะแร่ตามลำดับที่สว่าง','Play the melody, then tap the gems in the same order.')
    root.querySelector('[data-do=melody] span')!.textContent=this.state==='idle'?
      t('ฟังทำนอง','Play melody'):t('ฟังอีกครั้ง','Replay')
    root.querySelectorAll<HTMLElement>('.block-keys button').forEach((key,i)=>{
      key.classList.toggle('ring',audio.reply===keys[i])
      key.setAttribute('aria-disabled',String(listening))
    })
    root.querySelectorAll<HTMLElement>('.block-slots i').forEach((slot,i)=>{
      const ore=listening&&step===i?this.notes[i]:this.entered[i]
      slot.textContent=ore===undefined?'':String(keys.indexOf(ore)+1)
      slot.classList.toggle('lit',ore!==undefined)
    })
  }
}
