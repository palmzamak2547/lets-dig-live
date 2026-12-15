import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { SignClient } from '@walletconnect/sign-client'
import { engraving, factoryDuet } from '../src/chain/duet.ts'
import { mobileWallet } from '../src/chain/kub-mobile.ts'
import { mainRecording } from '../src/chain/main-song.ts'

test('mobile KUB pairs once, restores and limits requests to the approved session and game',async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'location')
  Object.defineProperty(globalThis,'location',{configurable:true,value:{origin:'https://game.invalid'}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'location',previous)
    else Reflect.deleteProperty(globalThis,'location')
  })
  const chainId='eip155:96', method='eth_sendTransaction'
  const from='0x'+'1'.repeat(40), hash='0x'+'c'.repeat(64)
  const ns={accounts:[chainId+':'+from],methods:[method]}
  const s={topic:'test',expiry:Date.now()/1000+60,namespaces:{eip155:ns}}
  let connected=false, replies=0, opened=0, changes=0
  const requests:unknown[]=[]
  const client=Object.assign(new EventEmitter(),{
    session:{getAll:()=>connected?[s]:[],get:()=>s},
    connect:async()=>({
      uri:'wc:'+'a'.repeat(64)+'@2?relay-protocol=irn&symKey='+'b'.repeat(64),
      approval:async()=>{connected=true;return s},
    }),
    disconnect:async()=>{connected=false},
    request:async (request:object)=>{
      requests.push(request)
      client.emit('session_request_sent',{...request,topic:'other'})
      client.emit('session_request_sent',request)
      return hash
    },
  })
  t.mock.method(SignClient,'init',async()=>client)
  const connect=()=>mobileWallet('d'.repeat(32),(url,native)=>{
    opened++
    assert.equal(new URL(url).origin,'https://applink.kubwallet.com')
    assert.ok(native.startsWith('kubwallet://wc?uri=wc%3A'))
  },()=>changes++)
  const first=await connect(), wallet=await connect()
  assert.equal(opened,1)
  assert.equal(wallet.address,from)
  const quote={to:factoryDuet,data:engraving(mainRecording),gas:100000n,gasPrice:30000000000n,balance:10n**18n}
  const sent=()=>replies++
  await assert.rejects(first.send(quote,sent),/account-changed/)
  for(const change of [{to:undefined},{to:from},{data:'0x1234'},{value:1n},{gas:0n},{gasPrice:0n}])
    await assert.rejects(wallet.send({...quote,...change} as typeof quote,sent),/invalid-transaction/)
  await assert.rejects(wallet.send({...quote,gas:2000000n},sent),/fee-limit/)
  ns.accounts[0]='eip155:1:'+from
  await assert.rejects(wallet.send(quote,sent),/account-changed/)
  ns.accounts[0]=chainId+':'+from
  assert.equal(requests.length,0)
  const pending=wallet.send(quote,sent)
  await assert.rejects(wallet.send(quote,sent),/wallet-busy/)
  assert.equal(await pending,hash)
  assert.equal(replies,1)
  assert.equal(client.listenerCount('session_request_sent'),0)
  assert.deepEqual(requests,[{topic:s.topic,chainId,request:{method,params:[
    {from,to:quote.to,data:quote.data,value:'0x0',gasPrice:'0x6fc23ac00'},
  ]}}])
  client.emit('session_event',{topic:s.topic,params:{event:{name:'accountsChanged'}}})
  assert.equal(changes,1)
  await assert.rejects(wallet.send(quote,sent),/account-changed/)
  await (await connect()).disconnect()
  assert.equal(connected,false)
  assert.equal(client.listenerCount('session_event'),0)
})
