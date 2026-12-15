import {mainKey,type MainSong} from '../chain/main-song.ts'
import type {DuetWallet} from '../chain/duet-wallet.ts'
import type {DuetProof,DuetQuote} from '../chain/duet.ts'
import type {Lang} from '../core/lines.ts'
import type {Hex} from 'viem'
import {textFor} from './copy.ts'
import {esc} from './symbols.ts'
import {cardURL,songCard} from './song-card.ts'

const hash=(x:string|null):x is Hex=>!!x&&/^0x[0-9a-f]{64}$/i.test(x)
const localKey=(song:MainSong)=>'dig.duet.96.'+song.digest
const short=(x:string)=>x.slice(0,6)+'…'+x.slice(-4)
const txLink=(tx:Hex,title:string)=>'<a href="https://kubscan.com/tx/'+tx+'" target="_blank" rel="noreferrer">'+title+'</a>'
const wait=(time:number)=>new Promise(resolve=>setTimeout(resolve,time))
const chain=()=>import('../chain/duet.ts')
const connector=()=>import('../chain/duet-wallet.ts')
const option=(id:string,label:string)=>'<button '+(id==='save'?'hidden ':'')+'type="button" class="btn '+(id==='connect'?'cyan':'gold')+'" data-duet="'+id+'"><span>'+label+'</span></button>'

// The Hall can redraw during a wallet hand-off. Keep the review outside the HUD.
// Never persist a provider, account key, authorisation or unsigned transaction.
export class Duet {
  private modal=document.createElement('dialog')
  private current?:MainSong
  private pending?:Hex
  private lock=false
  private mine=false
  private review?:{wallet:DuetWallet;quote:DuetQuote;song:MainSong;expires:number}
  private checking=false
  private verification=''
  private notice=''
  proof?:DuetProof
  get open(){return this.modal.open}
  close(){this.modal.close()}

  constructor(private language:()=>Lang, private changed:()=>void, private resume:()=>void){
    this.modal.id='duet'
    this.modal.setAttribute('aria-labelledby','duet-title')
    document.body.append(this.modal)
    this.modal.addEventListener('close',()=>{this.review=undefined;this.resume()})
    this.modal.addEventListener('click',e=>{
      const target=(e.target as Element).closest<HTMLButtonElement>('button[data-duet]')
      if(!target)return
      const action=target.dataset.duet
      if(action==='close')this.close()
      else if(action==='copy')this.copy()
      else if(action==='save')this.save()
      else if(action&&!this.lock)void this.run(action)
    })
  }

