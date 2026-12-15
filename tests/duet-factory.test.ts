import assert from 'node:assert/strict'
import test from 'node:test'
import {encodeAbiParameters,encodeEventTopics,encodeFunctionResult,type Address,type Hex} from 'viem'
import {deployedDuet,duetAddress,duetProof,engraving,factoryAddress,factoryDuet,factoryProof,
  findEngraving,quoteFactory,validMobileCall,type Read} from '../src/chain/duet.ts'
import {duetAbi,duetBytecode,duetRuntime} from '../src/chain/duet-artifact.ts'
import {mainRecording as song} from '../src/chain/main-song.ts'

const proxy='0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3'
const create:Hex='0x0961cea6a31f26b295804dbe59e83da5834bff3e3ad466baca497b516e9968aa'+duetBytecode.slice(2) as Hex
const miner:Address='0x1111111111111111111111111111111111111111'
const tx:Hex=`0x${'12'.repeat(32)}`
const blockHash:Hex=`0x${'34'.repeat(32)}`
const receipt={transactionHash:tx,blockHash,blockNumber:'0x123',status:'0x1'}
const direct={hash:tx,blockHash,to:factoryAddress,value:'0x0',input:create}
const smart={...direct,to:miner,input:'0x12345678'+factoryAddress.slice(2)+'0000'+create.slice(2)}
const read:Read=async(method,params=[])=>{
  switch(method){
    case 'eth_chainId':return '0x60'
    case 'eth_blockNumber':return '0x124'
    case 'eth_getTransactionReceipt':return receipt
    case 'eth_getTransactionByHash':return direct
    case 'eth_getCode':return params[0]===factoryAddress?proxy:'0x'
    case 'eth_call':
    case 'eth_estimateGas':
      assert.deepEqual(params[0],{from:miner,to:factoryAddress,data:create,value:'0x0'})
      return method==='eth_call'?factoryDuet.toLowerCase():'0x5c89c'
    case 'eth_getBalance':return '0x0'
    case 'eth_gasPrice':return '0x6fc23ac00'
  }
}
const override=(base:Read,values:Partial<Record<Parameters<Read>[0],unknown>>):Read=>
  (method,params)=>Object.hasOwn(values,method)?Promise.resolve(values[method]):base(method,params)
const deployed:Read=async(method,params=[])=>method==='eth_getCode'&&params[0]===factoryDuet&&params[1]!=='0x122'
  ?duetRuntime:read(method,params)

