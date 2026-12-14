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
      title:t('ทางกลับบ้านถูกปิด','The way home is sealed'),
      text:t('ฉันเป็นคนขุดแร่ บ้านฉันอยู่ในเมืองใต้เหมือง ทุกเย็นฉันเคาะท่อสามทีบอกแม่ว่าเลิกงานแล้ว แม่จะเคาะตอบสองที',
        'I work in the mine above my hometown. After each shift I tap the pipe three times. Mum always taps twice back.'),
      end:t('วันนี้ระฆังเหมืองร้าว ผนึกหินสามชั้นปิดทางลงเมือง ฉันเคาะท่อแล้วรอจนมืด แม่ก็ยังไม่ตอบ',
        'Today the mine bell cracked. Three stone seals closed the way down to town. I tapped and waited until dark. No answer.'),
      lead:t('ขุดตามจังหวะ เปิดผนึกทั้ง 3 เพื่อกลับบ้าน','Dig to the beat. Open 3 seals to get home.')}
    case 1: return {
      title:t('แร่ที่ร้องเพลงได้','Singing ore'),
      text:t('เอคโค เพื่อนหูโตของฉัน แนบหูกับหินแล้วเรียกให้ลองเคาะ แร่ในผนังดังเป็นเสียงระฆัง',
        'My friend Echo pressed one big ear to the rock and asked me to tap it. The ore inside rang like a bell.'),
      end:t('พอเคาะตรงจังหวะ หินก็ร้าว ถ้าเราตีอีเต้อจากแร่พวกนี้ เราน่าจะเปิดผนึกที่ขวางทางกลับบ้านได้',
        'When I tapped in time, the stone cracked. A pick made of this ore might break the seals blocking our way home.'),
      lead:t('นำแร่ 3 ชิ้นไปตีอีเต้อที่ค่าย','Forge a pick at camp with 3 pieces of ore.')}
    case 2: return {
      title:t('ประตูบานแรก','The first gate'),
      text:t('ฉันลองเคาะอีเต้อเล่มแรก “'+name+'” เสียงดังไปถึงชั้น 6 นกฮูกยักษ์ที่เฝ้าผนึกแรกกางปีกทันที',
        'I tapped my first pick, “'+name+'”. The sound reached floor 6. A giant owl spread its wings over the first seal.'),
      end:t('เอคโคจับจังหวะปีกของมันได้ “ตีตามผมนะ ถ้ามันจะโจมตี ให้หลบไปด้านข้าง”',
        'Echo picked out the beat of its wings. “Strike with me. Step aside when it attacks!”'),
      lead:t('ลงไปชั้น 6 ตีผนึกให้ตรงจังหวะ','Strike the seal on floor 6 to the beat.')}
    case 3: return {
      title:t('ไฟที่หน้าต่าง','A light in town'),
      text:t('ผนึกแรกแตกแล้ว มองลงไปเห็นหลังคาบ้านเรา ฉันเคาะท่อสามที ไฟที่หน้าต่างครัวกะพริบตอบสองที',
        'Through the broken seal I could see our roof. I tapped three times. The kitchen light blinked twice.'),
      end:t('แม่ยังอยู่ที่บ้าน! แต่ทางลงเมืองยังมีผนึกอีกสองชั้น เอคโคได้ยินเสียงผู้เฝ้าผนึกตัวถัดไปแล้ว',
        'Mum is home! Two seals still block the road. Echo can already hear the next guardian.'),
      lead:t('เริ่มที่ชั้น 7 แล้วไปเปิดผนึกชั้น 20','From floor 7, reach the seal on floor 20.')}
    case 4: return {
      title:t('แม่ได้ยินแล้ว','Mum heard me'),
      text:t('พอผนึกที่สองแตก เสียงระฆังก็เงียบลง ฉันเอามือแตะท่อแล้วเคาะสามที คราวนี้ท่อสั่นตอบสองทีใต้ฝ่ามือ',
        'The second seal broke and the bells went quiet. I tapped the pipe three times. Two taps came back against my palm.'),
      end:t('ฉันวิ่งตามท่อไปจนถึงผนึกสุดท้าย บ้านเราอยู่หลังประตูนี้เอง',
        'I followed the pipe to the last seal. Our front door is just on the other side.'),
      lead:t('เริ่มที่ชั้น 21 แล้วเปิดผนึกสุดท้ายที่ชั้น 36','From floor 21, open the last seal on floor 36.')}
    default: return {
      title:t('กลับถึงบ้าน','Home at last'),
      text:t('ผนึกสุดท้ายแตก ระฆังดังไปทั่วเมือง ฉันยืนหน้าบ้าน ยกมือเคาะประตูสามทีตามเคย',
        'The last seal broke. Bells rang through town. At our door I knocked three times, just like always.'),
      end:t('ก๊อก ก๊อก แม่เคาะตอบสองทีก่อนเปิดประตู “กลับมาแล้วเหรอลูก เอคโคด้วยนะ มากินข้าวกัน”',
        'Knock, knock. Mum tapped twice before she opened the door. “There you are! Come in for dinner. You too, Echo.”'),
      lead:t('เปิดครบทั้ง 3 ผนึกแล้ว กลับไปสำรวจต่อได้','All 3 seals are open. Explore at your own pace.')}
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
      this.dialog!.scrollTop=0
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
