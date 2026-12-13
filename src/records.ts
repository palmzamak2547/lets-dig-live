import type { ChainClient, Landing } from './chain/index.ts'
import type { DigGame, GameEvent } from './core/game.ts'
import { bindHall, deliver, holdLight, LAST_LIGHT, QUARTZ, type LandingClaim } from './core/supply.ts'

type ReturnEvent=Extract<GameEvent,{type:'bank'}>
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const packet=(p:LandingClaim):Landing=>({id:p.id,x:p.x,y:p.y,floor:p.floor,lost:p.lost,rare:p.rare,assisted:false})
const eligible=(g:DigGame)=>!(g.assist||g.stage||g.attract)

/** Only the playable simulation reports runs. Tests can substitute an isolated
 * client, but never insert finished results or balance into the public Hall. */
export function remember(g:DigGame,e:ReturnEvent,net:ChainClient,persist:()=>void){
  if(e.result.assisted||!eligible(g))return
  const p=g.p,s=net.state
  const hall=s.contract?.toLowerCase()??p.light.hall
  // An installation with no Hall is a local practice world. There is no global
  // allocation to spend there and no retroactive claim on a future deployment.
  if(!hall)return
  const guest=s.address?.toLowerCase()??''
  const claim={id:nonce(),hall,guest,x:e.x,y:e.y,floor:e.result.floor,
    lost:e.result.lost,rare:e.rare,flawless:e.flawless}
  if(e.rare){
    if(!holdLight(p,claim)){
      // An unavailable guest store cannot authorize a shared allocation.
      p.stock[LAST_LIGHT]-=e.rare
      p.flawless[LAST_LIGHT]-=e.flawless
      p.stock[QUARTZ]+=e.rare
      p.flawless[QUARTZ]+=e.flawless
      p.light.last={asked:e.rare,granted:0}
      claim.rare=0
    }
    persist()
  }
  net.land(packet(claim))
}

export function discover(g:DigGame,net:ChainClient){
  if(!eligible(g)||!g.pick||!net.state.contract)return
  net.discover(g.pick.dna)
}

/** Reconcile only the active profile and the same contract and identity.
 * The original save precedes submission. If a tab closed between both writes
 * the original landing id is reused and never earns a second allocation. */
export function reconcile(g:DigGame,net:ChainClient,persist:()=>void){
  const state=net.state
  if(g.attract)return
  g.landmarks=state.hall?.markers??[]
  if(!eligible(g))return
  const p=g.p,guest=state.address?.toLowerCase()
  if(bindHall(p,state.contract)){
    if(g.phase==='forge' && g.mix[LAST_LIGHT]>p.stock[LAST_LIGHT]){
      g.mix[LAST_LIGHT]=p.stock[LAST_LIGHT]
    }
    persist()
  }
  if(!guest||!state.contract)return
  for(const claim of p.light.pending.slice()){
    if(guest!==claim.guest||p.light.hall!==claim.hall)continue
    const job=net.getLanding(claim.id)
    if(!job){
      if(state.status==='online')net.land(packet(claim))
      continue
    }
    const receipt=job.receipt
    const allocation=job.status==='rejected'?0:
      job.status==='confirmed'&&receipt?.id===claim.id&&!receipt.cached?receipt.granted:undefined
    if(allocation!==undefined && deliver(p,claim.id,allocation,guest))persist()
  }
}