test('the KUB proxy quote fixes the CREATE2 salt, address, constructor, gas bound and zero value',async()=>{
  assert.equal(factoryDuet,'0x730d07B1757Fa74D30CBaAeb1A2DE11Ed5BA23c0')
  assert.equal(await deployedDuet(read),undefined)
  const quote=await quoteFactory(miner,read)
  assert.deepEqual(quote,{to:factoryAddress,data:create,gas:454844n,gasPrice:30_000_000_000n,balance:0n})
  assert.ok(validMobileCall(factoryAddress,create))
  assert.ok(validMobileCall(factoryDuet,engraving(song)))
  assert.ok(validMobileCall(duetAddress,engraving(song)))
  assert.ok(!validMobileCall(factoryDuet,create))
  assert.ok(!validMobileCall(factoryAddress,`${create}00`))
  assert.ok(!validMobileCall(miner,engraving(song)))
  assert.ok(!validMobileCall(factoryDuet,`${engraving(song)}00`))
  assert.ok(!validMobileCall(factoryDuet,`0xdeadbeef${engraving(song).slice(10)}`))
})
test('the quote checks chain, both deployment addresses, proxy runtime and simulated return',async()=>{
  assert.equal(await deployedDuet(deployed),factoryDuet)
  const old:Read=async(method,params=[])=>method==='eth_getCode'&&params[0]===duetAddress?duetRuntime:read(method,params)
  assert.equal(await deployedDuet(old),duetAddress)
  for(const active of [deployed,old])await assert.rejects(quoteFactory(miner,active),/already-deployed/)
  await assert.rejects(quoteFactory(miner,override(read,{eth_chainId:'0x1'})),/wrong-network/)
  await assert.rejects(quoteFactory(miner,override(read,{eth_getCode:'0x01'})),/wrong-code/)
  await assert.rejects(quoteFactory(miner,override(read,{eth_getCode:'0x'})),/wrong-code/)
  await assert.rejects(quoteFactory(miner,override(read,{eth_call:miner})),/wrong-code/)
  await assert.rejects(quoteFactory(miner,override(read,{eth_gasPrice:'0xfffffffffff'})),/fee-limit/)
})
test('a smart wallet receipt must have deployed this exact code in that block',async()=>{
  assert.equal(await factoryProof(tx,deployed),factoryDuet)
  const wrapped=override(deployed,{eth_getTransactionByHash:smart})
  assert.equal(await factoryProof(tx,wrapped),factoryDuet)
  const existed:Read=async(method,params=[])=>method==='eth_getCode'&&params[1]==='0x122'?duetRuntime:wrapped(method,params)
  await assert.rejects(factoryProof(tx,existed),/bad-proof/)
  await assert.rejects(factoryProof(tx,read),/wrong-code/)
  for(const mutation of [{value:'0x1'},{input:'0x'},{blockHash:tx},{hash:blockHash}]){
    await assert.rejects(factoryProof(tx,override(deployed,{eth_getTransactionByHash:{...smart,...mutation}})),/bad-proof/)
  }
  await assert.rejects(factoryProof(tx,override(deployed,{eth_getTransactionReceipt:null})),/pending/)
  await assert.rejects(factoryProof(tx,override(deployed,{eth_blockNumber:'0x123'})),/pending/)
  await assert.rejects(factoryProof(tx,override(deployed,{eth_getTransactionReceipt:{...receipt,status:'0x0'}})),/reverted/)
})
const digest=song.digest as Hex
const log={transactionHash:tx,blockHash,topics:encodeEventTopics({abi:duetAbi,eventName:'Engraved',args:{miner,digest}}),
  data:encodeAbiParameters([{type:'uint64'},{type:'uint64'},{type:'bool'},{type:'uint16'}],
    [BigInt(song.block),BigInt(song.solana!.slot),true,2413])}
const proof=(address:Address):Read=>async(method,params=[])=>{
  if(method==='eth_getTransactionReceipt')return {...receipt,logs:[{...log,address}]}
  if(method==='eth_getCode')return duetRuntime
  if(method==='eth_call')return (params[0] as {data:Hex}).data.length===74
    ?encodeFunctionResult({abi:duetAbi,functionName:'duets',result:[miner,1n]})
    :encodeFunctionResult({abi:duetAbi,functionName:'hasEngraved',result:true})
  return read(method,params)
}
test('shared invitations only accept known deployments unless a verifier explicitly pins a target',async()=>{
  for(const address of [duetAddress,factoryDuet]){
    assert.equal((await duetProof(tx,song,{miner},proof(address))).contract,address)
  }
  await assert.rejects(duetProof(tx,song,{},proof(miner)),/bad-proof/)
  await assert.rejects(duetProof(tx,song,{to:duetAddress},proof(factoryDuet)),/bad-proof/)
})

test('a dropped wallet reply can be recovered only from a matching, confirmed engraving',async()=>{
  const candidate={...log,address:factoryDuet}
  const history:Read=async(method,params=[])=>{
    if(method==='eth_getLogs')return [candidate]
    return proof(factoryDuet)(method,params)
  }
  assert.equal(await findEngraving(miner,song,history),tx)
  assert.equal(await findEngraving(duetAddress,song,history),undefined)
  assert.equal(await findEngraving(miner,song,read),undefined)
  await assert.rejects(findEngraving(miner,song,override(history,{eth_getTransactionReceipt:null})),/pending/)
  await assert.rejects(findEngraving(miner,song,override(history,{eth_getTransactionReceipt:receipt})),/bad-proof/)
  const ranges:string[][]=[]
  const empty:Read=async(method,params=[])=>{
    if(method==='eth_blockNumber')return '0x3e8'
    if(method!=='eth_getLogs')return history(method,params)
    const filter=params[0] as Record<string,string>
    assert.equal(filter.address,factoryDuet)
    assert.deepEqual(filter.topics,candidate.topics)
    ranges.push([filter.fromBlock,filter.toBlock])
    return [{...candidate,removed:true},{...candidate,address:miner},{...candidate,topics:[]}]
  }
  assert.equal(await findEngraving(miner,song,empty),undefined)
  assert.deepEqual(ranges,[['0x2ef','0x3e8'],['0x1f5','0x2ee']])
})
