import type { ChainClient, Landing } from './chain/index.ts'
import type { DNA } from './core/dna.ts'
import type { DigGame, GameEvent } from './core/game.ts'
import { bindHall, deliver, holdLight, LAST_LIGHT, QUARTZ, type LandingClaim } from './core/supply.ts'

type ReturnEvent=Extract<GameEvent,{type:'bank'}>
type Persist=()=>boolean|void
const funding=new WeakMap<DNA,string>()
const enqueuing=new WeakSet<DigGame>()
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const packet=(p:LandingClaim):Landing=>({id:p.id,x:p.x,y:p.y,floor:p.floor,lost:p.lost,rare:p.rare,assisted:false})
const eligible=(g:DigGame)=>!(g.assist||g.stage||g.attract)

/** Only the playable simulation reports runs. Tests can substitute an isolated
 * client, but never insert finished results or balance into the public Hall. */
export function remember(g:DigGame,e:ReturnEvent,net:ChainClient,persist:Persist){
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
  }
  // Save the completed bank and any hold together. A stale page must not
  // submit a second landing even when the dive contained no Last Light.
  if(persist()===false)return
  net.land(packet(claim))
}

export function discover(g:DigGame,net:ChainClient){
  if(!eligible(g)||!g.pick||!net.state.contract)return
  const dna=g.pick.dna
  if(dna.alloy[LAST_LIGHT]&&(funding.get(dna)??g.p.light.hall)!==net.state.contract.toLowerCase())return
  net.discover(g.pick.dna)
}

/** Reconcile only the active profile and the same contract and identity.
 * The original save precedes submission. If a tab closed between both writes
 * the original landing id is reused and never earns a second allocation. */
export function reconcile(g:DigGame,net:ChainClient,persist:Persist){
  const state=net.state
  if(g.attract)return
  g.landmarks=state.hall?.markers??[]
  if(!eligible(g)||enqueuing.has(g))return
  const p=g.p,guest=state.address?.toLowerCase()
  // Fire has committed to a specific recipe and deducts at quench. Switching
  // its balance mid-song could spend a different Hall's ore or go negative.
  if(g.phase==='fire'&&g.mix[LAST_LIGHT]&&state.contract?.toLowerCase()!==p.light.hall)return
  if(g.phase==='quench'&&g.pick?.dna.alloy[LAST_LIGHT]&&!funding.has(g.pick.dna)){
    funding.set(g.pick.dna,p.light.hall)
  }
  let changed=bindHall(p,state.contract)
  if(changed&&g.phase==='forge'&&g.mix[LAST_LIGHT]>p.stock[LAST_LIGHT]){
    g.mix[LAST_LIGHT]=p.stock[LAST_LIGHT]
  }
  const missing:LandingClaim[]=[]
  for(const claim of p.light.pending.slice()){
    if(!state.contract||guest!==claim.guest||p.light.hall!==claim.hall)continue
    const job=net.getLanding(claim.id)
    if(!job){
      if(state.status==='online')missing.push(claim)
      continue
    }
    const receipt=job.receipt
    const allocation=job.status==='rejected'?0:
      job.status==='confirmed'&&receipt?.id===claim.id&&!receipt.cached?receipt.granted:undefined
    if(allocation!==undefined && deliver(p,claim.id,allocation,guest))changed=true
  }
  if((changed||missing.length)&&persist()===false)return
  if(!missing.length)return
  // ChainClient reports each enqueue synchronously. Commit the inventory
  // once before retrying a whole offline batch and avoid nested retries.
  enqueuing.add(g)
  try { for(const claim of missing)net.land(packet(claim)) }
  finally { enqueuing.delete(g) }
}
