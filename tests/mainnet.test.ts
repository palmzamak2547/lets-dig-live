import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mainSong,readSlot } from '../server/chain/mainnet.ts'
import { mainReader } from '../server/chain/rpc.ts'
import { mainKey, mainRecording, mainTarget, scanBonus, usdt, verifyMain, type MainSong } from '../src/chain/main-song.ts'
import { keys, phrase } from '../src/chain/song.ts'
import { ChainClient } from '../src/chain/index.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { capture, resume } from '../src/storage/run.ts'

const key='k37888936-s481659466-u'
const duet:MainSong=mainRecording
const clockBytes=Buffer.alloc(40)
clockBytes.writeBigUInt64LE(BigInt(duet.solana!.slot))
const clock={context:{slot:duet.solana!.slot},value:{owner:'Sysvar1111111111111111111111111111111111111',
  executable:false,space:40,data:[clockBytes.toString('base64'),'base64']}}
test('public replay binds both chains and the exact USDT event to the four notes',async()=>{
  assert.equal(mainKey(duet),key)
  assert.deepEqual(await verifyMain(duet,key),duet)
  assert.deepEqual(phrase(duet).map(n=>keys.indexOf(n)+1),[2,4,1,3])
  for(const change of [{network:25925},{hash:mainRecording.digest},{digest:mainRecording.hash},
    {solana:{...duet.solana,slot:481659467}},{transfer:{...duet.transfer,units:'0'}},
    {transfer:{...duet.transfer,units:'1234'}},{transfer:undefined},{solana:null}])
    assert.equal(await verifyMain({...duet,...change},key),undefined)
  for(const id of ['live','37888936','k037888936','k37888936-s0481659466','k37888936-u-s481659466','mainnet&url=a','k37888936-u-u'])
    assert.equal(mainTarget(id),undefined)
  assert.equal(await verifyMain(duet,'k37888936'),undefined)
})
test('Mainnet sends only fixed reads, rejects wrong chains and never replaces a missing pinned input',async t=>{
  const methods:string[]=[]
  let chain='0x6545',missing=true,wrongDigest=false
  const topic='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
  const addr='0x'+'0'.repeat(24)+'a'.repeat(40)
  const event={address:usdt.toLowerCase(),topics:[topic,addr,addr],data:'0x'+'44cecd5'.padStart(64,'0'),
    transactionHash:duet.transfer!.tx,logIndex:'0x1',blockNumber:'0x'+(duet.block-100).toString(16),removed:false}
  const tag='0x'+duet.block.toString(16)
  t.mock.method(globalThis,'fetch',async(url:string,options:RequestInit)=>{
    assert.equal(options.redirect,'error')
    const {id,method,params}=JSON.parse(String(options.body))
    methods.push(method)
    let result
    if(url==='https://api.mainnet.solana.com'||url==='https://solana-rpc.publicnode.com'){
      if(missing)throw Error('offline')
      result=method==='getGenesisHash'?'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d':
        method==='getAccountInfo'?clock:{blockhash:duet.solana!.hash}
    }else{
      assert.equal(url,'https://rpc.bitkubchain.io')
      if(method==='eth_chainId')result=chain
      else if(method==='eth_blockNumber')result='0x'+(duet.block+16).toString(16)
      else if(method==='eth_getBlockByNumber'){
        assert.deepEqual(params,[tag,false]);result={number:tag,hash:duet.hash}
      }else if(method==='eth_getLogs'){
        assert.deepEqual(params,[{address:usdt,fromBlock:'0x'+(duet.block-4999).toString(16),toBlock:tag,topics:[topic]}])
        result=[event,{...event,logIndex:'0x2',topics:[topic,addr,'0x'+'0'.repeat(64)]},{...event,logIndex:'0x0',data:duet.digest}]
      }else{
        assert.equal(method,'eth_call')
        assert.equal(params[0].to,'0x0000000000000000000000000000000000000002')
        assert.equal(params[1],'latest')
        result=wrongDigest?duet.hash:'0x'+createHash('sha256').update(Buffer.from(params[0].data.slice(2),'hex')).digest('hex')
      }
    }
    return Response.json({id,jsonrpc:'2.0',result})
  })
  assert.throws(()=>mainReader(Date.now()+200)('eth_sendRawTransaction' as never))
  assert.deepEqual(await mainSong(key),{status:'offline'})
  assert.deepEqual(methods,['eth_chainId'])
  chain='0x60'
  assert.deepEqual(await mainSong('k37888936-s481659467-u'),{status:'offline'})
  const partial=await mainSong('mainnet')
  assert.deepEqual(partial,{...duet,slotSource:'reference'})
  missing=false;wrongDigest=true
  assert.deepEqual(await mainSong(key),{status:'offline'})
  wrongDigest=false
  assert.deepEqual(await mainSong(key),duet)
  const count=methods.length
  assert.deepEqual(await mainSong(key),{...duet,slotSource:'cache'})
  assert.equal(methods.length,count)
})
test('only exact finalized Solana slots enter edge cache and unknown slots have no offline substitute',async t=>{
  const entries=new Map<string,Response>()
  const store={match:async (key:string)=>entries.get(key)?.clone(),put:async(key:string,r:Response)=>{entries.set(key,r)}} as Cache
  const block=duet.solana!
  let calls=0,down=false
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    calls++
    if(down)throw Error('no transport')
    const {id}=JSON.parse(String(init.body))
    return Response.json({id,jsonrpc:'2.0',result:['5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',clock, {blockhash:block.hash}][id-1]})
  })
  assert.deepEqual(await readSlot(undefined,store),{solana:block})
  assert.equal(entries.size,2)
  down=true
  assert.deepEqual(await readSlot(block.slot,store),{solana:block,slotSource:'cache'})
  assert.deepEqual(await readSlot(undefined,store),{solana:block,slotSource:'cache'})
  assert.equal(calls,3)
  for(const k of entries.keys())entries.set(k,Response.json({...block,slot:block.slot+1,hash:'bad'}))
  assert.deepEqual(await readSlot(block.slot,store),{solana:block,slotSource:'reference'})
  assert.deepEqual(await readSlot(block.slot+1,store),{})
  assert.equal(await verifyMain({...duet,slotSource:'invalid'},key),undefined)
})
test('switching networks discards stale responses and never queues a Mainnet job',async t=>{
  let complete!:(value:Response)=>void
  const pending=new Promise<Response>(resolve=>{ complete=resolve })
  const calls:string[]=[]
  const client=new ChainClient(undefined,undefined,async(url,init)=>{
    calls.push(init?.method+' '+String(url).split('?')[0])
    if(String(url).includes('/mainnet'))return pending
    return Response.json({status:'offline'})
  })
  t.after(()=>client.stop())
  const late=client.openMain(key)
  assert.equal(client.state.main?.status,'reading')
  await client.openHall()
  complete(Response.json(duet))
  await late
  assert.equal(client.state.main,undefined)
  assert.deepEqual(calls,['GET /api/chain/mainnet','GET /api/chain/hall'])
  const offline=new ChainClient(undefined,undefined,async()=>Response.json({status:'offline'}))
  await offline.openMain(key)
  assert.equal(offline.state.main?.status,'recorded')
  assert.equal(offline.state.pending,0)
  offline.stop()
})
test('one boosted scan survives a save with distant ore but grants no extra charges',()=>{
  assert.equal(scanBonus({...duet,transfer:undefined}),1)
  for(const [units,bonus] of [['1',2],['25000000',2],['25000001',3],['50000001',4],['5000000000',4]] as const)
    assert.equal(scanBonus({...duet,transfer:{...duet.transfer!,units}}),bonus)
  const profile=fresh(791)
  profile.helper=4;profile.pingRank=1
  const game=new DigGame(profile)
  game.phase='camp'
  game.nextPingBonus=scanBonus(duet)
  game.dive()
  assert.equal(game.nextPingBonus,0)
  assert.equal(game.range,23)
  game.ping()
  assert.equal(game.pingsLeft,1)
  const frame=capture(game)
  assert.ok(frame.wave.some(r=>r.distance>19))
  const resumed=resume(new DigGame(profile),frame)
  assert.equal(resumed.range,23)
  resumed.time+=10
  resumed.ping()
  assert.equal(resumed.pingsLeft,0)
  assert.equal(resumed.range,19)
  assert.throws(()=>resume(new DigGame(profile),{...frame,divePingBonus:5}))
  resumed.phase='camp'
  resumed.dive()
  assert.equal(resumed.range,19)
})
