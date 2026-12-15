import { clamp } from '../core/dna.ts'
import type { DigGame } from '../core/game.ts'
import type { ChainClient } from '../chain/index.ts'
import { textFor } from './copy.ts'
import type { Settings } from './settings.ts'
import { illustrations, imprint, letterpress, photoScene } from './postcard.ts'
import { icon } from './symbols.ts'
import './photo.css'

/** Read the game render within the same animation frame, before the WebGL
 * buffer is discarded. Overlays and account details are never screen-grabbed. */
export class Photo {
  private modal=document.createElement('dialog')
  private shot=document.createElement('canvas')
  private print=document.createElement('canvas')
  private serial=0
  private images?:Awaited<ReturnType<typeof illustrations>>
  private card=true
  private zoom=1
  private panX=0
  private panY=0
  private drag?:{id:number;x:number;y:number}
  pending=false
  constructor(private current:()=>DigGame,private net:ChainClient,private prefs:Settings,
    private wake:()=>void,private error:()=>void,private language:()=>void){
    const d=this.modal, pic=this.print
    const renderDrag=()=>{
      if(this.refresh)return
      this.refresh=requestAnimationFrame(()=>{this.refresh=0;this.paint()})
    }
    d.id='photo'
    d.setAttribute('aria-labelledby','photo-title')
    document.body.append(d)
    d.addEventListener('cancel',e=>{e.preventDefault();this.close()})
    d.addEventListener('click',e=>{
      const b=(e.target as Element).closest('button')?.dataset.photo
      if(b==='close')this.close()
      else if(b==='edit')this.editing()
      else if(b==='format'){this.card=!this.card;this.paint()}
      else if(b==='language')this.language()
      else if(b==='reset'){this.zoom=1;this.panX=this.panY=0;this.paint()}
      else if(b==='save')this.save()
    })
    d.addEventListener('input',e=>{
      if(e.target instanceof HTMLInputElement){
        this.zoom=e.target.valueAsNumber/100
        this.paint()
      }
    })
    pic.addEventListener('pointerdown',e=>{
      if(e.button!==0)return
      pic.setPointerCapture(e.pointerId)
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    })
    pic.addEventListener('lostpointercapture',()=>{this.drag=undefined})
    pic.addEventListener('pointermove',e=>{
      const r=this.drag
      if(!r||e.pointerId!==r.id)return
      const b=pic.getBoundingClientRect()
      this.panX+=(e.clientX-r.x)*pic.width/b.width
      this.panY+=(e.clientY-r.y)*pic.height/b.height
      r.x=e.clientX;r.y=e.clientY
      renderDrag()
    })
  }
  get open(){return this.modal.open}
  get busy(){return this.pending||this.open}

  request(){
    if(!this.busy&&photoScene(this.current()))this.pending=true
  }
  close(){
    if(!this.busy)return
    ++this.serial
    this.pending=false
    this.drag=undefined
    if(this.refresh)cancelAnimationFrame(this.refresh)
    this.refresh=0
    this.images=undefined
    this.fallback=false
    this.release()
    if(this.open)this.modal.close()
    this.modal.replaceChildren()
    this.shot.width=this.print.width=1
    this.shot.height=this.print.height=1
    this.wake()
  }
  expose(source:HTMLCanvasElement){
    if(!this.pending)return
    const game=this.current()
    if(!photoScene(game)){this.close();return}
    const id=++this.serial
    try{
      const raw=this.shot
      raw.width=source.width
      raw.height=source.height
      const horizontal=raw.width>=raw.height
      this.print.width=horizontal?1920:1080
      this.print.height=horizontal?1080:1920
      raw.getContext('2d',{alpha:false})!.drawImage(source,0,0)
      this.panX=this.panY=0
      this.card=true
      this.zoom=1
      this.modal.showModal()
      this.pending=false
      this.layout()
      let timeout=0
      void Promise.race([illustrations(game),new Promise<never>((_,fail)=>{timeout=window.setTimeout(fail,2300)})]).then(images=>{
        if(id!==this.serial)return
        this.images=images
        this.paint()
      }).catch(()=>{
        if(id!==this.serial)return
        this.fallback=true
        this.card=false
        this.paint()
      }).finally(()=>clearTimeout(timeout))
    }catch{this.close();this.error()}
  }

