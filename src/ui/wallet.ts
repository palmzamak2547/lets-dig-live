import { validDestination, type ChainClient } from '../chain/index.ts'
import { nameOf } from '../core/dna.ts'
import type { DigGame } from '../core/game.ts'
import { esc, icon } from './symbols.ts'
import type { Settings } from './settings.ts'
import { textFor } from './copy.ts'
import './wallet.css'

// A soft break keeps the two halves readable on a small display while
// preserving the exact 42 characters for selection and verification.
const address=(s:string)=>esc(s.slice(0,22))+'<wbr>'+esc(s.slice(22))

/** Native modal, outside the animated HUD. A background Hall refresh must
 * never replace a destination or turn a review click into a submission. */
export class WalletDialog {
  private modal=document.createElement('dialog')
  private token=0
  private recipient=''
  private owner=''
  private hall=''
  private reviewing=false

  constructor(private net:ChainClient,private current:()=>DigGame,private prefs:Settings,private wake:()=>void,private language:()=>void,private sound:(id:string)=>void){
    const d=this.modal
    d.id='wallet-dialog'
    d.setAttribute('aria-labelledby','wallet-title')
    document.body.append(d)
    d.addEventListener('close',()=>{
      d.replaceChildren()
      this.token=0
      this.hall=this.owner=this.recipient=''
      this.reviewing=false
      this.wake()
    })
    d.addEventListener('click',e=>{
      this.wake()
      const el=(e.target as HTMLElement).closest('button')
      if(!el||el.disabled)return
      if(el.dataset.wallet!=='language')this.sound('transfer-'+el.dataset.wallet)
      switch(el.dataset.wallet){
        case 'language':this.translate();break
        case 'cancel':d.close();break
        case 'edit':this.reviewing=false;this.render();break
        case 'review':{
          if(!this.valid())return
          const to=d.querySelector('input')!.value.trim()
          if(!this.accepts(to))return
          this.recipient=to
          this.reviewing=true
          this.render()
          break
        }
        case 'confirm':{
          if(!this.reviewing||!this.valid())return
          if(!d.querySelector('input')!.checked||!this.accepts(this.recipient))return
          el.disabled=true
          if(this.net.move(this.token,this.recipient))d.close()
          else d.querySelector<HTMLElement>('[role=alert]')!.hidden=false
          break
        }
      }
    })
    d.addEventListener('keydown',e=>{
      if(e.code==='KeyL'&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!(e.target instanceof HTMLInputElement&&e.target.type==='text')){
        e.preventDefault()
        this.translate()
      }
    })
    d.addEventListener('input',()=>{
      this.wake()
      this.refresh()
    })
  }
  get open(){return this.modal.open}
  close(){if(this.open)this.modal.close()}
  show(){
    const game=this.current(),state=this.net.state
    if(this.open||game.attract||game.phase!=='birth'||!game.pick||!state.contract||!state.address)return
    const token=this.net.getEtch(game.pick.dna)?.receipt?.tokenId
    if(!token)return
    this.token=token
    this.owner=state.address
    this.hall=state.contract
    if(!this.valid())return
    this.recipient=''
    this.reviewing=false
    this.render()
    this.modal.showModal()
    if(this.prefs.motion)this.modal.animate?.([{opacity:0,translate:'13vw 12vh',scale:.43},{opacity:1,translate:'-.4vw -.56vh',scale:1.024,offset:.52},{translate:'0 0',opacity:1,scale:1}],{duration:172})
    this.modal.querySelector<HTMLInputElement>('input')!.focus()
    this.refresh()
  }
  translate(){
    if(!this.open)return
    const old=this.modal.querySelector('input')!
    const confirmed=this.reviewing&&old.checked
    if(!this.reviewing)this.recipient=old.value
    this.language()
    this.render()
    if(confirmed)this.modal.querySelector('input')!.checked=true
    this.refresh()
  }
  private accepts(to:string){
    return validDestination(to,this.owner)&&to.toLowerCase()!==this.hall.toLowerCase()
  }
  private valid(){
    const game=this.current(),s=this.net.state
    const receipt=game.pick?this.net.getEtch(game.pick.dna)?.receipt:null
    const move=this.net.getMove(this.token)
    return game.phase==='birth'&&!game.attract&&s.status==='online'&&this.owner===s.address&&
      this.hall===s.contract&&receipt?.tokenId===this.token&&!receipt.cached&&(!move||move.status==='rejected')
  }
  refresh(){
    if(!this.open)return
    const d=this.modal
    const input=d.querySelector('input')!
    const valid=this.valid()
    const ok=this.reviewing?input.checked:this.accepts(input.value.trim())
    d.querySelector<HTMLButtonElement>('.proceed')!.disabled=!ok||!valid
    const error=d.querySelector<HTMLElement>('.bad-address')
    if(error){
      error.hidden=!input.value.trim()||ok
      input.setAttribute('aria-invalid',String(!error.hidden))
    }
    d.querySelector<HTMLElement>('[role=alert]')!.hidden=valid
  }
  private render(){
    const t=textFor(this.prefs.lang),r=this.reviewing,pick=this.current().pick
    const name=nameOf(pick.dna,pick.reroll)[this.prefs.lang]
    const title=r?t('ตรวจสอบก่อนโอน','Review transfer'):t('โอนอีเต้อเข้ากระเป๋าของฉัน','Move pick to my wallet')
    const destination=t('ที่อยู่กระเป๋าปลายทาง','Receiving wallet address')
    this.modal.innerHTML='<header><div><div class="eyebrow"><span class="readings"><span>KUB TESTNET</span> <span>'+t('เชน ','Chain ')+'25925</span></span></div><h2 id="wallet-title">'+title+'</h2></div>'+
      '<button class="btn" data-wallet="language" aria-label="'+t('เปลี่ยนเป็นภาษาอังกฤษ','Switch to Thai')+'">'+t('EN','ไทย')+'</button></header>'+
      '<div class="wallet-tool">'+icon('pick')+' <span>#'+this.token+'</span> <strong>'+esc(name)+'</strong>'+'<i></i>'+icon('wallet')+'</div>'+
      '<p>'+t('จากกระเป๋าในเกมบนเครื่องนี้','From your guest wallet on this device')+'</p><code>'+address(this.owner)+'</code>'+
      (r?'<p>'+destination+'</p><code class="wallet-to">'+address(this.recipient)+'</code>'+
        '<label class="consent"><input type="checkbox"><span>'+t('ฉันควบคุมกระเป๋าปลายทางและตรวจที่อยู่ครบแล้ว การโอนนี้ย้อนกลับไม่ได้',
        'I control the receiving wallet and checked the full address. This transfer cannot be undone.')+'</span></label>':
        '<label><span>'+destination+'</span><input type="text" inputmode="text" aria-label="'+destination+'" aria-describedby="address-safety" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="0x…" value="'+esc(this.recipient)+'"></label>'+
        '<p class="bad-address" hidden>'+t('ตรวจที่อยู่ให้ครบ 42 ตัว ใช้กระเป๋าของคุณที่ต่างจากกระเป๋าในเกม','Check all 42 characters. Use your own wallet, separate from your guest wallet.')+'</p>'+
        '<small id="address-safety">'+t('กรอกเฉพาะที่อยู่สาธารณะของคุณ ห้ามกรอกกุญแจส่วนตัวหรือวลีกู้คืน','Enter only your public wallet address. Never enter a private key or recovery phrase.')+'</small>')+
      '<p role="alert" hidden>'+t('ยืนยันเจ้าของอีเต้อไม่ได้ ปิดหน้าต่างนี้แล้วเชื่อมต่อใหม่','We couldn’t verify who owns this pick. Close this window and reconnect.')+'</p>'+
      '<div class="panel-foot"><button class="btn subtle" data-wallet="cancel">'+t('ยกเลิก','Cancel')+'</button>'+
      (r?'<button class="btn subtle" data-wallet="edit">'+t('แก้ไข','Edit')+'</button>':'')+
      '<button class="btn proceed '+(r?'gold':'cyan')+'" data-wallet="'+(r?'confirm':'review')+'" disabled>'+
      (r?t('ยืนยันการโอน','Confirm transfer'):t('ตรวจสอบ','Review'))+'</button></div>'
    if(this.open){
      this.modal.querySelector('input')!.focus()
      this.refresh()
    }
  }
}
