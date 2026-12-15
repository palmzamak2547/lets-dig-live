import {mainKey,type MainSong} from '../chain/main-song.ts'
import type {MobileReview} from '../chain/mobile-review.ts'
import type {DuetWallet} from '../chain/duet-wallet.ts'
import type {DuetProof,DuetQuote} from '../chain/duet.ts'
import type {Lang} from '../core/lines.ts'
import type {Hex} from 'viem'
import {textFor} from './copy.ts'
import {esc} from './symbols.ts'
import {cardURL,songCard} from './song-card.ts'
import {asset} from '../assets.ts'
import {linkMeta} from './link.ts'

const hash=(x:string|null):x is Hex=>!!x&&/^0x[0-9a-f]{64}$/i.test(x)
const localKey=(song:MainSong)=>'dig.duet.96.'+song.digest
const short=(x:string)=>x.slice(0,6)+'…'+x.slice(-4)
const txLink=(tx:Hex,title:string)=>'<a href="https://kubscan.com/tx/'+tx+'" target="_blank" rel="noreferrer">'+title+'</a>'
const project=import.meta.env?.VITE_WALLETCONNECT_PROJECT_ID
const chain=()=>import('../chain/duet.ts')
const connector=()=>import('../chain/duet-wallet.ts')
const mobileReview=()=>import('../chain/mobile-review.ts')
const option=(id:string,label:string)=>'<button '+(id==='save'?'hidden ':'')+'type="button" class="btn '+(id==='connect'?'cyan':'gold')+'" data-duet="'+id+'"><span>'+label+'</span></button>'

