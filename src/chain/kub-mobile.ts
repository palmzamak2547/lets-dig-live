import { SignClient } from '@walletconnect/sign-client'
import type { Address, Hex } from 'viem'
import { asset } from '../assets.ts'
import { addressOf, feeLimit, validHash, validMobileCall, type DuetQuote } from './duet.ts'

const chain = 'eip155:96'
const method = 'eth_sendTransaction'
type Client = Awaited<ReturnType<typeof SignClient.init>>
type Session = ReturnType<Client['session']['get']>
type Pair = (url:string, native:string) => void
export type MobileWallet = {
  address:Address
  send(tx:DuetQuote, onSent:()=>void):Promise<Hex>
  disconnect():Promise<void>
}

function account(session:Session) {
  if (!Number.isFinite(session.expiry) || session.expiry*1000 <= Date.now()) return
  for (const key of [chain,'eip155']) {
    const ns = session.namespaces[key]
    if (!ns?.methods.includes(method)) continue
    for (const id of ns.accounts) {
      if (id.startsWith(chain+':')) {
        const address = addressOf(id.slice(chain.length+1))
        if (address) return address
      }
    }
  }
}

function failure(err:unknown, sent=false) {
  const code=Number((err as {code?:number}|null)?.code)
  if (code===4001 || code===5000) return Error('rejected')
  return Error(sent?'pending-confirmation':'wallet-failed')
}

let clientReady:Promise<Client>|undefined
let detachPrevious:(()=>void)|undefined
let busy=false

async function pair(client:Client, onPair:Pair, live:()=>boolean) {
  const restored=client.session.getAll().find(account)
  if (restored) return async()=>restored
  const {uri,approval}=await client.connect({optionalNamespaces:{
    eip155:{chains:[chain],methods:[method],events:['accountsChanged','chainChanged']},
  }})
  // The one-use URI goes directly to the two launch links, never into game storage.
  if (!uri || !/^wc:[0-9a-f]{64}@2\?[^\s#]{1,2048}$/i.test(uri) ||
    !/^[0-9a-f]{64}$/i.test(new URLSearchParams(uri.split('?')[1]).get('symKey')??'')) throw Error('wallet-failed')
  const encoded=encodeURIComponent(uri)
  if(!live())throw Error('wallet-failed')
  onPair('https://applink.kubwallet.com/wc?uri='+encoded,'kubwallet://wc?uri='+encoded)
  return approval
}

// Load this module on demand. No account or network permissions are needed to play.
export async function mobileWallet(projectId:string,onPair:Pair,onChange:()=>void):Promise<MobileWallet> {
  if (!/^[0-9a-f]{32}$/i.test(projectId)) throw Error('no-wallet')
  if (busy) throw Error('wallet-busy')
  busy=true
  let client:Client, session:Session
  try {
    clientReady??=SignClient.init({
      projectId,customStoragePrefix:'lets-dig-96',telemetryEnabled:false,logger:'silent',
      metadata:{name:"Let's Dig",description:'DigDuet on KUB Mainnet',url:location.origin,icons:[location.origin+asset('/apple-touch.png')]},
    }).catch(err=>{clientReady=undefined;throw err})
    // Bound only the network setup. A player's approval or a broadcast must
    // never race a timeout that offers another transaction.
    let timer:ReturnType<typeof setTimeout>|undefined
    let live=true
    const ready=clientReady.then(c=>{
      if(!live)throw Error('wallet-failed')
      return pair(c,onPair,()=>live)
    })
    const deadline=new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(Error('wallet-failed')),9000)
    })
    const approve=await Promise.race([ready,deadline]).finally(()=>{live=false;clearTimeout(timer)})
    session=await approve()
    client=await clientReady
  } catch(err) { throw failure(err) }
  finally { busy=false }

  const address=account(session)
  if (!address) throw Error('wrong-network')
  const {topic}=session
  let active=true
  const changed=(e:{topic:string})=>{
    if (e.topic===topic && active) {detach();onChange()}
  }
  const event=(e:{topic:string;params:{event:{name:string}}})=>{
    if (['accountsChanged','chainChanged'].includes(e.params.event.name)) changed(e)
  }
  const updates=['session_delete','session_expire','session_update'] as const
  const detach=()=>{
    active=false
    for (const name of updates) client.off(name,changed)
    client.off('session_event',event)
    if (detachPrevious===detach) detachPrevious=undefined
  }
  detachPrevious?.()
  detachPrevious=detach
  for (const name of updates) client.on(name,changed)
  client.on('session_event',event)

  return {
    address,
    async disconnect() {
      if (!active) return
      detach()
      try { await client.disconnect({topic,reason:{code:6000,message:'User disconnected'}}) }
      catch(err) { throw failure(err) }
    },
    async send(tx,onSent) {
      if (busy) throw Error('wallet-busy')
      const {to,data,gas,gasPrice}=tx
      if (!to || !addressOf(to) || typeof data!=='string' || !validMobileCall(to,data) ||
          typeof gas!=='bigint' || gas<21000n || typeof gasPrice!=='bigint' || gasPrice<=0n ||
          ('value' in tx && ![0n,0,'0x0'].includes(tx.value as bigint|number|string))) throw Error('invalid-transaction')
      if (gas*gasPrice>feeLimit) throw Error('fee-limit')
      let current:Address|undefined
      try { current=account(client.session.get(topic)) } catch { throw Error('account-changed') }
      if (!active || current!==address) throw Error('account-changed')
      // The smart wallet estimates its own outer transaction. Users review the final fee there.
      const call={from:address,to,data,value:'0x0',gasPrice:'0x'+gasPrice.toString(16)}
      const sent=(e:{topic:string;chainId:string;request:{method:string}})=>{
        if (e.topic!==topic || e.chainId!==chain || e.request.method!==method) return
        client.off('session_request_sent',sent)
        onSent()
      }
      busy=true
      client.on('session_request_sent',sent)
      try {
        const hash=await client.request({topic,chainId:chain,request:{method,params:[call]}})
        if (!validHash(hash)) throw Error('pending-confirmation')
        return hash
      } catch(err) { throw failure(err,true) }
      finally { busy=false;client.off('session_request_sent',sent) }
    },
  }
}
