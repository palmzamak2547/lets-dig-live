import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHash,randomBytes } from 'node:crypto'
import { privateKeyToAccount } from 'viem/accounts'
import type { D1Database } from '@cloudflare/workers-types'
import { admit, allowance, count, dayKey, identify, reserve, type Guard } from '../server/edge/guard.ts'
import { handle, recipe } from '../server/edge/worker.ts'
import { ChainClient, NETWORK } from '../src/chain/index.ts'
import { DAILY_CAP } from '../src/chain/protocol.ts'
import { phrase, recording, verifiedSong } from '../src/chain/song.ts'
import { assetHeaders } from '../server/edge/headers.ts'
import { checkForSecrets } from '../scripts/launch/secrets.ts'

const now=Date.parse('2026-12-14T16:59:59.500Z')
const origin='https://game.example'
const hint='192.0.2.20'
const code=(s:string)=>createHash('sha256').update(s).digest('hex')
const fixture=()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync('server/edge/schema.sql','utf8'))
  const prepare=(query:string)=>({
    bind:(...values:(number|string)[])=>({run:()=>{
      const stmt=sql.prepare(query)
      const bound=Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))
      const args=/\?\d/.test(query)?[bound]:values
      const results=stmt.all(...args as [Record<string,number|string>])
      const meta=sql.prepare('SELECT changes() AS changes').get()
      return {success:true,results,meta}
    }})
  })
  const db={prepare,batch:async(tasks:{run:()=>unknown}[])=>{
    sql.exec('BEGIN IMMEDIATE')
    try{const result=tasks.map(t=>t.run());sql.exec('COMMIT');return result}
    catch(err){sql.exec('ROLLBACK');throw err}
  }} as unknown as D1Database
  const env:Guard={DB:db,DEVICE_SECRET:randomBytes(32).toString('hex'),GAME_ORIGIN:origin,RELEASE_ID:'abc'}
  return {sql,env,db}
}
function req(path:string,data?:unknown,headers:Record<string,string>={},method=data===undefined?'GET':'POST'){
  return new Request(origin+path,{method,headers:{'cf-connecting-ip':hint,'content-type':'application/json',origin,...headers},
    body:data===undefined?undefined:JSON.stringify(data)})
}
const dna={version:2,seed:10,form:1,grade:2,alloy:[10,6,...Array(10).fill(0)]}
const birth={lang:'th',dna}
test('Mainnet is a separate same-origin read, outside the Testnet relay and spend ledger',async t=>{
  const {env,sql}=fixture()
  t.after(()=>sql.close())
  const path='/api/chain/mainnet?song=mainnet'
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>{ calls++;throw Error('no network') })
  assert.equal((await handle(req(path,{}),env,now)).status,405)
  assert.equal((await handle(req(path,undefined,{origin:'https://other.example'}),env,now)).status,403)
  for(const suffix of ['&song=mainnet','&to=0x01','&method=eth_sendRawTransaction','&block=1','-u']){
    assert.equal((await handle(req(path+suffix),env,now)).status,400)
  }
  assert.equal(calls,0)
  assert.deepEqual(await (await handle(req(path),env,now)).json(),{status:'offline'})
  assert.equal(calls,1)
  assert.equal(sql.prepare('SELECT ref FROM holds').get(),undefined)
})
test('Hall block reads have a fixed RPC, no signer and no receipt or spending side effects',async t=>{
  const {env,sql}=fixture()
  t.after(()=>sql.close())
  let network=NETWORK, height='0x123', invalid=false, digest=recording.digest
  const methods:string[]=[]
  t.mock.method(globalThis,'fetch',async(url:string,options:RequestInit)=>{
    assert.equal(url,'https://rpc-testnet.bitkubchain.io')
    assert.equal(options.redirect,'error')
    const {method,params,id}=JSON.parse(String(options.body))
    if(method==='eth_getBlockByNumber')assert.deepEqual(params,[height,false])
    else if(method==='eth_call')assert.deepEqual(params,[{to:'0x0000000000000000000000000000000000000002',data:recording.hash},'latest'])
    else assert.deepEqual(params,[])
    methods.push(method)
    const result=method==='eth_chainId'?'0x'+network.toString(16):
      method==='eth_getBlockByNumber'?{number:height,hash:recording.hash}:method==='eth_call'?digest:height
    return Response.json({jsonrpc:'2.0',id:invalid?99:id,result})
  })
  const path='/api/chain/head'
  for (const query of ['?song=00999999','?song=-2','?song=10000000&song=10000000','?song=37393428&to=x'])
    assert.equal((await handle(req(path+query),env,now)).status,400)
  assert.equal((await handle(req(path+'?block=1'),env,now)).status,400)
  assert.equal((await handle(req(path,{}),env,now)).status,405)
  assert.equal((await handle(req(path,undefined,{origin:'https://other.example'}),env,now)).status,403)
  const client=new ChainClient(undefined,undefined,async key=>handle(req(String(key)),env,now))
  await client.refresh()
  assert.deepEqual(methods,[])
  await client.openHall()
  assert.deepEqual(methods,['eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_call'])
  assert.equal(client.state.observedBlock,291)
  assert.deepEqual(client.state.song,{...recording,block:291})
  assert.equal(client.state.status,'disabled')
  assert.equal(client.state.lastEtch,undefined)
  assert.equal(client.state.hall,undefined)
  digest='0x'+'0'.repeat(64)
  await client.openHall()
  assert.equal(client.state.song,undefined)
  assert.equal(client.state.observedBlock,291)
  methods.length=0
  network=96
  await client.openHall()
  assert.equal(client.state.observedBlock,undefined)
  assert.deepEqual(methods,['eth_chainId'])
  assert.equal(client.state.song,recording)
  network=NETWORK
  height='0x'+recording.block.toString(16)
  digest=recording.digest
  await client.openHall(recording.block)
  assert.equal(client.state.observedBlock,recording.block)
  assert.deepEqual(client.state.song,recording)
  await client.openHall(recording.block+1)
  assert.equal(client.state.observedBlock,undefined)
  assert.equal(client.state.song,recording)
  for (height of ['0x0','0x01','0x20000000000000','<script>']){
    assert.deepEqual(await (await handle(req(path),env,now)).json(),{status:'offline'})
  }
  invalid=true
  assert.deepEqual(await (await handle(req(path),env,now)).json(),{status:'offline'})
  assert.equal(sql.prepare('SELECT ref FROM holds').get(),undefined)
  client.stop()
})
test('shared block links still play alongside a deployed Hall, without replacing its data',async t=>{
  const hall={picks:[],dives:[],firsts:[],markers:[],totalPicks:0,totalDives:0,totalFirsts:0,totalMarkers:0,
    page:0,pages:1,block:recording.block+20,readAt:now,supply:{day:1,cap:DAILY_CAP,remaining:5}}
  const heads:string[]=[]
  let offline=false
  const memory=new Map<string,string>()
  const methods:string[]=[]
  const client=new ChainClient(undefined,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},async (key,init)=>{
    methods.push(init?.method??'')
    if(offline)throw Error('offline')
    if(String(key).startsWith('/api/chain/hall?'))
      return Response.json({status:'online',contract:'0x'+'ab'.repeat(20),hall})
    heads.push(String(key))
    return Response.json({network:NETWORK,...recording})
  })
  t.after(()=>client.stop())
  await client.openHall()
  assert.equal(client.state.hall?.block,hall.block)
  assert.equal(client.state.song,undefined)
  assert.deepEqual(heads,[])
  await client.openHall(recording.block)
  assert.deepEqual(client.state.song,recording)
  assert.equal(client.state.observedBlock,recording.block)
  assert.equal(client.state.hall?.block,hall.block)
  await client.openHall('live')
  assert.deepEqual(heads,['/api/chain/head?song='+recording.block,'/api/chain/head'])
  assert.equal(client.state.status,'online')
  assert.equal(client.state.lastEtch,undefined)
  offline=true
  await client.openHall(recording.block)
  assert.deepEqual(client.state.song,recording)
  assert.equal(client.state.observedBlock,undefined)
  assert.equal(client.state.hall?.cached,true)
  await client.openHall()
  assert.equal(client.state.song,undefined)
  assert.equal(client.state.hall?.block,hall.block)
  assert.ok(methods.every(m=>m==='GET'))
})
test('Block melody can be reproduced offline without trusting a supplied digest',async()=>{
  const proof={network:NETWORK,...recording}
  assert.deepEqual(await verifiedSong(proof),recording)
  assert.deepEqual(phrase(recording),[1,2,0,4])
  for(const change of [{hash:'0x'+'0'.repeat(64)},{network:96},{digest:'invalid'},{block:1.1},{block:-1}])
    assert.equal(await verifiedSong({...proof,...change}),undefined)
  const client=new ChainClient(undefined,undefined,async()=>{throw Error('Offline')})
  await client.openHall()
  assert.equal(client.state.observedBlock,undefined)
  assert.equal(client.state.song,recording)
  assert.equal(client.state.status,'offline')
  client.stop()
})
test('real SQL atomically charges the server quote once across connections and caps close at Bangkok midnight', async t=>{
  const {db,sql}=fixture()
  t.after(()=>sql.close())
  assert.equal(await reserve(db,now,code('not-started'),1,0),false)
  sql.exec('UPDATE policy SET paused=0,credit_limit=12,gas_limit_gwei=100')
  const holds=await Promise.all(Array.from({length:20},(_,i)=>reserve(db,now,code('quote'+i),3,25)))
  assert.equal(holds.filter(Boolean).length,4)
  assert.equal(await reserve(db,now,code('exceeds-credits'),1,0),false)
  assert.equal(await reserve(db,now,code('exceeds-gas'),0,1),false)
  assert.equal(await reserve(db,now,code('negative'),-1,1),false)
  assert.equal(dayKey(now+500),dayKey(now)+1)
  assert.equal(await reserve(db,now+500,code('quote0'),3,25),false)
  assert.equal(await reserve(db,now+500,code('new-day'),3,25),true)
  sql.exec('UPDATE policy SET paused=1')
  assert.equal(await reserve(db,now+500,code('stopped'),1,2),false)
  assert.deepEqual(sql.prepare('SELECT credits,gas_gwei FROM usage ORDER BY day').all().map(x=>[x.credits,x.gas_gwei]),[[12,100],[3,25]])
  sql.exec('DELETE FROM policy')
  assert.equal(await reserve(db,now+500,code('absent-policy'),1,2),false)
  sql.exec('DROP TABLE usage')
  assert.equal(await reserve(db,now+500,code('no-journal'),1,2),false)
})

