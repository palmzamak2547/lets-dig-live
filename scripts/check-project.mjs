// Run with Node alone on either the development branch or the release branch.
const {URL,Buffer,process,fetch,AbortSignal,console}=globalThis
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const dir=existsSync(root+'public/project.json')?root+'public/':root
const read=name=>readFileSync(dir+name,'utf8').replaceAll('\r\n','\n')
const p=JSON.parse(read('project.json'))
const {mainnet:m,round:r}=p
const {solana:s,transfer:t}=r
const host='https://lets-dig.palmzamak2547.workers.dev'
assert.equal(m.chainId,96)
assert.equal(r.network,m.chainId)
assert.match(m.contract,/^0x[a-fA-F0-9]{40}$/)
assert.match(m.transaction,/^0x[a-f0-9]{64}$/)
assert.notEqual(m.transaction,t.tx)
assert.equal(m.explorer,'https://kubscan.com/tx/'+m.transaction)
assert.equal(r.key,'k'+r.block+'-s'+s.slot+'-u')
assert.equal(p.play,host+'/?song='+r.key+'&duet='+m.transaction+'&lang=en')
for(const url of [p.play,m.explorer,p.source])assert.ok(read('llms.txt').includes(url))
assert.equal(p.partners.usdt.payment,false)
assert.equal(p.guest.walletRequired,false)
assert.equal(p.partners.usdt.decimals,6)
const input=Buffer.from(r.hash.slice(2),'hex')
assert.equal(input.length,32)
const hash=createHash('sha256').update(input)
  .update('|sol:'+s.slot+':'+s.hash+'|usdt:'+t.tx+':'+t.index+':'+t.units).digest()
assert.equal('0x'+hash.toString('hex'),r.digest)
const keys=[]
for(const byte of hash.subarray(0,4)){
  const candidates=[1,2,3,4].filter(n=>n!==keys.at(-1))
  keys.push(candidates[byte%candidates.length])
}
assert.deepEqual(keys,r.keys)
assert.ok(BigInt(t.units)>0n)
assert.equal(1+Math.min(3,Number((BigInt(t.units)+24999999n)/25000000n)),r.bonus)
let mode='offline'
if(process.argv.includes('--live')){
  const {mainSong}=await import('../server/chain/mainnet.ts')
  const {duetProof,readDuet}=await import('../src/chain/duet.ts')
  const {verifyMain}=await import('../src/chain/main-song.ts')
  const song=await verifyMain(await mainSong(r.key),r.key)
  assert.ok(song&&song.slotSource!=='reference','Both networks must be available')
  assert.equal(song.digest,r.digest)
  const proof=await duetProof(m.transaction,song)
  assert.equal(proof.contract,m.contract)
  const receipt=await readDuet('eth_getTransactionReceipt',[m.transaction])
  assert.equal(Number(BigInt(receipt.blockNumber)),m.receiptBlock)
  for(const name of ['llms.txt','project.json','project.schema.json']){
    const res=await fetch(host+'/'+name,{redirect:'error',signal:AbortSignal.timeout(12000)})
    assert.ok(res.ok)
    assert.equal((await res.text()).replaceAll('\r\n','\n'),read(name))
  }
  mode='live'
}
console.log(JSON.stringify({ok:true,mode,round:r.key,keys,firstPingExtraTiles:r.bonus,receiptChecked:mode==='live'}))
