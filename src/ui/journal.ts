import type { Profile } from '../core/profile.ts'
import { nameOf } from '../core/dna.ts'
import { esc, icon } from './symbols.ts'
import { textFor } from './copy.ts'
import type { Lang } from '../core/lines.ts'

// Read the existing milestones so old saves and separate daily mines do not
// need a new flag. A lost first dive cannot erase an already found chapter.
export function lastPage(p:Profile){
  if(p.seals)return Math.min(5,p.seals+2)
  if(p.picks.length)return 2
  return p.dives?1:0
}

export function entry(p:Profile,l:Lang,i=lastPage(p)){
  const t=textFor(l)
  const pick=p.picks[0]
  const name=pick?nameOf(pick.dna,pick.reroll):''
  switch(i){
    case 0: return {
      title:t('สามเคาะก่อนกลับบ้าน','Three knocks for home'),
      text:t('พ่อสอนให้ฉันเคาะท่อส่งลมสามครั้งตอนเลิกกะ แม่จะเคาะกลับจากครัว แล้วจุดโคมรอที่หน้าต่าง',
        'Dad taught me to tap the air pipe three times at the end of a shift. Mum would tap back from the kitchen and light the window lamp.'),
      end:t('คืนที่ระฆังหยุดดัง ฉันเคาะจนมือชา มีแค่เอคโคที่ยังแนบหูฟังอยู่',
        'The night the bells fell silent, I knocked until my hands went numb. Echo still has one ear pressed to the pipe.'),
      lead:t('ขุดตามจังหวะ ฟังว่าใครจะตอบ','Dig to the beat. Who will answer?')}
    case 1: return {
      title:t('เสียงจากผนัง','Inside the wall'),
      text:t('ฉันนึกว่าเสียงที่ได้ยินข้างล่างเป็นเสียงสะท้อนของตัวเอง จนกระทั่งวางอีเต้อลงแล้วได้ยินเสียงเคาะครั้งที่สี่',
        'I thought I was hearing my own echo. Then I put down my pick and heard a fourth knock.'),
      end:t('เอคโคชี้ไปที่ผนังข้างปล่อง แร่แต่ละก้อนร้องคนละเสียง ถ้าหลอมมันเข้าด้วยกัน เราคงส่งเสียงไปได้ไกลกว่านี้',
        'Echo pointed at the shaft wall. Each vein sings a different note. Perhaps the forge can give them a voice loud enough to reach home.'),
      lead:t('ลองเจาะผนังข้างปล่อง','Try the veins beside the shaft')}
    case 2: return {
      title:t('ชื่อที่ทั่งจำได้','The anvil remembers'),
      text:t('พอชุบคมเสร็จ ฉันได้ยินชื่อ “'+name+'” จากในไอน้ำ เอคโคขีดชื่อนั้นลงข้างชื่อพ่อบนขอบทั่ง',
        'A name rose from the steam as the metal cooled. “'+name+'.” Echo scratched it into the anvil beside Dad’s.'),
      end:t('ฉันลองเคาะสามครั้ง รอบนี้มีเสียงระฆังลอดขึ้นมาจากใต้ผนึกแรก',
        'I tapped three times. A bell answered from just beneath the first seal.'),
      lead:t('ตามเสียงระฆังไป','Follow the bell')}
    case 3: return {
      title:t('โคมดวงเดียว','One light in the city'),
      text:t('ใต้ระฆังทองเหลืองมีบ้านเรียงอยู่เป็นร้อยหลัง ฉันจำหลังคาครัวของแม่ได้จากรอยปะรูปดาวที่เราเคยปีนขึ้นไปซ่อมกัน',
        'Hundreds of roofs lie beneath the brass bells. I know that kitchen roof. Mum and I patched the leak with a scrap of tin shaped like a star.'),
      end:t('ตรงหน้าต่างมีแสงวาบสามครั้ง เอคโคเห็นเหมือนกัน',
        'A light blinked three times in the window. Echo saw it too.'),
      lead:t('มีคนรออยู่ที่หน้าต่าง','Someone is waiting')}
    case 4: return {
      title:t('จังหวะที่หายไป','The missing beat'),
      text:t('ลึกลงมาถึงตรงนี้ ระฆังทุกใบเงียบสนิท ฉันถอดถุงมือแล้วทาบฝ่ามือกับผนัง',
        'This deep, every bell is silent. I took off a glove and pressed my palm against the wall.'),
      end:t('สองครั้ง แล้วเว้นที่ว่างไว้หนึ่งจังหวะ ฉันจำได้แล้ว แม่เว้นจังหวะสุดท้ายไว้ให้ฉันเคาะเสมอ',
        'Two taps, then a space. I remember this game. Mum always left the last knock for me.'),
      lead:t('คราวนี้เป็นตาเราเคาะตอบ','Our turn to answer')}
    default: return {
      title:t('กลับบ้านกันเถอะ','Leave the lamp on'),
      text:t('ฉันเคาะครั้งสุดท้ายที่ผนึก พื้นสั่นเบา ๆ แล้วเสียงระฆังไล่ขึ้นไปทีละชั้น โคมในเมืองติดขึ้นทีละดวง',
        'I struck the last note. The floor trembled. Bells rang up the shaft, one floor at a time. Windows lit up all across the city.'),
      end:t('เอคโคยื่นท่อส่งลมมาให้ เสียงแม่ดังแทรกเสียงหัวเราะของพ่อ “จะยืนฟังอีกนานไหม ข้าวเย็นหมดแล้วลูก”',
        'Echo held out the air pipe. I heard Dad laughing. Then Mum, clear as day. “Are you going to stand there listening all night? Your dinner’s getting cold.”'),
      lead:t('คืนนี้ทุกบ้านเปิดไฟ','Every window is bright tonight')}
  }
}