  layout(){
    if(!this.open)return
    if(this.preview){this.showPrint();return}
    const t=textFor(this.prefs.lang)
    const d=this.modal
    d.innerHTML='<header><h1 id="photo-title">'+t('ถ่ายรูป','Photo mode')+'</h1>'+
      '<div class="photo-tools"><button class="btn" data-photo="language">'+t('EN','ไทย')+'</button>'+
      '<button class="btn icon-btn" data-photo="close" aria-label="'+t('กลับไปเล่น','Back to game')+'">'+icon('back')+'</button></div></header>'+
      '<div class="print"></div><footer><div class="photo-tools">'+
      '<label for="zoom">'+t('ซูม','Zoom')+'</label><input id="zoom" type="range" min="100" max="200" step="5">'+
      '<button class="btn icon-btn" data-photo="reset" aria-label="'+t('จัดกึ่งกลาง','Recenter')+'">'+icon('reroll')+'</button>'+
      '<small>'+t('ซูมแล้วลากเพื่อจัดภาพ','Zoom in, then drag to reposition')+'</small></div><div class="photo-tools">'+
      '<a rel="noreferrer" hidden>KUBScan '+icon('link')+'</a>'+
      '<button class="btn" data-photo="format"></button><button class="btn gold" data-photo="save">'+
      icon('camera')+'<span></span></button></div></footer>'
    this.print.setAttribute('aria-label',t('ภาพจากเหมือง','Photo from the mine'))
    d.querySelector('.print')!.append(this.print)
    this.paint()
    d.querySelector<HTMLButtonElement>('[data-photo=close]')!.focus({preventScroll:true})
  }
  paint(){
    if(!this.open||this.preview)return
    const t=textFor(this.prefs.lang),g=this.current(),d=this.modal
    const receipt=imprint(g,this.net)
    const link=d.querySelector('a')!
    link.hidden=!this.card||!receipt
    if(receipt)link.href=receipt.url
    else link.removeAttribute('href')
    const mode=d.querySelector<HTMLButtonElement>('[data-photo=format]')!
    const label=this.fallback?t('โหลดกรอบไม่ได้','Frame unavailable'):this.card?t('เอากรอบออก','Remove frame'):t('ใส่กรอบ','Add frame')
    if(mode.textContent!==label)mode.textContent=label
    mode.disabled=this.fallback
    d.querySelector('input')!.value=String(this.zoom*100)
    const button=d.querySelector<HTMLButtonElement>('[data-photo=save]')!
    button.disabled=this.card&&!this.images||!!this.preparing
    const caption=button.querySelector('span')!
    const value=this.preparing?t('กำลังเตรียมภาพ…','Preparing…'):
      this.card&&!this.images?t('กำลังใส่กรอบ…','Adding frame…'):this.handheld?t('เปิดภาพ','View photo'):t('บันทึก PNG','Save PNG')
    if(caption.textContent!==value)caption.textContent=value
    const dest=this.print, src=this.shot
    const w=dest.width,h=dest.height
    const k=Math.max(w/src.width,h/src.height)*this.zoom
    const a=Math.max(0,(k*src.width-w)/2),b=Math.max(0,(k*src.height-h)/2)
    this.panX=clamp(this.panX,-a,a)
    this.panY=clamp(this.panY,-b,b)
    const c=dest.getContext('2d',{alpha:false})!
    c.drawImage(src,this.panX-a,this.panY-b,src.width*k,src.height*k)
    if(this.card&&this.images)letterpress(c,g,this.prefs.lang,this.images,receipt,this.prefs.day)
  }
  private refresh=0
  private preparing=0
  private preview=''
  private fallback=false
  private get handheld(){
    return navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches||
      window.self!==window.top||!('download'in HTMLAnchorElement.prototype)
  }
  private release(){
    window.clearTimeout(this.preparing)
    this.preparing=0
    if(this.preview)URL.revokeObjectURL(this.preview)
    this.preview=''
  }
  private editing(){
    if(!this.open)return
    this.release()
    this.layout()
  }
  private showPrint(){
    const d=this.modal,t=textFor(this.prefs.lang)
    const img=new Image()
    img.alt=t('โปสการ์ดจากเหมือง','Postcard from the mine')
    img.src=this.preview
    d.innerHTML='<header><h1 id="photo-title">'+t('ภาพของคุณ','Your photo')+'</h1><div class="photo-tools">'+
      '<button class="btn" data-photo="language">'+t('EN','ไทย')+'</button>'+
      '<button class="btn icon-btn" data-photo="close" aria-label="'+t('กลับไปเล่น','Back to game')+'">'+icon('back')+'</button></div></header>'+
      '<div class="print proof"></div><footer><p class="keep-print">'+t('แตะภาพค้างไว้แล้วเลือกบันทึก ถ้าไม่มีเมนู ให้จับภาพหน้าจอ','Press and hold the photo to save it. If no menu opens, take a screenshot.')+'</p>'+
      '<button class="btn gold" data-photo="edit">'+icon('camera')+t('แก้ไขภาพ','Edit photo')+'</button></footer>'
    d.querySelector('.proof')!.append(img)
    d.querySelector<HTMLButtonElement>('[data-photo=edit]')!.focus({preventScroll:true})
  }
  save(){
    if(!this.open||this.card&&!this.images||this.preparing||this.preview)return
    if(this.refresh){cancelAnimationFrame(this.refresh);this.refresh=0;this.paint()}
    const id=this.serial
    const name='Lets-Dig-'+(this.card?'Card':'Photo')+'-'+this.prefs.lang+'-'+Date.now()+'.png'
    const button=this.modal.querySelector<HTMLButtonElement>('[data-photo=save]')!
    button.disabled=true
    button.querySelector('span')!.textContent=textFor(this.prefs.lang)('กำลังเตรียมภาพ…','Preparing…')
    const fail=()=>{
      if(id!==this.serial||!this.preparing)return
      this.close()
      this.error()
    }
    this.preparing=window.setTimeout(fail,5200)
    try{
      this.print.toBlob(file=>{
        if(id!==this.serial||!this.preparing)return
        if(!file){fail();return}
        try{
          if(this.handheld){
            this.preview=URL.createObjectURL(file)
            this.showPrint()
          }else{
            const a=document.createElement('a')
            a.download=name
            a.href=URL.createObjectURL(file)
            a.click()
            setTimeout(()=>URL.revokeObjectURL(a.href),12_000)
          }
          window.clearTimeout(this.preparing)
          this.preparing=0
          if(!this.preview)this.paint()
        }catch{fail()}
      },'image/png')
    }catch{fail()}
  }
}
