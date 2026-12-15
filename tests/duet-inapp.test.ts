import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { concatHex, keccak256, toHex, type Address } from 'viem'
import { duetBytecode } from '../src/chain/duet-artifact.ts'
import { duetAddress, engraving, factoryAddress, factoryDuet } from '../src/chain/duet.ts'
import { injectedKub } from '../src/chain/duet-wallet.ts'
import { mainRecording } from '../src/chain/main-song.ts'

const from:Address = '0x1111111111111111111111111111111111111111'
const hash = '0x'+'f'.repeat(64)
const quote = {to:factoryDuet,data:engraving(mainRecording),gas:100000n,gasPrice:30000000000n,balance:10n**18n}
const create = {...quote,to:factoryAddress,gas:460000n,
  data:concatHex([keccak256(toHex("Let's Dig DigDuet v1")),duetBytecode])}
const noLink = () => assert.fail('In-app approval opened an external link')

function setup(t:TestContext,rdns='com.kubwallet') {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window')
  const browser=new EventTarget()
  Object.defineProperty(globalThis,'window',{value:browser,configurable:true})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'window',previous)
    else Reflect.deleteProperty(globalThis,'window')
  })
  const calls:string[]=[], sent:object[]=[]
  const p=Object.assign(new EventEmitter(),{
    chain:'0x60',accounts:[from],result:hash,fail:undefined as unknown,
    hook:undefined as undefined|((method:string)=>void),
    async request({method,params}:{method:string;params:object[]}){
      calls.push(method)
      p.hook?.(method)
      if(method==='eth_chainId')return p.chain
      if(method==='eth_requestAccounts'||method==='eth_accounts')return p.accounts
      if(method==='eth_sendTransaction'){
        sent.push(...params)
        if(p.fail)throw p.fail
        return p.result
      }
      assert.fail(method)
    },
  })
  Object.assign(browser,{ethereum:p})
  browser.addEventListener('eip6963:requestProvider',()=>{
    const detail={provider:p,info:{rdns,name:'KUB Wallet'}}
    browser.dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail}))
  })
  return {p,sent,calls}
}

test('a lookalike name or generic injection never requests account access',async t=>{
  const {calls}=setup(t,'com.example')
  assert.equal(await injectedKub(()=>{}),undefined)
  assert.deepEqual(calls,[])
})

test('an explicit browser wallet choice stays in the tab and caps the gas',async t=>{
  const {sent}=setup(t,'com.example')
  const direct=await injectedKub(()=>{},true)
  assert.ok(direct)
  assert.equal(await direct.send(create,noLink),hash)
  assert.deepEqual(sent,[{from,to:factoryAddress,data:create.data,chainId:'0x60',value:'0x0',gasPrice:'0x6fc23ac00',gas:'0x'+create.gas.toString(16)}])
  await direct.disconnect()
})

test('direct KUB authorizes once and sends only reviewed factory or engraving calls in this tab',async t=>{
  const {sent,calls}=setup(t)
  const wallet=await injectedKub(()=>{})
  assert.ok(wallet)
  assert.equal(wallet.address,from)
  assert.equal(sent.length,0)
  for(const tx of [create,quote,{...quote,to:duetAddress}]){
    assert.equal(await wallet.send(tx,noLink),hash)
    assert.deepEqual(sent.at(-1),{from,to:tx.to,data:tx.data,chainId:'0x60',value:'0x0',gasPrice:'0x6fc23ac00'})
  }
  assert.equal(calls.filter(x=>x==='eth_requestAccounts').length,1)
  assert.equal(sent.length,3)
  await wallet.disconnect()
})

test('direct signing rejects stale sessions, changed account, wrong chain and altered call',async t=>{
  const {p,sent}=setup(t)
  let changes=0
  const connect=()=>injectedKub(()=>changes++)
  p.chain='0x6545'
  await assert.rejects(connect(),/wrong-network/)
  p.chain='0x60'
  const first=await connect(), wallet=await connect()
  assert.ok(first&&wallet)
  await assert.rejects(first.send(quote,noLink),/account-changed/)
  for(const change of [{to:undefined},{to:from},{data:'0xabcd'},{to:factoryAddress},{value:1n},{gasPrice:0n}])
    await assert.rejects(wallet.send({...quote,...change} as typeof quote,noLink),/invalid-transaction/)
  await assert.rejects(wallet.send({...quote,gas:2000000n},noLink),/fee-limit/)
  p.accounts=[factoryDuet]
  await assert.rejects(wallet.send(quote,noLink),/account-changed/)
  p.accounts=[from]
  p.chain='0x1'
  await assert.rejects(wallet.send(quote,noLink),/wrong-network/)
  p.chain='0x60'
  p.hook=m=>{if(m==='eth_chainId')p.emit('accountsChanged')}
  await assert.rejects(wallet.send(quote,noLink),/account-changed/)
  assert.equal(changes,1)
  assert.equal(p.listenerCount('disconnect'),0)
  assert.equal(sent.length,0)
})

test('local wallet rejects overlapping taps and treats a lost response as pending',async t=>{
  const {p,sent}=setup(t)
  const wallet=await injectedKub(()=>{})
  assert.ok(wallet)
  p.fail={code:4001}
  await assert.rejects(wallet.send(create,noLink),/rejected/)
  p.fail=Error('lost')
  const attempt=wallet.send(create,noLink)
  await assert.rejects(wallet.send(create,noLink),/wallet-busy/)
  await assert.rejects(attempt,/pending-confirmation/)
  p.fail=undefined
  p.result='0x'
  await assert.rejects(wallet.send(quote,noLink),/pending-confirmation/)
  await wallet.disconnect()
  await assert.rejects(wallet.send(quote,noLink),/account-changed/)
  assert.equal(sent.length,3)
})
