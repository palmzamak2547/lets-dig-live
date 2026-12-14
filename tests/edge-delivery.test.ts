import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { completeTrack, seekable } from '../src/audio/paths.ts'
import { seek } from '../server/edge/media.ts'
import { upload } from '../scripts/launch/upload.ts'
import { objectName, sha } from '../scripts/launch/manifest.ts'

const sample=Uint8Array.from({length:128},(_,i)=>i)
const hash=sha(sample)
const path='/audio/room.'+hash.slice(0,16)+'.ogg'
const site='https://game.example'
const store={ASSETS:{fetch:async(req:Request)=>{
  assert.equal(req.url,site+completeTrack(path))
  assert.equal(req.headers.has('cookie'),false)
  assert.equal(req.headers.has('range'),false)
  return new Response(sample,{headers:{'content-type':'audio/ogg','content-length':'128','etag':'"clip"'}})
}}}

test('CDN names are immutable and map back to the verified clip for every codec',()=>{
  for(const suffix of ['ogg','flac','m4a']){
    const name=path.replace('ogg',suffix)
    assert.ok(seekable(name))
    assert.ok(completeTrack(name).startsWith('/bank/'))
    assert.equal(objectName(completeTrack(name)),name.slice(1))
  }
  for(const other of ['/audio/manifest.json','/audio/test.wav','/assets/a.js','/api/audio/clip/'+hash+'.mp3']){
    assert.equal(completeTrack(other),other)
    assert.ok(!seekable(other))
  }
})

test('native players get exact range, suffix, end clamp, invalid and validator responses',async()=>{
  const get=(range:string,extra:Record<string,string>={},method='GET')=>
    seek(new Request(site+path,{method,headers:{range,cookie:'unused',...extra}}),store)
  for(const [input,first,last] of [['2-16',2,16],['0-0',0,0],['98-',98,127],['-8',120,127],['100-256',100,127]] as const){
    const r=await get('bytes='+input,{'if-range':'"clip"'})
    assert.equal(r.status,206)
    assert.equal(r.headers.get('content-range'),'bytes '+first+'-'+last+'/128')
    assert.equal(r.headers.get('content-length'),String(last-first+1))
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()),sample.slice(first,last+1))
  }
  for(const value of ['bytes=128-','bytes=50-20','bytes=-0','bytes=-','bytes=0-1,2-3']){
    const r=await get(value)
    assert.equal(r.status,416)
    assert.equal(r.headers.get('content-range'),'bytes */128')
  }
  assert.equal((await get('bytes=0-1',{},'HEAD')).body,null)
  const mismatch=await get('bytes=1-2',{'if-range':'"old"'})
  assert.equal(mismatch.status,200)
  assert.deepEqual(new Uint8Array(await mismatch.arrayBuffer()),sample)
  assert.equal((await get('bytes=0-1',{},'POST')).status,405)
  assert.equal((await seek(new Request(site+'/version.json'),store)).status,404)
})

test('delivery rejects changed or unrequested objects before transmitting them',async()=>{
  const key=createHash('sha256').update(hash+' audio/ogg').digest('hex').slice(0,32)
  const map={[completeTrack(path)]:{hash:key,size:sample.byteLength}}
  const account='a'.repeat(32)
  let sent=0
  const send:typeof fetch=async(_url,init)=>{
    sent++
    const value=(init?.body as FormData).get(key) as File
    assert.equal(value.type,'audio/ogg')
    assert.deepEqual(Buffer.from(await value.text(),'base64'),Buffer.from(sample))
    return Response.json({success:true,result:{jwt:'complete'}})
  }
  const job={jwt:'test',buckets:[[key]]}
  await assert.rejects(upload(account,job,{map,read:()=>sample.slice(1)},send))
  await assert.rejects(upload(account,{...job,buckets:[['missing']]},{map,read:()=>sample},send))
  assert.equal(sent,0)
  assert.deepEqual(await upload(account,job,{map,read:(name)=>{assert.equal(name,path.slice(1));return sample}},send),
    {jwt:'complete',uploaded:1,total:sample.byteLength})
  assert.equal(sent,1)
})
