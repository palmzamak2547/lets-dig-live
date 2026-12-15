import test from 'node:test'
import assert from 'node:assert/strict'
import {receiptDelays,waitForBlock,withWalletReturn} from '../src/chain/mobile-review.ts'
import type {DuetProof} from '../src/chain/duet.ts'
import type {Hex} from 'viem'

const hash:Hex='0x1234'
const local='0x1111111111111111111111111111111111111111'
const proof:DuetProof={tx:hash,first:local,miner:local,contract:local,count:1n}
function mobile(t:test.TestContext){
  const doc=Object.assign(new EventTarget(),{hidden:true})
  const win=new EventTarget()
  for(const [name,value] of Object.entries({window:win,document:doc})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else Reflect.deleteProperty(globalThis,name)})
  }
  return {doc,win}
}
test('a wallet that returns promptly cancels recovery, including on refusal',async t=>{
  const {win}=mobile(t)
  const unexpected=()=>assert.fail('stale handler')
  assert.equal(await withWalletReturn(async()=>hash,unexpected,unexpected),hash)
  await assert.rejects(withWalletReturn(async()=>{throw Error('rejected')},unexpected,unexpected),/rejected/)
  win.dispatchEvent(new Event('focus'))
})
test('an interrupted approval can recover one full verified proof without a second request',async t=>{
  const {doc,win}=mobile(t)
  let lookups=0,sends=0,returns=0
  const response=withWalletReturn(()=>{sends++;return new Promise<Hex>(()=>{})},
    async()=>{lookups++;return proof},()=>returns++)
  win.dispatchEvent(new Event('focus'))
  assert.equal(returns,0)
  doc.hidden=false
  doc.dispatchEvent(new Event('visibilitychange'))
  win.dispatchEvent(new Event('pageshow'))
  win.dispatchEvent(new Event('focus'))
  assert.equal(await response,proof)
  assert.deepEqual([sends,returns,lookups],[1,1,1])
})
test('a missing receipt never creates a success or a second send',async t=>{
  const {win,doc}=mobile(t)
  doc.hidden=false
  let decline!:(reason:Error)=>void
  let reads=0
  const pending=withWalletReturn(()=>new Promise<Hex>((_,reject)=>{decline=reject}),
    async()=>{reads++;return undefined},()=>{})
  win.dispatchEvent(new Event('focus'))
  await new Promise(resolve=>setTimeout(resolve,760))
  decline(Error('rejected'))
  await assert.rejects(pending,/rejected/)
  assert.equal(reads,1)
})
test('receipt checks start immediately and mobile foreground wakes the backoff',async t=>{
  const {doc,win}=mobile(t)
  assert.equal(receiptDelays[0],0)
  const pending=waitForBlock(12000)
  doc.hidden=false
  win.dispatchEvent(new Event('pageshow'))
  await pending
})

test('a wallet returning before inclusion can finish on a later read',async t=>{
  const {doc,win}=mobile(t)
  let reads=0,sends=0
  const response=withWalletReturn(()=>{sends++;return new Promise<Hex>(()=>{})},
    async()=>++reads===1?undefined:proof,()=>{})
  doc.hidden=false
  win.dispatchEvent(new Event('focus'))
  assert.equal(await response,proof)
  assert.deepEqual([sends,reads],[1,2])
})
