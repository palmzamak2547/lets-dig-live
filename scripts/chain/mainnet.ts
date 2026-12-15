// Optional independent check. No SDK, wallet, environment file or private key.
import assert from 'node:assert/strict'
import { mainSong } from '../../server/chain/mainnet.ts'
import { mainKey, mainRecording, scanBonus, usdt, verifyMain } from '../../src/chain/main-song.ts'
import { keys, phrase } from '../../src/chain/song.ts'

const key=mainKey(mainRecording)
const replay=await mainSong(key)
assert.deepEqual(replay,mainRecording,'Reference unavailable or inputs changed. Inspect both RPCs before the demo.')
const tx=mainRecording.transfer!
const endpoint='https://rpc.bitkubchain.io'
const response=await fetch(endpoint,{
  method:'POST',redirect:'error',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(5000),
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_getTransactionReceipt',params:[tx.tx]}),
})
assert.ok(response.ok)
const {result}=await response.json()
assert.equal(result?.transactionHash,tx.tx)
assert.equal(result.status,'0x1')
const log=result.logs.find((x:{logIndex:string})=>Number(x.logIndex)===tx.index)
assert.equal(log.address.toLowerCase(),usdt.toLowerCase())
assert.equal(log.topics[0],'0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef')
assert.equal(BigInt(log.data).toString(),tx.units)
console.log('Verified public USDT event',tx.tx,'index',tx.index)
console.log('Reference',key,'digest',replay.digest,'keys',phrase(replay).map(n=>keys.indexOf(n)+1),'first ping +',scanBonus(replay))
if(process.argv.includes('--public')){
  const origin='https://lets-dig.palmzamak2547.workers.dev'
  const res=await fetch(origin+'/api/chain/mainnet?song='+key,{headers:{origin},redirect:'error',signal:AbortSignal.timeout(10000)})
  assert.ok(res.ok)
  const verified=await verifyMain(await res.json(),key)
  assert.ok(verified,'Public challenge unavailable')
  const {slotSource,...proof}=verified
  assert.deepEqual(proof,replay,'Public challenge inconsistent with direct RPCs')
  console.log('Public game matches both networks. Hosted Solana source',slotSource??'rpc')
}
const fresh=await mainSong('mainnet')
assert.ok('digest' in fresh,'No KUB Mainnet read')
console.log('Latest',mainKey(fresh),'Solana',!!fresh.solana,'USDT',!!fresh.transfer,'digest',fresh.digest)
if(!fresh.solana||!fresh.transfer)console.warn('Partner input missing. Show the reference only if verified.')
