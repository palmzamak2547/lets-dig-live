import { decodeEventLog, decodeFunctionResult, encodeFunctionData, getAddress, type Address, type Hex } from 'viem'
import { keys, phrase } from './song.ts'
import { mainKey, verifyMain, type MainSong } from './main-song.ts'
import { duetAbi, duetBytecode, duetRuntime } from './duet-artifact.ts'

export const duetRpc='https://rpc.bitkubchain.io'
// The dedicated deployer's first CREATE. This constant alone is never proof of deployment.
export const duetAddress:Address='0x524Ac44b12133977BFB8706F720E9a74f463C39a'
export const feeLimit=50_000_000_000_000_000n
export const validHash=(x:unknown):x is Hex=>typeof x==='string'&&/^0x[0-9a-fA-F]{64}$/.test(x)&&!/^0x0+$/.test(x)
export function addressOf(x:unknown):Address|undefined{
  if(typeof x==='string'&&/^0x[0-9a-fA-F]{40}$/.test(x)&&!/^0x0+$/.test(x))return getAddress(x)
}
export function duetNotes(song:MainSong){
  return Number(phrase(song).map(n=>keys.indexOf(n)+1).join(''))
}
export function engraving(song:MainSong){
  return encodeFunctionData({abi:duetAbi,functionName:'engrave',args:[
    BigInt(song.block),BigInt(song.solana?.slot??0),!!song.transfer,song.digest as Hex,duetNotes(song)
  ]})
}

type Method='eth_chainId'|'eth_getCode'|'eth_getBalance'|'eth_gasPrice'|'eth_estimateGas'|'eth_call'|'eth_getTransactionReceipt'|'eth_blockNumber'
export type Read=(method:Method,params?:unknown[])=>Promise<unknown>
let requestId=0
export const readDuet:Read=async(method,params=[])=>{
  const id=++requestId
  const response=await fetch(duetRpc,{method:'POST',headers:{'content-type':'application/json'},
    credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000),
    body:JSON.stringify({jsonrpc:'2.0',id,method,params})})
  if(!response.ok)throw Error('rpc')
  const body=await response.json()
  if(body.id!==id||body.error||!('result' in body))throw Error('rpc')
  return body.result
}
function quantity(raw:unknown){
  if(typeof raw!=='string'||!/^0x[0-9a-f]{1,64}$/i.test(raw))throw Error('rpc')
  return BigInt(raw)
}
async function network(read:Read){
  if(await read('eth_chainId')!=='0x60')throw Error('wrong-network')
}
async function runtime(read:Read,address:Address){
  if(await read('eth_getCode',[address,'latest'])!==duetRuntime)throw Error('wrong-code')
}
async function member(read:Read,address:Address,miner:Address,digest:Hex){
  const fn={abi:duetAbi,functionName:'hasEngraved'} as const
  const data=encodeFunctionData({...fn,args:[miner,digest]})
  return decodeFunctionResult({...fn,data:await read('eth_call',[{to:address,data},'latest']) as Hex})
}
export type DuetQuote={to?:Address;data:Hex;gas:bigint;gasPrice:bigint;balance:bigint}
export async function quoteDuet(miner:Address,song:MainSong,to?:Address,read=readDuet):Promise<DuetQuote>{
  if(!await verifyMain(song,mainKey(song)))throw Error('invalid-song')
  await network(read)
  if(to){
    await runtime(read,to)
    if(await member(read,to,miner,song.digest as Hex))throw Error('duplicate')
  }
  const data=to?engraving(song):duetBytecode
  const [balance,gasPrice,estimate]=await Promise.all([
    read('eth_getBalance',[miner,'latest']),read('eth_gasPrice'),
    read('eth_estimateGas',[{from:miner,...(to?{to}:{}),data,value:'0x0'}])
  ]).then(xs=>xs.map(quantity))
  const gas=(estimate*12n+9n)/10n
  if(!gas||!gasPrice||gas*gasPrice>feeLimit)throw Error('fee-limit')
  return {to,data,gas,gasPrice,balance}
}
export type DuetProof={contract:Address;tx:Hex;miner:Address;first:Address;count:bigint}
function obj(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'}
async function confirmed(read:Read,tx:Hex){
  if(!validHash(tx))throw Error('bad-proof')
  await network(read)
  const receipt=await read('eth_getTransactionReceipt',[tx])
  if(receipt===null)throw Error('pending')
  if(!obj(receipt)||receipt.transactionHash!==tx||!validHash(receipt.blockHash))throw Error('bad-proof')
  if(receipt.status==='0x0')throw Error('reverted')
  if(receipt.status!=='0x1')throw Error('bad-proof')
  if(quantity(await read('eth_blockNumber'))<=quantity(receipt.blockNumber))throw Error('pending')
  return receipt
}
export async function deploymentProof(tx:Hex,miner:Address,read=readDuet){
  const receipt=await confirmed(read,tx)
  const address=addressOf(receipt.contractAddress)
  if(!address||receipt.to!==null||addressOf(receipt.from)!==getAddress(miner))throw Error('bad-proof')
  await runtime(read,address)
  return address
}
// A receipt can be wrapped by a smart account. Match the log emitter's entire
// runtime, the exact round and the registered player, never a URL label alone.
export async function duetProof(tx:Hex,song:MainSong,expected:{to:Address;miner?:Address}={to:duetAddress},read=readDuet):Promise<DuetProof>{
  if(!await verifyMain(song,mainKey(song)))throw Error('invalid-song')
  const receipt=await confirmed(read,tx)
  if(!Array.isArray(receipt.logs))throw Error('bad-proof')
  const digest=song.digest as Hex
  for(const log of receipt.logs){
    if(!obj(log)||log.removed||log.transactionHash!==tx||log.blockHash!==receipt.blockHash||
      !Array.isArray(log.topics)||log.topics.length!==3||log.topics[2]!==digest||typeof log.data!=='string')continue
    const contract=addressOf(log.address)
    if(!contract||getAddress(expected.to)!==contract)continue
    let decoded
    try{decoded=decodeEventLog({abi:duetAbi,eventName:'Engraved',topics:log.topics as [Hex,Hex,Hex],data:log.data as Hex,strict:true})}
    catch{continue}
    const {miner,height,slot,flow,notes}=decoded.args
    if(expected.miner&&getAddress(expected.miner)!==miner||height!==BigInt(song.block)||slot!==BigInt(song.solana?.slot??0)||
      flow!==!!song.transfer||notes!==duetNotes(song))continue
    await runtime(read,contract)
    const fn={abi:duetAbi,functionName:'duets'} as const
    const data=encodeFunctionData({...fn,args:[digest]})
    const [first,count]=decodeFunctionResult({...fn,data:await read('eth_call',[{to:contract,data},'latest']) as Hex})
    if(count<1n||!addressOf(first)||!await member(read,contract,miner,digest))throw Error('bad-proof')
    return {contract,tx,miner,first,count}
  }
  throw Error('bad-proof')
}
