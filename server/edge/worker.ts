import { mainQuery, mainSong } from '../chain/mainnet.ts'
import { chainHead, songQuery } from '../chain/rpc.ts'
import { MAX_CHECKS, NETWORK } from '../../src/chain/protocol.ts'
import { admit, count, dayKey, identify, type Guard } from './guard.ts'
import { fixed } from './headers.ts'
import { seek, type MediaAssets } from './media.ts'
import { seekable } from '../../src/audio/paths.ts'
import { SIGNATURE_CREDITS, signature, signatureClip, signatureDNA } from './signature.ts'
import { etchReady, hallReady, readEtchHall, relayEtch, type EtchEnv } from './etch.ts'

type Environment = Guard & EtchEnv & MediaAssets & {ELEVENLABS_API_KEY?:string}

const routes = new Map([
  ['/healthz','health'], ['/api/session','sessions'], ['/api/audio/status','audio'],
  ['/api/agent/status','agent'], ['/api/chain/head','head'], ['/api/chain/mainnet','mainnet'], ['/api/chain/hall','hall'], ['/api/chain/relay','relay'],
  ['/api/audio/birth','birth'], ['/api/audio/echo','echo'], ['/api/audio/replay','replay']
])

function fromGame(req:Request,url:URL,origin:string){
  if (!origin || url.origin!==origin || url.protocol!=='https:') return false
  const source=req.headers.get('origin'), site=req.headers.get('sec-fetch-site')
  if(source!==null&&source!==origin)return false
  if(site!==null && site!=='same-origin' && !(site==='none'&&url.pathname==='/healthz'&&req.method==='GET'))return false
  if(req.method==='POST')return source===origin
  const ref=req.headers.get('referer')
  if(ref && !ref.startsWith(origin+'/'))return false
  return source===origin || site==='same-origin' || !!ref || url.pathname==='/healthz'
}

const integer=(v:string)=>/^(?:0|[1-9]\d{0,15})$/.test(v)&&Number.isSafeInteger(Number(v))
export function hallQuery(q:URLSearchParams){
  const names=new Set(['page','anchor','inspect','check'])
  for(const [name,value] of q){
    if(!names.delete(name))return false
    if(name==='page'||name==='anchor'){if(!integer(value))return false;continue}
    if(!value)continue
    const parts=value.split(',')
    if(parts.length>MAX_CHECKS || parts.some(item=>name==='inspect'?!/^0x[a-f0-9]{64}$/i.test(item):!integer(item)||item==='0'))return false
  }
  return true
}

function exact(obj:unknown,keys:string[]):obj is Record<string,unknown>{
  return !!obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))
}
export const recipe=signatureDNA

async function bounded(req: Request,max:number){
  const reader=req.body?.getReader()
  if(!reader)return
  const bytes=new Uint8Array(max)
  let size=0
  try {
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      if(value.byteLength>max-size){void reader.cancel().catch(()=>{});return null}
      bytes.set(value,size)
      size+=value.byteLength
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size))) as unknown
  }catch{return}
  finally{reader.releaseLock()}
}