// The Hall can redraw during a wallet hand-off. Keep the review outside the HUD.
// Never persist a provider, account key, authorisation or unsigned transaction.
export class Duet {
  private modal=document.createElement('dialog')
  readonly team=new URLSearchParams(location.search).get('team')==='1'
  private mobile?:MobileReview
  private pair?:[string,string]
  private sent=false
  private returned=false
  private included?:bigint
  private signing=false
  private connecting=false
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
    this.modal.addEventListener('close',()=>{
      this.review=this.pair=undefined
      if(this.mobile)this.mobile.review=undefined
      this.resume()
    })
    this.modal.addEventListener('click',e=>{
      const target=(e.target as Element).closest<HTMLButtonElement>('button[data-duet]')
      if(!target)return
      const action=target.dataset.duet
      if(action==='close')this.close()
      else if(action==='copy')this.copy()
      else if(action==='save')this.save()
      else if(action==='copy-tx'||action==='copy-address'){
        const value=action==='copy-tx'?this.proof?.tx:this.proof?.contract
        if(!value)return
        const manual=()=>{
          const field=document.createElement('input')
          field.readOnly=true
          field.value=value
          field.setAttribute('aria-label',target.textContent??'')
          field.style.cssText='display:block;width:100%;min-width:0;font:inherit;user-select:text'
          target.replaceWith(field)
          field.focus()
          field.select()
          field.addEventListener('click',()=>field.select())
        }
        if(!navigator.clipboard?.writeText)return manual()
        void navigator.clipboard.writeText(value).then(()=>{
          target.textContent=textFor(this.language())('คัดลอกแล้ว','Copied')
        },manual)
      }
      else if(action&&!this.lock)void this.run(action)
    })
  }

  sync(song?:MainSong){
    if(song===this.current)return
    this.current=song
    this.included=undefined
    this.mobile=this.pair=undefined
    this.mine=false
    this.proof=this.pending=this.review=undefined
    this.verification=''
    this.checking=false
    if(!song)return
    // Load the small review and injected adapter while the team plays. Neither
    // asks for an account or dials a relay until the player presses Connect.
    if(this.team)void Promise.all([connector(),mobileReview()]).catch(()=>{})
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
    this.checking=true
    this.changed()
    try{
      const {duetProof}=await chain()
      const result=await duetProof(tx,song,{miner})
      if(this.current!==song)return
      this.proof=result
      this.verification=''
      if(this.pending===tx){this.pending=undefined;this.mine=true}
    }catch(err){
      if(this.current!==song)return
      if(err instanceof (await chain()).Included)this.included=err.block
      this.verification=err instanceof Error?err.message:'rpc'
      if(this.pending===tx&&this.verification==='reverted'){
        this.pending=undefined
        try{localStorage.removeItem(localKey(song))}catch{}
      }
    }finally{
      if(this.current===song){
        this.checking=false
        this.changed()
        if(this.open&&!this.lock)this.paint()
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
    // Android can discard this tab while the wallet is open. Restore only
    // the pending receipt. Opening the card must never pair or sign.
    const song=this.current
    let resume=false
    try{resume=!!localStorage.getItem('dig.kub.pending.'+song.digest)}catch{/* Private browsing. */}
    if(resume&&!this.lock&&!this.checking&&!this.pending&&!this.mine)void this.run('mobile-check')
  }
  private paint(){
    const t=textFor(this.language()),song=this.current
    if(!song)return
    const proof=this.proof
    const tx=this.pending
    const review=this.review
    const err=this.notice
    const message:Record<string,string>={
      'wallet-failed':t('ยังเชื่อมไม่ได้ ลองเปิดลิงก์เกมใน KUB Wallet','Can’t connect. Try the game link inside KUB Wallet.'),
      'pending':t('รอการยืนยัน อย่าส่งซ้ำ','Waiting for confirmation. Do not resend.'),
      'funds':t('KUB ไม่พอสำหรับค่าแก๊ส','Insufficient KUB for gas.'),
      'wrong-network':t('เปลี่ยนเป็น KUB Mainnet เพื่อบันทึกทำนอง','Switch to KUB Mainnet to save your melody.'),
      'wrong-code':t('ยังตรวจสอบสัญญาไม่ได้ เล่นฟรีต่อได้เลย','Can’t verify the contract. You can still play for free.'),
      'no-wallet':t('เปิดเกมในเบราว์เซอร์ของ KUB Wallet หรือ MetaMask','Open the game inside KUB Wallet or MetaMask.'),
      'rejected':t('คุณยกเลิกแล้ว','Cancelled in wallet.'),
      'wallet-busy':t('มีคำขอค้างอยู่ในกระเป๋า','Check the open wallet request.'),
      'account-changed':t('บัญชีเปลี่ยน กรุณาเชื่อมต่อใหม่','Account changed. Reconnect.'),
      'duplicate':t('คุณบันทึกทำนองนี้ด้วยกระเป๋านี้แล้ว','You’ve already saved this melody with this wallet.'),
      'pending-confirmation':t('ยังไม่ทราบผล ดูประวัติในกระเป๋า อย่าส่งซ้ำ','Result unknown. Check your wallet. Do not resend.'),
      'fee-limit':t('แก๊สเกินเพดาน 0.05 KUB','Gas exceeds the 0.05 KUB limit.'),
      'expired':t('กรุณาตรวจค่าแก๊สใหม่','Review the latest fee.'),
      'reverted':t('ธุรกรรมไม่สำเร็จ ดูรายละเอียดในกระเป๋า','Transaction reverted. Check wallet activity.'),
    }
    const p=(s:string)=>'<p>'+s+'</p>'
    const heading=review||tx||this.mobile?.review||this.team&&!proof?t('บันทึกทำนองบน KUB','Save melody on KUB'):proof?t('ทำนองที่บันทึกแล้ว','Saved duet'):t('การ์ดทำนอง','Melody card')
    const card=!review&&!tx&&!this.lock&&!this.checking&&!this.mobile?.review&&!this.mobile?.pending
    const progress=(message:string)=>'<div class="duet-progress" role="status"><div class="duet-art" aria-hidden="true">'+
      '<img alt="" src="'+asset(linkMeta[this.language()].image)+'"><i></i><i></i><i></i><i></i></div>'+
      '<strong>'+esc(message)+'</strong></div>'
    const confirming=()=>this.included!==undefined?
      t('บล็อก '+this.included+' รับแล้ว รออีกหนึ่งบล็อก','Included in block '+this.included+'. Waiting for the next block.') :
      t('ส่งแล้ว กำลังตรวจผลบน KUB','Sent. Checking KUB for your receipt.')
    let body=card?'<div class="duet-card"><img hidden alt="'+t('ให้เพื่อนสแกนเพื่อเล่นทำนองนี้','Scan to play this melody')+'"></div>'+
      '<div class="duet-give">'+option('copy',t('คัดลอกคำท้า','Copy challenge'))+
      option('save',t('บันทึกรูป','Save image')).replace('<button ','<button hidden ')+'</div>':''
    if(proof)body+=p(t('บันทึกคนแรกโดย ','First saved by ')+short(proof.first)+'<br>'+t('บันทึกแล้ว '+proof.count+' คน',proof.count===1n?'One player':proof.count+' players'))+
      txLink(proof.tx,t('ดูหลักฐานบน KUB Scan','View on KUB Scan'))+
      '<div class="duet-give duet-copy">'+option('copy-address',t('คัดลอกสัญญา','Copy contract'))+
      option('copy-tx',t('คัดลอกธุรกรรม','Copy game tx'))+'</div>'
    const receipt=body
    if(tx)body=progress(confirming())+txLink(tx,t('ติดตามบน KUB Scan','Track on KUB Scan'))
    if(this.lock||this.checking){
      if(!tx)body+=progress(this.signing?t('ตรวจค่าแก๊สในกระเป๋าก่อนยืนยัน','Review the fee in your wallet.'):
        this.connecting?t('กำลังเชื่อม KUB Wallet…','Connecting to KUB Wallet…'):t('กำลังตรวจสอบ…','Checking…'))
    }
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
        (quote.balance>=cost?option('sign',t('ตรวจค่าแก๊สในกระเป๋า','Review fee in wallet')):
          p(t('KUB ไม่พอสำหรับค่าแก๊ส','Insufficient KUB for gas.')))
    }else{
      if(err)body+=p(message[err]??t('ตรวจสอบไม่ได้ในขณะนี้ ไม่มีการส่งอัตโนมัติ','Check unavailable. No automatic submission.'))
      if(err==='wrong-network')body+=option('switch',t('เปลี่ยนเป็น KUB Mainnet','Switch to KUB Mainnet'))
      else if(!['duplicate','pending-confirmation','wrong-code','no-wallet'].includes(err)){
        body+=p(t('บันทึกทำนองให้เพื่อนเล่นพร้อมเสียงประสาน มีค่าแก๊สและคนอื่นจะเห็นที่อยู่กระเป๋า','Save your melody so friends can hear the harmony. You pay gas and your wallet address becomes public.'))+
          option('connect',t('ดูค่าแก๊สก่อนบันทึกบน KUB','Check gas before saving on KUB'))
      }
    }
    const m=this.mobile
    const pending=m?.pending
    const r=m?.review
    const walletLink=(href:string,text:string)=>'<a class="wallet-link" rel="noreferrer" href="'+esc(href)+'">'+text+'</a>'
    if(this.pair&&this.lock){
      body=progress(t('อนุญาตให้เชื่อมต่อ แล้วกลับมาที่หน้านี้','Approve the connection, then return here.'))+
        walletLink(this.pair[0],t('เปิด KUB Wallet','Open KUB Wallet'))+
        walletLink(this.pair[1],t('ถ้าแอปไม่เปิด แตะที่นี่','App didn’t open? Try this link.'))
    }else if(this.sent&&this.lock&&!pending?.tx){
      body=progress(this.returned?t('กำลังรอผลจากกระเป๋า ไม่ต้องกดย้ำ','Waiting for your wallet. No need to send again.'):
        t('ตรวจค่าแก๊สในกระเป๋า แล้วกลับมาที่เกม','Review the fee in your wallet, then return to the game.'))+
        walletLink('https://applink.kubwallet.com/',t('เปิด KUB Wallet','Open KUB Wallet'))
    }else if(pending){
      body=(this.lock?progress(pending.tx?confirming():t('กำลังตรวจผลบน KUB','Checking KUB for your receipt.')):'')+
        (pending.tx?txLink(pending.tx,t('ดูใน KUB Scan','View on KUB Scan')):'')+
        (!this.lock?p(message[err]??message[pending.tx?'pending':'pending-confirmation'])+option('mobile-check',t('ตรวจอีกครั้ง','Check again')):'')
      if(!this.lock&&!pending.tx)body+=option('mobile-cancel',t('ตรวจแล้วว่าไม่ได้ส่ง','I verified nothing was sent'))
    }else if(r&&!this.lock){
      const {wallet,quote,create}=r
      const fee='0.'+(quote.gas*quote.gasPrice).toString().padStart(18,'0').replace(/0+$/,'')
      body='<strong>'+(create?t('สร้างสัญญาเกม (1 จาก 2)','Create game contract (1 of 2)'):
        t('สัญญาพร้อมแล้ว บันทึกทำนองได้เลย','The game contract is ready.'))+'</strong>'+
        p(t('กระเป๋า ','Wallet ')+short(wallet.address))+
        '<a href="https://kubscan.com/address/'+quote.to+'" target="_blank" rel="noreferrer">'+
        (create?t('ตัวสร้างสัญญา ','Factory '):t('สัญญาเกม ','Game contract '))+short(quote.to!)+'</a>'+
        p(t('ค่าแก๊สโดยประมาณ ','Estimated gas ')+fee+' KUB')+
        p(t('ตรวจยอดจริงในแอป ถ้าเกิน 0.05 KUB ให้ยกเลิก','Check the final fee in the app. Cancel above 0.05 KUB.'))+
        (quote.balance>=quote.gas*quote.gasPrice?option('mobile-sign',create?t('ตรวจค่าแก๊สก่อนสร้างสัญญา','Review contract fee'):t('บันทึกทำนองนี้','Save this melody')):p(message.funds))
    }else if(!this.lock&&!this.checking&&!tx&&!review&&!(proof&&this.mine)&&(this.team||project)){
      if(this.team&&!proof)body=p(t('บันทึกทำนองนี้บน KUB เสียเฉพาะค่าแก๊ส คนอื่นจะเห็นที่อยู่กระเป๋าของคุณ','Save your melody on KUB. You pay gas and your wallet address becomes public.'))+(err?p(message[err]??t('ลองอีกครั้ง','Try again.')):'')
      if(err==='wrong-network'&&this.team&&!proof)body+=option('switch',t('เปลี่ยนเป็น KUB Mainnet','Switch to KUB Mainnet'))
      else if(err!=='duplicate')body+=option('mobile',t('เชื่อม KUB Wallet','Connect KUB Wallet'))
      if(this.team&&!proof&&!['wrong-network','duplicate'].includes(err)&&
        typeof (window as Window&{ethereum?:{request?:unknown}}).ethereum?.request==='function'){
        body+=option('mobile-here',t('ใช้กระเป๋าในเบราว์เซอร์นี้','Use this browser’s wallet'))
      }
    }
    if(card&&proof&&!this.mine&&!this.team&&!err&&body.startsWith(receipt)&&body.length>receipt.length){
      body=receipt+'<details class="duet-more"><summary>'+t('บันทึกทำนองด้วยกระเป๋าของฉัน','Save with my wallet')+'</summary>'+body.slice(receipt.length)+'</details>'
    }
    if(m?.wallet&&!this.lock&&!pending)body+=option('disconnect',t('ตัดการเชื่อมต่อ','Disconnect wallet'))
    this.modal.innerHTML='<header><small>KUB MAINNET 96</small><button type="button" data-duet="close">'+
      t('ปิด','Close')+' ×</button></header><h2 id="duet-title">'+heading+'</h2><div class="duet-score">'+
      t('บล็อก ','Block ')+esc(String(song.block))+'</div><div aria-live="polite">'+body+'</div>'
    if(card&&this.modal.querySelector('.duet-card')){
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
    this.sent=false
    this.returned=false
    this.included=undefined
    this.signing=action==='mobile-sign'
    this.connecting=action==='mobile'||action==='mobile-here'
    this.review=undefined
    this.paint()
    try{
      if(action==='check'&&this.pending){await this.verify(song,this.pending);return}
      if(this.pending)return
      if(action==='disconnect'&&this.mobile?.wallet){
        await this.mobile.wallet.disconnect()
        this.mobile=undefined
        return
      }
      if(action.startsWith('mobile')){
        const {MobileReview}=await mobileReview()
        if(this.current!==song||!this.open)return
        const m=this.mobile??=new MobileReview(song,this.team)
        const active=()=>this.mobile===m&&this.current===song&&this.open
        const refresh=()=>{if(active())this.paint()}
        if(action==='mobile-cancel'){m.forgetUnsent();return}
        if((action==='mobile'||action==='mobile-here')&&!m.pending){
          const changed=()=>{
            if(m===this.mobile){
              m.wallet=m.review=undefined
              this.notice='account-changed'
              refresh()
            }
          }
          const {injectedKub}=await connector()
          if(!active())return
          let wallet=await injectedKub(changed,action==='mobile-here')
          if(!wallet&&active()){
            if(!project||action==='mobile-here')throw Error('no-wallet')
            const {mobileWallet}=await import('../chain/kub-mobile.ts')
            if(!active())return
            wallet=await mobileWallet(project,(url,native)=>{
              if(active()){this.pair=[url,native];refresh()}
            },changed)
          }
          this.pair=undefined
          this.connecting=false
          if(!active()||!wallet)return
          refresh()
          try{await m.prepare(wallet)}
          catch(err){
            if(!(err instanceof Error)||err.message!=='duplicate')throw err
            const existing=await m.recover()
            if(!existing)throw err
            if(active())this.record(existing,song)
          }
          return
        }
        if(action==='mobile-sign'){
          const found=await m.send(()=>{if(active()){this.sent=true;refresh()}},()=>{
            if(active()){this.returned=true;refresh()}
          })
          if(found){
            if(this.current===song)this.record(found,song)
            return
          }
          this.signing=this.sent=false
          refresh()
        }
        const proof=await m.check(active,block=>{
          if(this.included!==block){this.included=block;refresh()}
        })
        if(proof&&this.current===song)this.record(proof,song)
        return
      }
      if(action==='switch'){await (await connector()).switchToKub();return}
      if(action==='connect'){
        const {connectDuet}=await connector()
        if(!this.open)return
        const wallet=await connectDuet()
        const {quoteMobile}=await chain()
        const quote=await quoteMobile(wallet.address,song,false)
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
        const {receiptDelays,waitForBlock}=await mobileReview()
        for(const ms of receiptDelays){
          if(ms)await waitForBlock(ms)
          if(this.current!==song||!this.open||this.pending!==tx)break
          await this.verify(song,tx,review.wallet.address)
          if(this.verification!=='pending')break
          if(this.included!==undefined&&this.open)this.paint()
        }
      }
    }catch(error){this.notice=error instanceof Error?error.message:'rpc'}
    finally{this.pair=undefined;this.connecting=this.signing=this.sent=this.lock=false;if(this.open)this.paint()}
  }
  private record(proof:DuetProof,song:MainSong){
    this.proof=proof
    this.mine=true
    this.verification=''
    try{localStorage.setItem(localKey(song),proof.tx)}catch{}
    this.changed()
  }
}
