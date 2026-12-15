import test, {type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import { encodeFunctionData, type Hex } from 'viem'
import { connectDuet, switchToKub } from '../src/chain/duet-wallet.ts'
import { duetAbi, duetBytecode } from '../src/chain/duet-artifact.ts'
import { mainRecording } from '../src/chain/main-song.ts'

const from: Hex = '0x' + '1'.repeat(40) as Hex
const to: Hex = '0x' + '2'.repeat(40) as Hex
const hash = '0x' + 'f'.repeat(64)
const data = encodeFunctionData({abi:duetAbi, functionName:'engrave',
  args:[37888936n,481659466n,true,mainRecording.digest as Hex,2413]})
const call = {to, data, gas:100000n, gasPrice:30000000000n}
const deploy = {data:duetBytecode, gas:600000n, gasPrice:30000000000n}

type Request = {method:string; params?:object[]}
function setup(t: TestContext, kub = true) {
  const old = Object.getOwnPropertyDescriptor(globalThis,'window')
  const browser = new EventTarget()
  Object.defineProperty(globalThis,'window',{value:browser, configurable:true})
  t.after(() => {
    if(old)Object.defineProperty(globalThis,'window',old)
    else Reflect.deleteProperty(globalThis,'window')
  })
  const requests:Request[] = []
  const mock = {
    chain:'0x60', accounts:[from], response:hash, hook:undefined as ((method:string)=>void) | undefined,
    async request(req:Request) {
      requests.push(req)
      this.hook?.(req.method)
      switch(req.method) {
        case 'eth_chainId': return this.chain
        case 'eth_requestAccounts':
        case 'eth_accounts': return this.accounts
        case 'eth_sendTransaction': return this.response
        case 'wallet_switchEthereumChain':
        case 'wallet_addEthereumChain': return null
        default: assert.fail(req.method)
      }
    },
  }
  if(kub)browser.addEventListener('eip6963:requestProvider',() => {
    const detail = {provider:mock,info:{rdns:'com.kubwallet'}}
    browser.dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail}))
  })
  return {requests, mock, browser, methods:()=>requests.map(r=>r.method)}
}

test('KUB Wallet announcement wins over an injected provider and sends only the game call', async t => {
  const {requests,browser,methods} = setup(t)
  Object.assign(browser,{ethereum:{request:()=>assert.fail('unexpected provider')}})
  const wallet = await connectDuet()
  assert.equal(wallet.address,from)
  assert.deepEqual(methods(),['eth_requestAccounts','eth_chainId'])
  await assert.rejects(wallet.send(deploy),/smart-deploy/)
  assert.equal(await wallet.send(call),hash)
  assert.deepEqual(methods().slice(2),['eth_accounts','eth_chainId','eth_sendTransaction'])
  assert.deepEqual(requests.at(-1)?.params,[{from,to,data,chainId:'0x60',value:'0x0',gas:'0x186a0',gasPrice:'0x6fc23ac00'}])
})

test('injected EOA deploys the pinned creation bytecode with no destination', async t=>{
  const {requests,mock,browser} = setup(t,false)
  Object.assign(browser,{ethereum:mock})
  const wallet = await connectDuet()
  await assert.rejects(wallet.send({...deploy,data:'0x112233'}),/invalid-transaction/)
  assert.equal(await wallet.send(deploy),hash)
  assert.deepEqual(requests.at(-1)?.params,[{from,data:duetBytecode,chainId:'0x60',value:'0x0',gas:'0x927c0',gasPrice:'0x6fc23ac00'}])
})

test('no wallet with a request API means no connection',async t=>{
  const {browser} = setup(t,false)
  Object.assign(browser,{ethereum:{}})
  await assert.rejects(connectDuet(),/no-wallet/)
})

