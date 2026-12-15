import test from 'node:test'
import assert from 'node:assert/strict'
import {encodeAbiParameters,encodeEventTopics,encodeFunctionResult,type Hex} from 'viem'
import {duetProof,factoryAddress,factoryDuet,quoteMobile,readDuet,type Read} from '../src/chain/duet.ts'
import {duetAbi,duetRuntime} from '../src/chain/duet-artifact.ts'
import {mainRecording as song} from '../src/chain/main-song.ts'

const miner='0x1111111111111111111111111111111111111111'
const tx:Hex=`0x${'12'.repeat(32)}`
const blockHash:Hex=`0x${'34'.repeat(32)}`
const proxy='0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3'

// Flush all requests issued together in one turn. Count dependencies, not wall time.
function waves(reply:Read){
  const log:string[][]=[]
  let current:string[]|undefined
  const read:Read=async(method,params)=>{
    if(!current){
      log.push(current=[])
      setImmediate(()=>{current=undefined})
    }
    current.push(method)
    await new Promise<void>(resolve=>setImmediate(resolve))
    return reply(method,params)
  }
  return {read,log}
}
function fixture(deployed:boolean,duplicate=false):Read{
  return async(method,params=[])=>{
    switch(method){
      case 'eth_chainId':return '0x60'
      case 'eth_getCode':return params[0]===factoryAddress?proxy:deployed&&params[0]===factoryDuet?duetRuntime:'0x'
      case 'eth_blockNumber':return '0x124'
      case 'eth_getBalance':return '0x1'
      case 'eth_gasPrice':return '0x6fc23ac00'
      case 'eth_estimateGas':
        if(duplicate)throw Error('estimate reverted')
        return '0x5c89c'
      case 'eth_call':return !deployed?factoryDuet:(params[0] as {data:Hex}).data.length===74
        ?encodeFunctionResult({abi:duetAbi,functionName:'duets',result:[miner,1n]})
        :encodeFunctionResult({abi:duetAbi,functionName:'hasEngraved',result:duplicate})
      case 'eth_getTransactionReceipt':return {transactionHash:tx,blockNumber:'0x123',blockHash,status:'0x1',logs:[{
        transactionHash:tx,blockHash,address:factoryDuet,
        topics:encodeEventTopics({abi:duetAbi,eventName:'Engraved',args:{miner,digest:song.digest as Hex}}),
        data:encodeAbiParameters([{type:'uint64'},{type:'uint64'},{type:'bool'},{type:'uint16'}],
          [BigInt(song.block),BigInt(song.solana!.slot),true,2413])
      }]}
      default:throw Error(method)
    }
  }
}

test('mobile quotes use two RPC waves and refresh the target on each review',async()=>{
  let live=false
  const {read,log}=waves((...args)=>fixture(live)(...args))
  assert.equal((await quoteMobile(miner,song,true,read)).to,factoryAddress)
  live=true
  assert.equal((await quoteMobile(miner,song,true,read)).to,factoryDuet)
  assert.deepEqual(log.map(group=>group.length),[4,4,4,4])
  assert.equal(log.flat().filter(method=>method==='eth_chainId').length,2)
  await assert.rejects(quoteMobile(miner,song,false,fixture(false)),/wrong-code/)
  await assert.rejects(quoteMobile(miner,song,false,fixture(true,true)),/duplicate/)
})
test('receipt and head overlap, then runtime and both state checks overlap',async()=>{
  const {read,log}=waves(fixture(true,true))
  assert.equal((await duetProof(tx,song,{miner},read)).contract,factoryDuet)
  assert.deepEqual(log.map(group=>group.length),[3,3])
  await assert.rejects(duetProof(tx,song,{miner},fixture(true,false)),/bad-proof/)
})
test('unreachable RPC never returns a wallet quote or a stale proof',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')})
  await assert.rejects(quoteMobile(miner,song,true,readDuet),/rpc/)
  await assert.rejects(duetProof(tx,song,{miner},readDuet),/rpc/)
})
