import { BEAT, beatError, onBeat } from '../core/beat.ts'
import type { Lang } from '../core/lines.ts'
import { textFor } from './copy.ts'
import { icon, key } from './symbols.ts'

// The practice instrument starts halfway between beats. Its clock is local,
// so staying here, even during a dive, cannot advance play or a pending score.
export function practiceHit(time:number,window:number,previous:number){
  const beat=Math.round(time/BEAT)
  if(!onBeat(time,window))return beatError(time)<0?'early':'late'
  return beat===previous?'again':'hit'
}

export class BeatCoach {
  private dialog?:HTMLDialogElement
  private start=0
  private hits=0
  private previous=-1
  private window=0
  private lang:Lang='th'
  private resume?:()=>void
  get open(){return !!this.dialog?.open}
  show(lang:Lang,window:number,strike:string,resume:()=>void){
    if(this.open)return
    const t=textFor(lang)
    this.lang=lang
    this.window=window
    this.resume=resume
    const el=this.dialog=document.createElement('dialog')
    el.id='beat-coach'
    el.setAttribute('aria-labelledby','practice-title')
    el.setAttribute('aria-describedby','practice-tip')
    el.innerHTML='<article><header>'+icon('echo')+t('ฝึกกับเอคโค','Practice with Echo')+
      '<span>'+icon('tank')+t('ไม่เสียอากาศ','No air used')+'</span></header>'+
      '<h2 id="practice-title">'+t('จับจังหวะขุด','Find the beat')+'</h2>'+
      '<p id="practice-tip">'+t('ดูขีดสีฟ้าสองข้าง กดขุดตอนขีดมาชนเพชร ลองให้ได้ 2 ครั้ง','Watch the two bars. Press Dig as they meet the diamond. Try for two hits.')+'</p>'+
      '<div class="practice-dial" aria-hidden="true"><div class="rhythm-track"><i></i><i></i><span></span></div></div>'+
      '<div class="practice-score"><div aria-hidden="true"><i></i><i></i></div><strong role="status"></strong></div>'+
      '<nav><button class="btn" data-practice="exit">'+t('ข้าม','Skip')+'</button>'+
      '<button class="btn gold" data-practice="dig" autofocus>'+icon('pick')+t('ขุด','Dig')+key('Space')+'</button></nav></article>'
    const dig=el.querySelector<HTMLButtonElement>('[data-practice=dig]')!
    // Touch-down and key-down judge the tap, never the end of a long press.
    let leaving=false
    dig.addEventListener('pointerdown',e=>{
      leaving=this.hits===2
      if(e.button===0&&!leaving){e.preventDefault();this.tap()}
    })
    dig.addEventListener('click',e=>{if(leaving||!e.detail)this.tap()})
    const tip=el.querySelector('#practice-tip')!,exit=el.querySelector<HTMLButtonElement>('[data-practice=exit]')!
    const original={tip:tip.textContent,dig:dig.innerHTML,exit:exit.textContent}
    exit.addEventListener('click',()=>{
      if(this.hits!==2){this.close();return}
      tip.textContent=original.tip
      dig.innerHTML=original.dig
      exit.textContent=original.exit
      dig.focus({preventScroll:true})
      this.restart()
    })
    el.addEventListener('keydown',e=>{
      if(e.code==='Escape'||e.target===dig&&['Space','Enter'].includes(e.code)||e.code===strike&&e.code!=='Space'){
        e.preventDefault()
        e.stopPropagation()
        if(e.repeat)return
        if(e.code==='Escape')this.close()
        else this.tap()
      }
    })
    el.addEventListener('cancel',e=>{e.preventDefault();this.close()})
    document.body.append(el)
    el.showModal()
    this.restart()
  }
  close(){
    if(!this.open)return
    this.dialog!.close()
    this.dialog!.remove()
    this.dialog=undefined
    this.resume?.()
    this.resume=undefined
  }
  control(id:string){
    if(id==='confirm'||id==='strike')this.tap()
    else if(id==='back'||id==='pause')this.close()
  }
  private restart(){
    this.hits=0
    this.previous=-1
    const el=this.dialog!
    this.start=performance.now()-BEAT*500
    el.removeAttribute('data-result')
    el.querySelectorAll('.practice-score i').forEach(i=>i.classList.remove('lit'))
    el.querySelector('strong')!.textContent=textFor(this.lang)('รอให้เพชรสว่าง','Wait for the gold light')
    this.paint(performance.now())
  }
  private tap(){
    const el=this.dialog!,t=textFor(this.lang)
    if(this.hits===2){this.close();return}
    const time=(performance.now()-this.start)/1000
    const result=practiceHit(time,this.window,this.previous)
    const message=el.querySelector('strong')!
    el.dataset.result=result
    if(result!=='hit'){
      message.textContent=result==='again'?t('หนึ่งครั้งต่อจังหวะ','Once per beat'):
        result==='early'?t('เร็วไป รออีกนิด','Early. Wait a little.'):t('ช้าไป กดเร็วขึ้นนิด','Late. Tap a little sooner.')
      return
    }
    this.previous=Math.round(time/BEAT)
    el.querySelectorAll('.practice-score i')[this.hits++].classList.add('lit')
    message.textContent=this.hits===1?t('ตรงจังหวะ อีกครั้งนะ','On beat! One more.'):t('ตรงทั้งสองครั้ง!','Two hits! Ready to dig.')
    if(this.hits===2){
      el.querySelector('#practice-tip')!.textContent=t('ขุดแร่ให้ครบ 3 ชิ้น กดกลับค่ายก่อนอากาศหมด แล้วตีอีเต้อเล่มแรก','Dig up 3 ore. Ascend before your air runs out, then forge your first pick.')
      el.querySelector('[data-practice=exit]')!.textContent=t('ฝึกอีกครั้ง','Practice again')
      el.querySelector('[data-practice=dig]')!.innerHTML=icon('check')+t('กลับ','Return')
      el.dataset.result='done'
      el.style.setProperty('--travel','0')
      el.classList.add('pulse')
    }
  }
  paint(now:number){
    const el=this.dialog!
    if(this.hits===2)return
    const time=(now-this.start)/1000
    el.style.setProperty('--travel',(Math.abs(beatError(time))*2/BEAT).toFixed(3))
    el.classList.toggle('pulse',onBeat(time,this.window))
  }
}