test('a changed limit or exhausted category cannot spend the other category twice',async t=>{
  const {db,sql}=fixture()
  t.after(()=>sql.close())
  sql.exec('UPDATE policy SET paused=0,credit_limit=0,gas_limit_gwei=30')
  assert.equal(await reserve(db,now,code('a'),1,1),false)
  assert.equal(await reserve(db,now,code('b'),0,30),true)
  assert.equal(await reserve(db,now,code('b'),0,30),false)
  sql.exec('UPDATE policy SET credit_limit=4')
  assert.equal(await reserve(db,now,code('c'),4,0),true)
  await count(db,now,'start')
  await count(db,now,'error')
  assert.deepEqual(Object.values(sql.prepare('SELECT sessions,errors,credits,gas_gwei FROM usage').get()!),[1,1,4,30])
})

test('all API lanes share limits by network and device, including health, cookie resets and clock rollback',async t=>{
  const {db,env,sql}=fixture()
  t.after(()=>sql.close())
  const id=await identify(req('/healthz'),env.DEVICE_SECRET,now)
  const cookie=id.cookie.split(';')[0]
  assert.match(id.cookie,/Path=\/; Secure; HttpOnly; SameSite=Strict/)
  const second=await identify(req('/healthz',undefined,{cookie,'cf-connecting-ip':'192.0.2.21'}),env.DEVICE_SECRET,now)
  assert.equal(second.device,id.device)
  assert.notEqual(second.peer,id.peer)
  assert.notEqual((await identify(req('/healthz',undefined,{cookie:cookie+'0'}),env.DEVICE_SECRET,now)).device,id.device)
  assert.notEqual((await identify(req('/healthz',undefined,{cookie}),env.DEVICE_SECRET,now+500)).device,id.device)
  for(let i=0;i<allowance.device;i++)assert.ok(await admit(db,id,now,false))
  assert.equal(await admit(db,second,now,false),null)
  assert.equal(await admit(db,id,now-1,false),null)
  // The delayed request still counts against its network even though the device was full.
  const peerHits=()=>sql.prepare('SELECT hits FROM throttle WHERE bucket=?').get(id.peer)?.hits
  assert.equal(peerHits(),allowance.device+1)
  for(let i=allowance.device+2;i<=allowance.peer;i++)
    assert.ok(await admit(db,{...id,device:'device-'+i},now,false))
  assert.equal(peerHits(),allowance.peer)
  assert.equal(await admit(db,{...id,device:'new'},now,false),null)
  assert.equal(peerHits(),allowance.peer)
  assert.ok(await admit(db,id,now+60000,true))
  assert.equal(sql.prepare('SELECT bucket FROM throttle WHERE bucket LIKE ?').get('%'+hint+'%'),undefined)
})
test('out-of-order arrivals still consume the same quota without resetting a shared window',async t=>{
  const {db,sql}=fixture()
  t.after(()=>sql.close())
  const peer='network-group'
  const arrivals=Array.from({length:20},(_,i)=>({peer,device:'device-'+i}))
  // A slow first query can be serialized after a later request in another isolate.
  for(const offset of [370,10,690]){
    for(const item of arrivals)assert.ok(await admit(db,item,now+offset,false))
  }
  const state=()=>sql.prepare('SELECT start,hits,expensive FROM throttle WHERE bucket=?').get(peer)
  assert.deepEqual(Object.values(state()!),[now+370,60,0])
  for(let i=0;i<allowance.peerSpend;i++)assert.ok(await admit(db,arrivals[i%20],now+2,true))
  assert.equal(await admit(db,arrivals[12],now+1,true),null)
  assert.deepEqual(Object.values(state()!),[now+370,84,24])
  assert.ok(await admit(db,arrivals[12],now+60370,true))
  assert.deepEqual(Object.values(state()!),[now+60370,1,1])
})
test('production server rejects off-origin callers, client statistics, invalid recipes and nonlocal routing',async t=>{
  const {env,sql}=fixture()
  t.after(()=>sql.close())
  const hall='/api/chain/hall'
  const post='/api/audio/birth'
  const rows:[string,unknown,Record<string,string>,number][]=[
    ['/api/session',{kind:'start',payload:'extra'},{},400],
    ['/api/session',{kind:'start'},{'origin':'https://x.example'},403],
    [hall,undefined,{'sec-fetch-site':'cross-site'},403],
    [hall,undefined,{referer:'https://game.example.invalid/'},403],
    [hall+'?test=yes',undefined,{},400],[hall+'?page=1&page=2',undefined,{},400],
    [hall+'?inspect=bad',undefined,{},400],[hall+'?check=0',undefined,{},400],
    [hall+'?page=0&check=&anchor=0&inspect=',undefined,{},200],
    ['/ops/',undefined,{},404],['/api/agent/session',{}, {},404],['/api/local-voice/play',{}, {},404],
    [post,{...birth,prompt:'user text'},{},400],[post,{...birth,dna:{...dna,grade:7}},{},400],
    [post,{lang:'th',dna:{...dna,power:9}},{},400],[post,birth,{'content-type':'text/plain'},415],
    [post,{text:'x'.repeat(1100)},{},413],[post,birth,{'content-length':'2049'},413],
    ['/api/audio/echo',{kind:'haul',lang:'th',coins:5000},{},400],
    ['/api/chain/relay',{guest:'any',to:'any',contract:'any'},{},400],
    ['/api/chain/relay',{kind:'land',floor:34,rare:50},{},400],
  ]
  for(const [path,body,headers,status] of rows)assert.equal((await handle(req(path,body,headers),env,now)).status,status,path)
  const noOrigin=req(post,birth)
  noOrigin.headers.delete('origin')
  assert.equal((await handle(noOrigin,env,now)).status,403)
  assert.equal(recipe({lang:'th',dna:{...dna,alloy:[16]}}),undefined)
  assert.ok(recipe(birth))
  assert.equal(sql.prepare('SELECT ref FROM holds').get(),undefined)
})
test('on a capped deployment the game receives honest fallbacks, no ad hoc provider or signer calls',async t=>{
  const {env,sql}=fixture()
  t.after(()=>sql.close())
  const audio='/api/audio/birth'
  const first=await handle(req(audio,birth),env,now)
  assert.deepEqual(await first.json(),{fallback:true,reason:'paused'})
  const cookie=first.headers.get('set-cookie')!.split(';')[0]
  const send=async(path:string,payload?:unknown)=>handle(req(path,payload,{cookie}),env,now)
  sql.exec('UPDATE policy SET paused=0')
  assert.deepEqual(await (await send(audio,birth)).json(),{fallback:true,reason:'daily-cap'})
  assert.deepEqual(await (await send('/api/audio/status')).json(),{enabled:false})
  assert.deepEqual(await (await send('/api/chain/hall')).json(),{status:'disabled',reason:'reserve'})
  assert.deepEqual(await (await send('/api/chain/relay',{kind:'availability'})).json(),{status:'retry',reason:'reserve'})
  assert.equal((await send('/api/session',{kind:'start'})).status,204)
  assert.equal((await send('/api/session',{kind:'error'})).status,204)
  const health=await send('/healthz')
  assert.match(health.headers.get('content-security-policy')!,/default-src 'none'/)
  const counts=await health.json()
  assert.deepEqual([counts.sessions,counts.errors,counts.credits,counts.gasGwei],[1,1,0,0])
  assert.equal(counts.network,25925)
  for(let i=3;i<allowance.deviceSpend;i++)assert.equal((await send(audio,birth)).status,200)
  assert.equal((await send(audio,birth)).status,429)
  assert.equal((await send('/api/chain/hall')).status,200)
  sql.exec('DROP TABLE policy')
  assert.equal((await send('/healthz')).status,503)
  assert.deepEqual(await (await send('/api/chain/hall')).json(),{status:'offline',reason:'network'})
  assert.equal((await (await send(audio,birth)).json()).fallback,true)
})
test('a synthetic key and its derived address fail the build gate without disclosing their contents',()=>{
  const key=('0x'+randomBytes(32).toString('hex')) as `0x${string}`
  const audio=randomBytes(35).toString('hex')
  const guard=checkForSecrets({key,audio})
  const addr=privateKeyToAccount(key).address
  for(const needle of [key,key.slice(2).toUpperCase(),audio,Buffer.from(audio).toString('base64'),addr.toLowerCase(),addr.slice(2)]){
    assert.throws(()=>guard.check('data='+needle,'sample'),{message:'Private reference in sample'})
  }
  guard.check('testnet 25925','ok')
  assert.equal(guard.total(),1)
  const rules=assetHeaders(['/mark.0123456789abcdef.svg','/index.html'])
  assert.match(rules,/max-age=31536000, immutable/)
  assert.match(rules,/no-store/)
  assert.doesNotMatch(rules,/script-src [^;]*(?:'unsafe-inline'|'unsafe-eval')/)
})
