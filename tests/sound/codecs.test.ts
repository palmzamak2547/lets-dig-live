import { strict as assert } from 'node:assert'
import { test, type TestContext } from 'node:test'
import { Codecs, trimAAC } from '../../src/audio/codecs.ts'

const primary='/audio/anvil.1234567890abcdef.ogg'
const other='/audio/hammer.0123456789abcdef.ogg'
const first='/audio/anvil.0123456789abcdef.m4a'
const second='/audio/hammer.fedcba0987654321.m4a'
const source={url:primary,duration:1,loop:false}
const music={url:'/audio/music.0123456789abcdef.flac',duration:1,loop:true,loopFrames:48000}
const native=()=> 'probably' as const
const apple=(type:string)=>type.includes('ogg')?'':'probably'
function buffer(channels:number,length:number,sampleRate=48000){
  const data=Array.from({length:channels},()=>new Float32Array(length))
  return {numberOfChannels:channels,length,sampleRate,getChannelData:(i:number)=>data[i]} as AudioBuffer
}
const ctx={createBuffer:buffer} as unknown as BaseAudioContext
function mockIndex(t:TestContext,files:Record<string,string>={[primary]:first,[other]:second}){
  return t.mock.method(globalThis,'fetch',async (url:string)=>{
    assert.equal(url,'/audio/aac.json')
    return Response.json({version:1,guard:2048,gain:.6875,files})
  })
}
test('a browser supporting Vorbis and FLAC never requests the AAC table',async t=>{
  const requests=mockIndex(t)
  const formats=new Codecs(native)
  const chosen:string[]=[]
  for(const item of [source,music]){
    const take=await formats.read(item,ctx,async url=>{chosen.push(url);return {buffer:buffer(1,48000)}})
    assert.ok(take)
  }
  assert.deepEqual(chosen,[primary,music.url])
  assert.equal(requests.mock.callCount(),0)
})
test('missing Vorbis support promotes only the needed format and shares one index request',async t=>{
  const requests=mockIndex(t)
  const formats=new Codecs(apple)
  const chosen:string[]=[]
  const read=async(url:string)=>{chosen.push(url);return {buffer:buffer(1,48000)}}
  await Promise.all([formats.read(source,ctx,read),formats.read({...source,url:other},ctx,read)])
  await formats.read(music,ctx,read)
  assert.deepEqual(chosen,[first,second,music.url])
  assert.equal(requests.mock.callCount(),1)
})
test('one real decoder failure overrides optimistic hints, subsequent clips skip the failing decoder',async t=>{
  mockIndex(t)
  const formats=new Codecs(native)
  const chosen:string[]=[]
  const read=async(url:string)=>{
    chosen.push(url)
    if(url.endsWith('.ogg'))throw new DOMException('unsupported','EncodingError')
    return {buffer:buffer(1,48128)}
  }
  const result=await formats.read(source,ctx,read)
  assert.equal(result?.buffer.length,48000)
  await formats.read({...source,url:other},ctx,read)
  assert.deepEqual(chosen,[primary,first,second])
})
test('an absent, untrusted or incompatible alternate still gives the primary decoder a chance',async t=>{
  mockIndex(t,{[primary]:'https://elsewhere.example/escaped.m4a',[other]:second})
  const formats=new Codecs(apple)
  const chosen:string[]=[]
  const read=async(url:string)=>{
    chosen.push(url)
    if(url===second)return {buffer:buffer(1,640)}
    return {buffer:buffer(1,48000)}
  }
  for(const url of [primary,other,'/audio/none.0000000000000000.ogg']){
    assert.ok(await formats.read({...source,url},ctx,read))
  }
  assert.deepEqual(chosen,[primary,second,other,'/audio/none.0000000000000000.ogg'])
})
test('AAC edit lists and raw encoder delay both recover the original attack and stereo loop endpoints',()=>{
  for(const ref of [source,music])for(const priming of [0,1024])for(const padding of [0,952]){
    const guard=ref.loop?2048:0
    const input=buffer(2,48000+guard*2+priming+padding)
    for(const ch of [0,1]){
      const v=input.getChannelData(ch)
      v[guard+priming]=(ch+1)*.25
      v[guard+priming+47999]=(ch+1)*-.25
    }
    const out=trimAAC(ctx,input,ref)
    assert.equal(out.length,48000)
    for(const ch of [0,1]){
      assert.equal(out.getChannelData(ch)[0],(ch+1)*.25)
      assert.equal(out.getChannelData(ch)[47999],(ch+1)*-.25)
    }
  }
  assert.throws(()=>trimAAC(ctx,buffer(1,40),music),/duration/)
  assert.throws(()=>trimAAC(ctx,buffer(1,70000),source),/duration/)
})

test('the alternate decoder restores dialogue level without passing codec overshoot to the mix',()=>{
  const input=buffer(1,48000)
  input.getChannelData(0).set([.34375,-.171875,.94,-.91])
  const samples=trimAAC(ctx,input,source,.6875).getChannelData(0)
  assert.deepEqual([...samples.slice(0,2)],[.5,-.25])
  assert.ok(samples[2]>.85&&samples[2]<1&&samples[3]<-.85&&samples[3]>-1)
})
