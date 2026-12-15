import type {Address,Hex} from 'viem'
import type {MainSong} from './main-song.ts'
import type {MobileWallet} from './kub-mobile.ts'
import {addressOf,deployedDuet,duetProof,factoryAddress,factoryProof,findProof,Included,member,readDuet,type DuetProof,
  quoteMobile,validHash,type DuetQuote} from './duet.ts'

type Pending={miner:Address;create:boolean;tx?:Hex}
type Review={wallet:MobileWallet;quote:DuetQuote;create:boolean;expires:number}
// Mobile browsers throttle timers while the wallet is in front.
export function waitForBlock(ms:number){
  return new Promise<void>(resolve=>{
    const finish=()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('pageshow',wake)
      window.removeEventListener('focus',wake)
      resolve()
    }
    const wake=()=>{if(!document.hidden)finish()}
    const timer=setTimeout(finish,ms)
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('pageshow',wake)
    window.addEventListener('focus',wake)
  })
}

// Only watch an existing transaction. A focus event must never send one.
export const receiptDelays=[0,800,1200,1800,2500,3500,5000,7000]

// Some phones foreground Chrome before WalletConnect delivers its reply.
// Bound recovery reads and stop as soon as the wallet replies. Only a full proof wins.
export async function withWalletReturn(request:()=>Promise<Hex>,lookup:()=>Promise<DuetProof|undefined>,onReturn:()=>void){
  const visible=new AbortController()
  let timer:ReturnType<typeof setTimeout>|undefined
  const proof=new Promise<DuetProof>(resolve=>{
    const back=()=>{
      if(document.hidden||timer!==undefined)return
      onReturn()
      const retry=[700,1200,2200,3500,5000]
      const schedule=(i:number)=>{
        if(i>=retry.length||visible.signal.aborted)return
        timer=setTimeout(async()=>{
          if(!document.hidden){
            try{
              const result=await lookup()
              if(result){resolve(result);return}
            }catch{/* The wallet reply remains authoritative until a proof is complete. */}
          }
          schedule(i+1)
        },retry[i])
      }
      schedule(0)
    }
    const options={signal:visible.signal}
    document.addEventListener('visibilitychange',back,options)
    window.addEventListener('pageshow',back,options)
    window.addEventListener('focus',back,options)
  })
  try{return await Promise.race([request(),proof])}
  finally{visible.abort();clearTimeout(timer)}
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
  async send(onSent:()=>void,onReturn:()=>void=()=>{}){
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
      const send=()=>wallet.send(quote,onSent)
      const result=create?await send():await withWalletReturn(send,async()=>{
        // One cheap read until mined. Only then scan logs for the exact transaction.
        if(target&&await member(readDuet,target,intent.miner,this.song.digest as Hex))
          return findProof(intent.miner,this.song)
      },onReturn)
      if(typeof result!=='string'){
        this.save()
        return result
      }
      this.save({...intent,tx:result})
    }catch(err){
      if(err instanceof Error&&['rejected','account-changed','wallet-busy','fee-limit','invalid-transaction','wrong-network','wallet-failed'].includes(err.message))this.save()
      throw err
    }
  }
  async check(active:()=>boolean,included:(block:bigint)=>void=()=>{}){
    const p=this.pending
    if(!p)return
    for(const pause of receiptDelays){
      if(pause)await waitForBlock(pause)
      if(!active()||p!==this.pending)return
      try{
        if(p.create){
          if(p.tx)await factoryProof(p.tx)
          else if(!await deployedDuet())throw Error('pending')
          this.save()
          if(this.wallet&&active())await this.prepare(this.wallet)
          return
        }
        const proof=p.tx?await duetProof(p.tx,this.song,{miner:p.miner}):await findProof(p.miner,this.song)
        if(!proof)throw Error('pending-confirmation')
        this.save()
        return proof
      }catch(err){
        if(err instanceof Included&&active())included(err.block)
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
    return findProof(miner,this.song)
  }
  forgetUnsent(){
    if(this.pending&&!this.pending.tx)this.save()
  }
}