  sync(song?:MainSong){
    if(song===this.current)return
    this.current=song
    this.mine=false
    this.proof=this.pending=this.review=undefined
    this.verification=''
    this.checking=false
    if(!song)return
    const params=new URLSearchParams(location.search)
    const tx=params.get('song')===mainKey(song)?params.get('duet'):null
    let mine:string|null=null
    try{mine=localStorage.getItem(localKey(song))}catch{}
    if(hash(mine))this.pending=mine
    const claim=this.pending??tx
    if(hash(claim))void this.verify(song,claim)
    else if(claim!==null)this.verification='bad-proof'
  }
  private async verify(song:MainSong,tx:Hex,miner?:Hex){
    const proof=this.proof
    this.checking=true
    this.changed()
    try{
      const {duetProof,duetAddress}=await chain()
      const result=await duetProof(tx,song,{to:duetAddress,miner})
      if(this.current!==song)return
      this.proof=result
      this.verification=''
      if(this.pending===tx){this.pending=undefined;this.mine=true}
    }catch(err){
      if(this.current!==song)return
      this.verification=err instanceof Error?err.message:'rpc'
      if(this.pending===tx&&this.verification==='reverted'){
        this.pending=undefined
        try{localStorage.removeItem(localKey(song))}catch{}
      }
    }finally{
      if(this.current===song){
        this.checking=false
        this.changed()
        if(this.open&&!this.lock&&proof!==this.proof)this.paint()
      }
    }
  }
  label(lang:Lang){
    const t=textFor(lang)
    if(this.checking)return t('กำลังตรวจคำท้าบน KUB','Checking challenge on KUB')
    if(this.proof)return t('ทำนองของ ','Song by ')+short(this.proof.miner)
    if(this.pending)return t('รอยืนยันบน KUB','Confirming on KUB')
    if(this.verification)return t('ยังยืนยันคำท้าไม่ได้','Challenge unverified')
    return ''
  }
  link(){
    return this.current&&this.proof?cardURL(location.origin,this.current,this.language(),this.proof):''
  }
  private save(){
    const src=this.modal.querySelector<HTMLImageElement>('.duet-card img')?.src
    if(!src||!this.current)return
    const anchor=document.createElement('a')
    anchor.href=src
    anchor.download='Lets-Dig-'+mainKey(this.current)+'.png'
    anchor.click()
  }
  private copy(){
    if(!this.current)return
    const url=cardURL(location.origin,this.current,this.language(),this.proof)
    const node=this.modal.querySelector<HTMLElement>('[data-duet=copy] span')
    if(!node)return
    const failed=()=>{node.textContent=url;node.style.userSelect='text'}
    if(!navigator.clipboard)return failed()
    void navigator.clipboard.writeText(url).then(()=>{
      node.textContent=textFor(this.language())('คัดลอกคำท้าแล้ว','Challenge copied')
    },failed)
  }
  show(){
    if(!this.current)return
    this.notice=''
    this.paint()
    this.modal.showModal()
    this.modal.scrollTop=0
  }
  private paint(){
    const t=textFor(this.language()),song=this.current
    if(!song)return
    const proof=this.proof
    const tx=this.pending
    const review=this.review
    const err=this.notice
    const message:Record<string,string>={
      'wrong-network':t('เปลี่ยนเป็น KUB Mainnet เพื่อจารึก','Switch to KUB Mainnet to engrave.'),
      'wrong-code':t('ยังตรวจสอบสัญญาไม่ได้ เล่นฟรีต่อได้เลย','Can’t verify the contract. You can still play for free.'),
      'no-wallet':t('เปิดเกมในเบราว์เซอร์ของ KUB Wallet หรือ MetaMask','Open the game inside KUB Wallet or MetaMask.'),
      'rejected':t('คุณยกเลิกแล้ว','Cancelled in wallet.'),
      'wallet-busy':t('มีคำขอค้างอยู่ในกระเป๋า','Check the open wallet request.'),
      'account-changed':t('บัญชีเปลี่ยน กรุณาเชื่อมต่อใหม่','Account changed. Reconnect.'),
      'duplicate':t('กระเป๋านี้จารึกทำนองนี้แล้ว','This wallet has already engraved this song.'),
      'pending-confirmation':t('ยังไม่ทราบผล ดูประวัติในกระเป๋า อย่าส่งซ้ำ','Result unknown. Check your wallet. Do not resend.'),
      'fee-limit':t('แก๊สเกินเพดาน 0.05 KUB','Gas exceeds the 0.05 KUB limit.'),
      'expired':t('กรุณาตรวจค่าแก๊สใหม่','Review the latest fee.'),
      'reverted':t('ธุรกรรมไม่สำเร็จ ดูรายละเอียดในกระเป๋า','Transaction reverted. Check wallet activity.'),
    }
    const p=(s:string)=>'<p>'+s+'</p>'
    const heading=review||tx?t('จารึกบน KUB','Engrave on KUB'):proof?t('ทำนองคู่','Duet'):t('การ์ดทำนอง','Melody card')
    const card=!review&&!tx&&!this.lock&&!this.checking
    let body=card?'<div class="duet-card"><img hidden alt="'+t('ให้เพื่อนสแกนเพื่อเล่นทำนองนี้','Scan to play this melody')+'"></div>'+
      '<div class="duet-give">'+option('copy',t('คัดลอกคำท้า','Copy challenge'))+
      option('save',t('บันทึกรูป','Save image')).replace('<button ','<button hidden ')+'</div>':''
    if(proof)body+=p(t('ผู้จารึกคนแรก ','First miner ')+short(proof.first)+' '+t('จารึกแล้ว '+proof.count+' คน',proof.count===1n?'One player':proof.count+' players'))+
      txLink(proof.tx,t('ดูหลักฐานบน KUB Scan','View on KUB Scan'))
    if(tx)body=txLink(tx,t('ติดตามบน KUB Scan','Track on KUB Scan'))+
      p(t('ส่งแล้ว รอยืนยันอีกหนึ่งบล็อก ไม่ต้องส่งซ้ำ','Sent. Waiting one more block. Do not resend.'))
    if(this.lock||this.checking)body+=p(t('กำลังตรวจสอบ…','Checking…'))
    else if(tx)body+=option('check',t('ตรวจอีกครั้ง','Check again'))
    else if(proof&&this.mine){
      body+=p(t('เพื่อนแตะแร่ตามทำนองเพื่อฟังเสียงประสานฟรี','Friends can match the melody to hear the harmony for free.'))
    }else if(review){
      const {wallet,quote}=review
      const cost=quote.gas*quote.gasPrice
      const fee='0.'+cost.toString().padStart(18,'0').replace(/0+$/,'')
      body=p(t('กระเป๋า ','Wallet ')+short(wallet.address))+
        '<a href="https://kubscan.com/address/'+quote.to+'" target="_blank" rel="noreferrer">'+t('สัญญา ','Contract ')+short(quote.to!)+'</a>'+
        p(t('ไม่โอน KUB จ่ายเฉพาะค่าแก๊ส','No KUB transfer. You only pay gas.'))+
        '<strong>'+t('แก๊สที่ขอสูงสุด ','Requested gas up to ')+fee+' KUB</strong>'+
        (quote.balance>=cost?option('sign',t('ยืนยันในกระเป๋า','Review in wallet')):
          p(t('KUB ไม่พอสำหรับค่าแก๊ส','Insufficient KUB for gas.')))
    }else{
      if(err)body+=p(message[err]??t('ตรวจสอบไม่ได้ในขณะนี้ ไม่มีการส่งอัตโนมัติ','Check unavailable. No automatic submission.'))
      if(err==='wrong-network')body+=option('switch',t('เปลี่ยนเป็น KUB Mainnet','Switch to KUB Mainnet'))
      else if(!['duplicate','pending-confirmation','wrong-code','no-wallet'].includes(err)){
        body+=p(t('จารึกเพื่อเพิ่มเสียงประสาน มีค่าแก๊ส ที่อยู่กระเป๋าจะเป็นสาธารณะ','Engrave to add a harmony. This costs gas and reveals your wallet address.'))+
          option('connect',t('ดูค่าแก๊สก่อนจารึกบน KUB','Check gas to engrave on KUB'))
      }
    }
    this.modal.innerHTML='<header><small>KUB MAINNET 96</small><button type="button" data-duet="close">'+
      t('ปิด','Close')+' ×</button></header><h2 id="duet-title">'+heading+'</h2><div class="duet-score">'+
      t('บล็อก ','Block ')+esc(String(song.block))+'</div><div aria-live="polite">'+body+'</div>'
    if(card){
      const picture=this.modal.querySelector<HTMLImageElement>('.duet-card img')!
      const save=this.modal.querySelector<HTMLButtonElement>('[data-duet=save]')!
      void songCard(song,this.language(),proof).then(src=>{
        if(!picture.isConnected||!this.open||this.current!==song)return
        picture.src=src
        picture.hidden=save.hidden=false
      }).catch(()=>picture.parentElement?.remove()) // Sharing the link still works offline.
    }
    if(this.open){this.modal.scrollTop=0;this.modal.querySelector('button')?.focus({preventScroll:true})}
  }
  private async run(action:string){
    const song=this.current
    if(!song||this.checking)return
    const review=this.review
    this.lock=true
    this.notice=''
    this.review=undefined
    this.paint()
    try{
      if(action==='check'&&this.pending){await this.verify(song,this.pending);return}
      if(this.pending)return
      if(action==='switch'){await (await connector()).switchToKub();return}
      if(action==='connect'){
        const {connectDuet}=await connector()
        if(!this.open)return
        const wallet=await connectDuet()
        const {duetAddress,quoteDuet}=await chain()
        const quote=await quoteDuet(wallet.address,song,duetAddress)
        if(this.open&&this.current===song)this.review={wallet,song,quote,expires:Date.now()+60_000}
      }
      if(action==='sign'&&review&&review.song===song){
        if(Date.now()>review.expires||review.quote.balance<review.quote.gas*review.quote.gasPrice)throw Error('expired')
        const tx=await review.wallet.send(review.quote)
        try{localStorage.setItem(localKey(song),tx)}catch{}
        if(this.current!==song)return
        this.pending=tx
        this.paint()
        this.changed()
        for(const ms of [4500,12000,15000]){
          await wait(ms)
          if(this.current!==song||!this.open||this.pending!==tx)break
          await this.verify(song,tx,review.wallet.address)
          if(this.verification!=='pending')break
        }
      }
    }catch(error){this.notice=error instanceof Error?error.message:'rpc'}
    finally{this.lock=false;if(this.open)this.paint()}
  }
}