/** Changing a number alone must never let a browser turn on a signer. */
export async function handle(req:Request,env:Environment,now=Date.now()){
  const url=new URL(req.url)
  const digest=url.pathname.match(/^\/api\/audio\/clip\/([a-f0-9]{64})\.mp3$/)?.[1]
  const route=digest?'clip':seekable(url.pathname)?'seek':routes.get(url.pathname)
  const headers=new Headers({...fixed,'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'})
  const answer=(code:number,data?:object)=>new Response(code===204||req.method==='HEAD'?null:JSON.stringify(data??{ok:false}),{status:code,headers})
  if(!route)return answer(404)
  if(!fromGame(req,url,env.GAME_ORIGIN))return answer(403)
  try{
    const id=await identify(req,env.DEVICE_SECRET,now)
    if(id.cookie)headers.set('Set-Cookie',id.cookie)
    const costly=route==='relay'||route==='birth'||route==='echo'
    const mode=await admit(env.DB,id,now,costly)
    if(!mode){
      headers.set('Retry-After','60')
      return answer(429,{reason:'rate',fallback:true,status:route==='relay'?'retry':'offline'})
    }
    if(route==='seek'){
      const audio=await seek(req,env)
      if(id.cookie)audio.headers.set('Set-Cookie',id.cookie)
      return audio
    }
    const post=costly||route==='sessions'||route==='replay'
    if(post?req.method!=='POST':!(req.method==='GET'||req.method==='HEAD'))return answer(405)
    if(url.search.length>1450 || (route==='hall'?!hallQuery(url.searchParams):route==='mainnet'?!mainQuery(url.searchParams):route==='head'?!songQuery(url.searchParams):!!url.search))return answer(400)
    const canGenerate=!mode.paused && mode.credit_limit-mode.credits>=SIGNATURE_CREDITS && !!env.ELEVENLABS_API_KEY
    const canEtch=!mode.paused && mode.gas_limit_gwei>mode.gas_gwei && etchReady(env)
    if(route==='health')return answer(200,{
      ok:true,network:NETWORK,id:env.RELEASE_ID,day:dayKey(now),paused:!!mode.paused,
      sessions:mode.sessions,errors:mode.errors,credits:mode.credits,gasGwei:mode.gas_gwei,
      creditLimit:mode.credit_limit,gasLimitGwei:mode.gas_limit_gwei,
      audio:canGenerate?'available':'recorded',etching:canEtch?'provisioned':'queued'
    })
    if(route==='mainnet'){
      const cache=(globalThis.caches as (CacheStorage & {default?:Cache})|undefined)?.default
      return answer(200,await mainSong(url.searchParams.get('song')!,cache))
    }
    if(route==='head')return answer(200,await chainHead(url.searchParams))
    if(route==='hall'){
      if(!hallReady(env))return answer(200,{status:'disabled',reason:'reserve'})
      const hall=await readEtchHall(env,url.searchParams)
      return answer(200,!canEtch&&hall.status==='online'?{...hall,status:'disabled',reason:'daily-gas'}:hall)
    }
    if(route==='audio')return answer(200,{enabled:canGenerate})
    if(digest){
      const clip=await signatureClip(env.DB,digest)
      if(!clip)return answer(404)
      headers.set('Cache-Control','private, max-age=31536000, immutable')
      headers.set('Content-Type','audio/mpeg')
      headers.set('Content-Length',String(clip.byteLength))
      return new Response(req.method==='HEAD'?null:clip,{headers})
    }
    if(route==='agent')return answer(200,{enabled:false,seconds:0})
    if(!/^application\/json(?:\s*;\s*charset=UTF-8)?$/i.test(req.headers.get('content-type')??'') ||
        req.headers.has('content-encoding'))return answer(415)
    const limit=route==='sessions'?64:route==='relay'?2048:1024
    if(Number(req.headers.get('content-length'))>limit)return answer(413)
    const data=await bounded(req,limit)
    if(data===null)return answer(413)
    if(route==='sessions'){
      if(!exact(data,['kind'])||(data.kind!=='start'&&data.kind!=='error'))return answer(400)
      await count(env.DB,now,data.kind)
      return answer(204)
    }
    if(route==='relay'){
      if(exact(data,['kind'])&&data.kind==='availability')
        return answer(200,canEtch?{status:'available'}:{status:'retry',reason:'reserve'})
      if(!canEtch)return answer(400,{status:'rejected',reason:'invalid'})
      const result=await relayEtch(env,data)
      return answer(result.status==='rejected'?400:200,result)
    }
    if(route==='echo'){
      // Only predefined local cues. Never post a player's stats to a provider.
      if(!exact(data,['lang','kind'])||(data.lang!=='th'&&data.lang!=='en')||
          (data.kind!=='haul'&&data.kind!=='memory'))return answer(400)
      return answer(200,{fallback:true,reason:'recorded'})
    }
    if(!recipe(data))return answer(400)
    if(route==='replay')return answer(200,await signature(env.DB,now,data,true))
    if(!canGenerate)return answer(200,{fallback:true,reason:mode.paused?'paused':'daily-cap'})
    const result=await signature(env.DB,Date.now(),data,false,env.ELEVENLABS_API_KEY)
    return answer(result.reason==='invalid'?400:200,result)
  }catch{
    if(route==='health')return answer(503,{ok:false})
    if(route==='seek')return answer(503)
    if(route==='hall'||route==='relay')return answer(200,{status:route==='relay'?'retry':'offline',reason:'network'})
    return answer(200,{enabled:false,fallback:true,reason:'unavailable'})
  }
}

export default {
  async fetch(request:Request, env:Environment){
    const t=Date.now()
    const response=await handle(request,env,t)
    const path=new URL(request.url).pathname
    const route=routes.get(path)??(seekable(path)?'seek':'unknown')
    console.log(JSON.stringify({event:'http',route,status:response.status,elapsedMs:Date.now()-t}))
    return response
  }
}