export function journalKey(p:Profile,l:Lang,first:boolean){
  const t=textFor(l),e=entry(p,l)
  return '<button type="button" data-do="journal" class="journal-key '+(first?'tagline':'chapter-key')+'" aria-label="'+t('อ่านบันทึก','Read journal')+' '+e.title+'">'+
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 6Q8 3 2 4V19Q8 18 12 21Q16 18 22 19V4Q16 3 12 6V21M5 9l4 1m6 0 4-1"/></svg>'+
    '<span>'+e.title+(first?'<small>'+e.lead+'</small>':'')+'</span>'+icon('right')+'</button>'
}

function scene(i:number){
  const windows=Array.from({length:11},(_,j)=>{
    const y=53-(j*11%19)
    return '<g transform="translate('+j*31+' '+y+')"><path fill="#13181c" d="M0 3L14 -7L30 3V37H0Z"/><path stroke="#b37943" d="M0 3L14 -7L30 3"/><path fill="'+(i===5||j===5?'#ffde88':'#34363a')+'" d="M9 7H13V15H9ZM16 7H20V15H16Z"/></g>'
  }).join('')
  return '<svg aria-hidden="true" class="seam-art" viewBox="0 0 340 72" preserveAspectRatio="xMidYMid slice"><path fill="#1b2b31" d="M0 9L55 38L91 17L153 55L212 13L258 38L309 21L340 41V72H0Z"/>'+
    (i>=3?windows:'<path fill="#13181c" d="M0 28L67 56L118 47L158 63L201 37L218 47L238 20L295 44L340 11V72H0Z"/><path stroke="#c88a41" stroke-width="3" d="M0 59H91L113 46H132L148 56H340"/><path stroke="#f7be58" d="M58 55V63M63 55V63M68 55V63"/>')+
    '<path fill="#0c1117" d="M0 0H340V6L308 15L294 9L275 17L270 10L235 6L223 11L168 6L91 12L76 25L54 13L43 30L31 15L0 9Z"/><path stroke="#e1ae62" d="M168 0V12"/><path fill="#f1bb6b" d="M164 12H172L175 17V23L178 26H158L161 23V17ZM166 28H170V30H166Z"/></svg>'
}

export class Journal {
  private dialog?:HTMLDialogElement
  private index=0
  private last=0
  private backTo?:HTMLElement
  private profile?:Profile
  private lang:Lang='th'
  get open(){return !!this.dialog?.open}
  show(p:Profile,l:Lang){
    if(this.open)return
    this.profile=p
    this.lang=l
    this.index=this.last=lastPage(p)
    this.backTo=document.querySelector<HTMLElement>('[data-do=journal]')??undefined
    const el=this.dialog=document.createElement('dialog')
    el.id='logbook'
    el.setAttribute('aria-labelledby','log-title')
    el.addEventListener('click',e=>{
      const b=(e.target as Element).closest<HTMLElement>('[data-book]')
      if(b)this.control(b.dataset.book!)
      else if(e.target===el)this.control('close')
    })
    el.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault()
        this.control(e.key==='ArrowLeft'?'prev':'next')
      }
    })
    el.addEventListener('close',()=>{el.remove();this.backTo?.focus({preventScroll:true})},{once:true})
    document.body.append(el)
    this.paint()
    el.showModal()
  }
  control(id:string){
    if(!this.open)return
    if(['close','back','confirm','pause'].includes(id)){this.dialog?.close();return}
    if(['prev','left','next','right'].includes(id)){
      const step=id==='prev'||id==='left'?-1:1
      if(this.index+step<0||this.index+step>this.last)return
      this.index+=step
      this.paint()
      const next=this.dialog?.querySelector<HTMLElement>('[data-book="'+(step<0?'prev':'next')+'"]:enabled')
      ;(next??this.dialog?.querySelector<HTMLElement>('[data-book=close]'))?.focus({preventScroll:true})
    }
  }
  private paint(){
    const t=textFor(this.lang),i=this.index,e=entry(this.profile!,this.lang,i)
    const move=(back:boolean,disabled:boolean)=>'<button class="btn" data-book="'+(back?'prev':'next')+'" aria-label="'+
      (back?t('หน้าก่อน','Previous'):t('หน้าถัดไป','Next'))+'"'+(disabled?' disabled':'')+'>'+icon(back?'back':'right')+'</button>'
    this.dialog!.innerHTML='<article>'+scene(i)+'<section aria-live="polite"><header>'+t('บันทึกคนเหมือง','Miner’s journal')+
      '<span>'+t('ตอนที่ ','Chapter ')+(i+1)+t(' จาก 6',' of 6')+'</span></header><h2 id="log-title">'+e.title+'</h2><p>'+esc(e.text)+'</p><p>'+esc(e.end)+'</p>'+
      '<div class="echo-line">'+icon('echo')+e.lead+'</div></section><nav>'+move(true,i===0)+'<button class="btn gold" autofocus data-book="close">'+t('กลับค่าย','Back to camp')+'</button>'+move(false,i===this.last)+'</nav></article>'
  }
}
