import type { D1Database } from '@cloudflare/workers-types'

export type Guard = {
  DB: D1Database
  DEVICE_SECRET: string
  GAME_ORIGIN: string
  RELEASE_ID: string
}

export const dayKey = (now: number) => Math.floor((now+7*3600000)/86400000)
const valid = (x: unknown): x is number => typeof x==='number' && Number.isSafeInteger(x) && x>=0

const enc = new TextEncoder()
const hex = (b:ArrayBuffer) => Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')
const fromHex = (x:string) => Uint8Array.from(x.match(/../g)!,v=>parseInt(v,16))

// All isolates verify the same first-party anonymous cookie. A missing cookie
// still consumes the edge-supplied network quota. Never trust a forwarded chain.
export async function identify(request:Request, secret:string, now:number){
  const ip=request.headers.get('CF-Connecting-IP')
  if (!ip || !/^[a-f0-9:.]{2,45}$/i.test(ip) || !secret || secret.length<32) throw Error('identity')
  const date=dayKey(now)
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
  const mac=async (s:string)=>hex(await crypto.subtle.sign('HMAC',key,enc.encode(s)))
  const value=request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-ld=([a-f0-9]{32})\.(\d{4,7})\.([a-f0-9]{64})(?:;|$)/)
  let id='', cookie=''
  if(value && Number(value[2])===date && await crypto.subtle.verify('HMAC',key,fromHex(value[3]),enc.encode('device:'+value[1]+':'+date))) id=value[1]
  if(!id){
    id=crypto.randomUUID().replaceAll('-','')
    const signature=await mac('device:'+id+':'+date)
    cookie='__Host-ld='+id+'.'+date+'.'+signature+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400'
  }
  return {cookie,peer:'ip:'+(await mac('peer:'+date+':'+ip)).slice(0,40),device:'device:'+id}
}

export const allowance = { peer:240, device:45, peerSpend:24, deviceSpend:5 } as const
// Different isolates can complete the first batch in a different order than
// their request timestamps. Older arrivals consume the existing window. Only
// a full minute forward can reset its counters, including after clock rollback.
export const consume = `INSERT INTO throttle(bucket,start,hits,expensive) VALUES (?1,?2,1,?3)
 ON CONFLICT(bucket) DO UPDATE SET
   start=CASE WHEN start<=?2-60000 THEN ?2 ELSE start END,
   hits=CASE WHEN start<=?2-60000 THEN 1 ELSE hits+1 END,
   expensive=CASE WHEN start<=?2-60000 THEN ?3 ELSE expensive+?3 END
 WHERE start<=?2-60000 OR (hits<?4 AND expensive+?3<=?5)
 RETURNING hits`
export const policySQL = `SELECT paused,credit_limit,gas_limit_gwei,
 coalesce(sessions,0) AS sessions,coalesce(errors,0) AS errors,coalesce(credits,0) AS credits,
 coalesce(gas_gwei,0) AS gas_gwei FROM policy LEFT JOIN usage ON day=?1 WHERE id=1`

type State={paused:number;credit_limit:number;gas_limit_gwei:number;sessions:number;errors:number;credits:number;gas_gwei:number}
export async function admit(db: D1Database, id:{peer:string;device:string}, now:number, paid:boolean){
  const charge=(bucket:string,limit:number,max:number)=>db.prepare(consume).bind(bucket,now,Number(paid),limit,max)
  const tasks=[
    charge(id.peer,allowance.peer,allowance.peerSpend),charge(id.device,allowance.device,allowance.deviceSpend),
    db.prepare(policySQL).bind(dayKey(now)),
  ]
  // Retire old identifiers on normal traffic. No scheduler or raw IP log.
  if (crypto.getRandomValues(new Uint8Array(1))[0]<5)
    tasks.push(db.prepare('DELETE FROM throttle WHERE bucket IN (SELECT bucket FROM throttle WHERE start<? LIMIT 128)').bind(now-86400000))
  const [peer,device,policy]=await db.batch(tasks)
  if(!peer.success||!device.success||!policy.success)throw Error('meter')
  if(!peer.results.length||!device.results.length)return null
  const state=policy.results[0] as State | undefined
  if(!state || ![0,1].includes(state.paused) || ![state.credit_limit,state.gas_limit_gwei,state.credits,state.gas_gwei,state.sessions,state.errors].every(valid))throw Error('policy')
  return state
}

export async function count(db:D1Database,now:number,kind:'start'|'error'){
  const result=await db.prepare(`INSERT INTO usage(day,sessions,errors) VALUES(?1,?2,?3)
    ON CONFLICT(day) DO UPDATE SET sessions=sessions+?2,errors=errors+?3`).bind(dayKey(now),Number(kind==='start'),Number(kind==='error')).run()
  if(!result.success)throw Error('counter')
}

// Only a validated server quote may enter this function. In one serializable
// batch the trigger checks both balances and the switch, takes a unique hold,
// and charges the full maximum. A lost acknowledgement must not cause a retry.
export async function reserve(db:D1Database,now:number,ref:string,credits:number,gasGwei:number){
  const day=dayKey(now)
  if(!/^[a-f0-9]{64}$/.test(ref)||!valid(credits)||!valid(gasGwei)||!(credits+gasGwei))return false
  try{
    const result=await db.batch<{ref:string}>([
      db.prepare('INSERT OR IGNORE INTO usage(day) VALUES(?)').bind(day),
      db.prepare('INSERT INTO holds(ref,day,credits,gas_gwei) VALUES(?,?,?,?) RETURNING ref').bind(ref,day,credits,gasGwei)
    ])
    // D1 reports trigger writes in changes. Local SQLite excludes them.
    return result.length===2&&result.every(item=>item.success)&&result[1].results.length===1&&result[1].results[0].ref===ref
  }catch{return false}
}
