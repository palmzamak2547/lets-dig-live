import type {Address,Hex} from 'viem'
import type {MainSong} from './main-song.ts'
import type {MobileWallet} from './kub-mobile.ts'
import {addressOf,deployedDuet,duetProof,factoryAddress,factoryProof,findEngraving,
  quoteMobile,validHash,type DuetQuote} from './duet.ts'

type Pending={miner:Address;create:boolean;tx?:Hex}
type Review={wallet:MobileWallet;quote:DuetQuote;create:boolean;expires:number}
// Mobile browsers throttle timers while the wallet is in front.
function wait(ms:number){
  return new Promise<void>(resolve=>{
    const finish=()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',wake)
      resolve()
    }
    const wake=()=>{if(!document.hidden)finish()}
    const timer=setTimeout(finish,ms)
    document.addEventListener('visibilitychange',wake)
  })
}

// There are two distinct confirmations. A CREATE2 receipt never fills the
// game transaction field. Persist an intent before opening another app.
export class MobileReview{
  review?:Review
  pending?:Pending
  wallet?:MobileWallet
  private key:string
  constructor(private song:MainSong,private team:boolean){
    this.key='dig.kub.pending.'+song.digest
    try{
      const p=JSON.parse(localStorage.getItem(this.key)??'null')
      if(p&&addressOf(p.miner)&&typeof p.create==='boolean'&&(!p.tx||validHash(p.tx)))this.pending=p
    }catch{/* No unverified data is used as proof. */}
  }
  private save(p?:Pending){
    this.pending=p
    if(p)localStorage.setItem(this.key,JSON.stringify(p))
    else localStorage.removeItem(this.key)
  }
  async prepare(wallet:MobileWallet){
    this.review=undefined
    this.wallet=wallet
    if(this.pending)throw Error('pending-confirmation')
    const quote=await quoteMobile(wallet.address,this.song,this.team)
    if(this.wallet!==wallet)throw Error('account-changed')
    this.review={wallet,quote,create:quote.to===factoryAddress,expires:Date.now()+90_000}
  }
  async send(onSent:()=>void){
    const r=this.review
    this.review=undefined
    if(!r||Date.now()>r.expires||this.pending||r.wallet!==this.wallet)throw Error('expired')
    const {quote,wallet,create}=r
    if(quote.balance<quote.gas*quote.gasPrice)throw Error('funds')
    const intent={miner:wallet.address,create}
    // Refuse stale buttons from another tab. Recheck the live target as well.
    if(localStorage.getItem(this.key))throw Error('pending-confirmation')
    const target=await deployedDuet()
    if(this.wallet!==wallet)throw Error('account-changed')
    if(localStorage.getItem(this.key))throw Error('pending-confirmation')
    if((create&&target)||(!create&&target!==quote.to))throw Error('expired')
    this.save(intent)
    try{
      const tx=await wallet.send(quote,onSent)
      this.save({...intent,tx})
    }catch(err){
      if(err instanceof Error&&['rejected','account-changed','wallet-busy','fee-limit','invalid-transaction','wrong-network','wallet-failed'].includes(err.message))this.save()
      throw err
    }
  }
  async check(active:()=>boolean){
    const p=this.pending
    if(!p)return
    for(const pause of [0,1200,1600,2000,2500,3200,4000,5000]){
      if(pause)await wait(pause)
      if(!active()||p!==this.pending)return
      try{
        if(p.create){
          if(p.tx)await factoryProof(p.tx)
          else if(!await deployedDuet())throw Error('pending')
          this.save()
          if(this.wallet&&active())await this.prepare(this.wallet)
          return
        }
        const tx=p.tx??await findEngraving(p.miner,this.song)
        if(!tx)throw Error('pending-confirmation')
        const proof=await duetProof(tx,this.song,{miner:p.miner})
        this.save()
        return proof
      }catch(err){
        if(err instanceof Error&&err.message==='reverted')this.save()
        if(!(err instanceof Error)||err.message!=='pending')throw err
      }
    }
    throw Error('pending')
  }
  // This lookup cannot write to the chain, even if Chrome lost the session.
  async recover(){
    const miner=this.wallet?.address
    if(!miner)return
    const tx=await findEngraving(miner,this.song)
    if(tx)return duetProof(tx,this.song,{miner})
  }
  forgetUnsent(){
    if(this.pending&&!this.pending.tx)this.save()
  }
}
