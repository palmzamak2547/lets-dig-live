import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWalletClient,http,type Hex} from 'viem'
import {localChain} from './anvil.ts'
import {mainRecording} from '../../src/chain/main-song.ts'
import {deploymentProof,duetProof,quoteDuet,type Read} from '../../src/chain/duet.ts'

test('Duet proof requires the matching contract, player, full melody and another block',async t=>{
  const local=await localChain({height:40_000_000,hardfork:'istanbul'})
  t.after(local.stop)
  const {test:node,account,client,url}=local
  const read:Read=(method,params=[])=>client.request({method,params} as Parameters<typeof client.request>[0])
  const song=mainRecording
  await assert.rejects(quoteDuet(account.address,song,undefined,read),/wrong-network/)
  await local.changeChainId(96)
  const wallet=createWalletClient({transport:http(url),account})
  const send=async(to?:Hex)=>{
    const {data,gas,gasPrice}=await quoteDuet(account.address,song,to,read)
    return wallet.sendTransaction({chain:null,to,data,gas,gasPrice,type:'legacy',value:0n})
  }
  const deploy=await send()
  await node.mine({blocks:1})
  const to=await deploymentProof(deploy,account.address,read)
  const tx=await send(to)
  const who={to,miner:account.address}
  await assert.rejects(duetProof(tx,song,who,read),/pending/)
  await node.mine({blocks:1})
  const result=await duetProof(tx,song,who,read)
  assert.deepEqual(result,{tx,contract:to,miner:account.address,first:account.address,count:1n})
  await assert.rejects(duetProof(tx,song,{to:account.address},read),/bad-proof/)
  await assert.rejects(duetProof(tx,song,{to,miner:to},read),/bad-proof/)
  await assert.rejects(duetProof(tx,{...song,block:song.block-1},who,read),/bad-proof/)
  await assert.rejects(duetProof(tx,{...song,solana:undefined},who,read),/invalid-song/)
  await assert.rejects(duetProof(deploy,song,who,read),/bad-proof/)
  await assert.rejects(quoteDuet(account.address,song,to,read),/duplicate/)
  await assert.rejects(quoteDuet(account.address,song,account.address,read),/wrong-code/)
  await node.setCode({address:to,bytecode:'0x00'})
  await assert.rejects(duetProof(tx,song,who,read),/wrong-code/)
})

test('No unbounded gas quotes',async()=>{
  const read:Read=async method=>method==='eth_chainId'?'0x60':'0xfffffffe'
  await assert.rejects(quoteDuet('0x0000000000000000000000000000000000000001',mainRecording,undefined,read),/fee-limit/)
})