test('wrong network, disconnects and account changes abort before any send or network change',async t=>{
  const {mock,methods} = setup(t)
  mock.chain='0x6545'
  await assert.rejects(connectDuet(),/wrong-network/)
  mock.chain='0x60'
  const wallet = await connectDuet()
  for (const accounts of [[],[to]]) {
    mock.accounts=accounts
    await assert.rejects(wallet.send(call),/account-changed/)
  }
  mock.accounts=[from]
  mock.chain='0x1'
  await assert.rejects(wallet.send(call),/wrong-network/)
  assert.ok(methods().every(m=>['eth_accounts','eth_requestAccounts','eth_chainId'].includes(m)))
})

test('no approvals, value, invalid recipients or excess fees reach the wallet',async t=>{
  const {methods} = setup(t)
  const wallet=await connectDuet()
  for (const change of [
    {value:'0x1'},{to:'0xabc'},{to:'0x'+'0'.repeat(40)},{gas:0n},{gasPrice:-1n},
    {data:'0x095ea7b3'+data.slice(10)},{data:'0xa9059cbb'+data.slice(10)},
    {data:data+'00'},{gas:2000000n},{gasPrice:500000000001n},
  ]) await assert.rejects(wallet.send({...call,...change} as typeof call),/invalid-transaction/)
  assert.deepEqual(methods(),['eth_requestAccounts','eth_chainId'])
})

test('cancel, double tap and uncertain broadcast never retry a transaction',async t=>{
  const {mock,methods}=setup(t)
  mock.hook=()=>{ throw {code:4001} }
  await assert.rejects(connectDuet(),/rejected/)
  mock.hook=undefined
  const wallet=await connectDuet()
  mock.hook=m=>{ if(m==='eth_sendTransaction')throw {code:4001} }
  await assert.rejects(wallet.send(call),/rejected/)
  mock.hook=m=>{ if(m==='eth_sendTransaction')throw Error('offline') }
  await assert.rejects(wallet.send(call),/pending-confirmation/)
  mock.hook=undefined
  mock.response='0x'
  const pending = wallet.send(call)
  await assert.rejects(wallet.send(call),/wallet-busy/)
  await assert.rejects(pending,/pending-confirmation/)
  assert.equal(methods().filter(m=>m==='eth_sendTransaction').length,3)
})

test('only an explicit switch adds chain 96 after 4902 and verifies selection',async t=>{
  const {mock,methods,requests}=setup(t)
  mock.chain='0x6545'
  let adds=0
  mock.hook=m=>{
    if(m==='wallet_addEthereumChain')adds++
    if(m==='wallet_switchEthereumChain') {
      if(!adds)throw {code:-32603,data:{originalError:{code:4902}}}
      mock.chain='0x60'
    }
  }
  await switchToKub()
  assert.deepEqual(methods(),['eth_chainId','wallet_switchEthereumChain','wallet_addEthereumChain',
    'eth_chainId','wallet_switchEthereumChain','eth_chainId'])
  assert.deepEqual(requests[1].params,[{chainId:'0x60'}])
  assert.deepEqual(requests[2].params,[{chainId:'0x60',chainName:'KUB Mainnet',
    nativeCurrency:{name:'KUB',symbol:'KUB',decimals:18},rpcUrls:['https://rpc.bitkubchain.io'],
    blockExplorerUrls:['https://kubscan.com']}])
  await switchToKub()
  assert.equal(requests.length,7)
})

test('declined or ineffective switch aborts without triggering a wallet connection',async t=>{
  const {mock,methods}=setup(t)
  mock.chain='0x1'
  mock.hook=m=>{ if(m==='wallet_switchEthereumChain')throw {code:4001} }
  await assert.rejects(switchToKub(),/rejected/)
  mock.hook=undefined
  await assert.rejects(switchToKub(),/wrong-network/)
  assert.deepEqual(methods(),['eth_chainId','wallet_switchEthereumChain','eth_chainId','wallet_switchEthereumChain','eth_chainId'])
})
