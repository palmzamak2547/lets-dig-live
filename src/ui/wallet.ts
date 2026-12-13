import { validDestination, type ChainClient } from '../chain/index.ts'
import { nameOf } from '../core/dna.ts'
import type { DigGame } from '../core/game.ts'
import { esc, icon } from './symbols.ts'
import type { Settings } from './settings.ts'
import { textFor } from './copy.ts'
import './wallet.css'

/** Native modal, outside the animated HUD. A background Hall refresh must
 * never replace a destination or turn a review click into a submission. */
export class WalletDialog {
  private modal=document.createElement('dialog')
  private token=0
  private recipient=''
  private owner=''
  private hall=''
  private reviewing=false

  constructor(private net:ChainClient,private current:()=>DigGame,private prefs:Settings,private wake:()=>void){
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
      switch(el.dataset.wallet){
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
    this.modal.querySelector<HTMLInputElement>('input')!.focus()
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
    if(error)error.hidden=!input.value.trim()||ok
    d.querySelector<HTMLElement>('[role=alert]')!.hidden=valid
  }
  private render(){
    const t=textFor(this.prefs.lang),r=this.reviewing,pick=this.current().pick
    const name=nameOf(pick.dna,pick.reroll)[this.prefs.lang]
    const title=r?t('ตรวจสอบก่อนย้าย','Review transfer'):t('ย้ายไปกระเป๋าของฉัน','Move to my wallet')
    const destination=t('ที่อยู่กระเป๋าปลายทาง','Destination address')
    this.modal.innerHTML='<div class="eyebrow">KUB TESTNET · 25925</div><h2 id="wallet-title">'+title+'</h2>'+
      '<div class="wallet-tool">'+icon('pick')+' #'+this.token+' · '+esc(name)+'</div>'+
      '<p>'+t('จากบัญชีผู้เล่นในเครื่อง','From this device’s guest')+'</p><code>'+esc(this.owner)+'</code>'+
      (r?'<p>'+destination+'</p><code class="wallet-to">'+esc(this.recipient)+'</code>'+
        '<label class="consent"><input type="checkbox"><span>'+t('ฉันควบคุมกระเป๋านี้และตรวจที่อยู่ครบแล้ว การโอนเรียกคืนไม่ได้',
        'I control this wallet and checked the full address. This transfer cannot be undone.')+'</span></label>':
        '<label><span>'+destination+'</span><input type="text" aria-label="'+destination+'" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="0x…" value="'+esc(this.recipient)+'"></label>'+
        '<p class="bad-address" hidden>'+t('ตรวจที่อยู่และตัวพิมพ์ใหญ่เล็ก ต้องเป็นกระเป๋าอื่น','Check all 42 characters and the checksum. Use a different wallet.')+'</p>'+
        '<small>'+t('กรอกเฉพาะที่อยู่สาธารณะของคุณ ห้ามกรอกรหัสลับหรือคำกู้คืน','Enter your public address only. Never enter a key or recovery words.')+'</small>')+
      '<p role="alert" hidden>'+t('ตรวจสอบสิทธิ์อีกครั้ง ปิดหน้าต่างนี้แล้วเชื่อมต่อใหม่','Could not verify ownership or connection. Close this dialog and reconnect.')+'</p>'+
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
