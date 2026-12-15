import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { extname,join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { completeTrack } from '../../src/audio/paths.ts'
import { entryFiles } from '../../src/discovery.ts'

type Release={id:string;objects:Record<string,{raw:number;sha256:string}>}
type Options={files:string;release:Release;check?:(data:Buffer|string,source:string)=>void;meter?:boolean;mode?:'paused'|'daily-cap'}
const base='https://lets-dig.palmzamak2547.workers.dev'
const header='content-security-policy'
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const types: Record<string, RegExp>={
  '.html':/^text\/html$/,'.js':/^(text|application)\/javascript$/,'.json':/^application\/json$/,
  '.css':/^text\/css$/,'.txt':/^text\/plain$/,'.jpg':/^image\/jpeg$/,'.png':/^image\/png$/,
  '.glb':/^model\/gltf-binary$/,'.woff2':/^font\/woff2$/,'.webp':/^image\/webp$/,
  '.m4a':/^audio\/mp4$/,'.ogg':/^audio\/ogg$/,'.flac':/^audio\/flac$/,'.mp4':/^video\/mp4$/,
}
function requireState(ok:unknown,error:string):asserts ok{if(!ok)throw Error(error)}

// This file can run on a clean, off-site machine. It has no server dependencies.
// The operator's local invocation also scans every response against both private references.
export async function audit({files,release,check,mode,meter}:Options){
  const start=Date.now(), version=release.id
  let requests=0,bytes=0,compressed=0,immutable=0,verified=0,metered=0,invalid=0
  const ranges:string[]=[]
  const security=(headers:Headers,path:string)=>{
    const csp=headers.get(header)??''
    requireState(csp.includes("default-src 'none'")&&csp.includes("frame-ancestors 'none'")&&
      csp.includes("connect-src 'self'")&&csp.includes("script-src 'self'")&&
      !/script-src [^;]*'unsafe-(?:eval|inline)'/.test(csp),'CSP '+path)
    for(const [name,expected] of [['x-content-type-options','nosniff'],['x-frame-options','DENY'],
      ['referrer-policy','same-origin'],['strict-transport-security','max-age='],['permissions-policy','camera=()'],
      ['cross-origin-resource-policy','same-origin']]){
      requireState(headers.get(name)?.includes(expected),'Missing '+name+' on '+path)
    }
  }
  async function read(path:string,status:number,extra:Record<string,string>={},body?:object){
    requireState(/^\/(?!\/)[\w?=.,&/-]*$/.test(path)&&!path.includes('..'),'Non-release target')
    requests++
    if(body&&['/api/audio/birth','/api/audio/echo','/api/chain/relay'].includes(path))metered++
    const res=await fetch(base+path,{method:body?'POST':'GET',headers:{
      origin:base,'accept-encoding':'br, gzip',...extra,...(body?{'content-type':'application/json'}:{})
    },body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(32000)})
    const data=Buffer.from(await res.arrayBuffer())
    check?.(JSON.stringify([...res.headers]),path+' headers')
    check?.(data,path)
    requireState(res.status===status,'HTTP '+res.status+' for '+path+', expected '+status)
    if(status!==404||path.startsWith('/api/'))security(res.headers,path)
    if(path.startsWith('/api/')||path==='/healthz')requireState(res.headers.get('cache-control')?.includes('no-store'),'Cached status')
    return {data,headers:res.headers,json:()=>JSON.parse(data.toString())}
  }
  async function health(){
    const value=(await read('/healthz',200)).json()
    requireState(value.id===version&&value.network===25925&&value.ok===true,'Deployment mismatch')
    requireState(value.paused===(mode!=='daily-cap')&&value.gasGwei===0&&value.credits===0&&
      value.creditLimit===0&&value.gasLimitGwei===0&&value.audio==='recorded'&&value.etching==='queued','Unsafe active policy')
    return {sessions:value.sessions,errors:value.errors,day:value.day,paused:value.paused,credits:value.credits,gasGwei:value.gasGwei}
  }
  const before=await health()
  const status=(await read('/api/audio/status',200)).json()
  const hall=(await read('/api/chain/hall',200)).json()
  requireState(status.enabled===false&&hall.status==='disabled'&&hall.reason==='reserve','Fallback unavailable')
  const availability={kind:'availability'}
  const relay='/api/chain/relay'
  const recipe={lang:'th',dna:{version:2,seed:10,form:1,grade:2,alloy:[10,6,...Array(10).fill(0)]}}
  const playback=(await read('/api/audio/birth',200,{},recipe)).json()
  requireState(playback.fallback===true&&playback.reason===(mode??'paused'),'No prerecorded fallback')
  const pending=(await read(relay,200,{},availability)).json()
  requireState(pending.status==='retry'&&pending.reason==='reserve','No queue')
  if(!mode){
    await read('/api/audio/status',403,{origin:'https://not-the-game.example'})
    await read('/api/session',204,{}, {kind:'start'})
    await read('/api/agent/status',200)
    await read('/api/audio/echo',200,{}, {kind:'haul',lang:'en'})
    await read('/api/audio/replay',200,{},recipe)
    // Small, inert schema fixtures on the paused profile. No keys, signatures,
    // addresses or transactions. Paid calls have already been ruled out above.
    const refused=async(path:string,status:number,body:object)=>{
      await read(path,status,{},body)
      invalid++
    }
    await refused('/api/session',413,{kind:'x'.repeat(65)})
    await refused('/api/audio/birth',400,{...recipe,dna:{...recipe.dna,grade:-1}})
    await refused('/api/audio/echo',400,{kind:'haul',lang:'en',text:'unused'})
    await refused('/api/audio/echo',400,{kind:'haul',lang:'en',depth:1})
    const unapproved={kind:'etch',recipient:null,contract:null,dna:recipe.dna}
    await refused(relay,400,unapproved)
    await refused(relay,400,unapproved)
    const again=await read('/api/audio/birth',200,{},recipe)
    requireState(again.json().fallback===true&&again.json().reason==='paused','Repeated sample left recorded mode')
    for(const missing of ['/api/debug','/ops','/stage','/index.html.map'])await read(missing,404)
  }
  let deviceLimit=false,networkLimit=false
  if(meter){
    // Fixed no-op availability checks only. Never sign or create a generation.
    // Include all validated and refused paid-route fixtures in the same network window.
    const first=await read(relay,200,{},availability)
    const header=first.headers.get('set-cookie')??''
    requireState(header.includes('HttpOnly')&&header.includes('SameSite=Strict')&&header.includes('Secure')&&
      header.startsWith('__Host-ld='),'Insecure or missing device identifier')
    const cookie=header.split(';')[0]
    for(let i=1;i<5;i++)await read(relay,200,{cookie},availability)
    const blocked=await read(relay,429,{cookie},availability)
    deviceLimit=blocked.headers.get('retry-after')==='60'&&blocked.json().fallback===true
    requireState(deviceLimit,'Device allowance')
    for(let index=metered;index<24;index++)await read(relay,200,{},availability)
    const last=await read(relay,429,{},availability)
    networkLimit=last.json().reason==='rate'&&last.headers.get('retry-after')==='60'
    requireState(networkLimit,'Network allowance')
  }
  if(!mode){
    const queue=Object.entries(release.objects)
    const work=async()=>{
      for(;;){
        const next=queue.shift()
        if(!next)return
        const [file,expected]=next
        const shell=entryFiles.includes(file)
        const path=file==='index.html'?'/':file==='en.html'?'/en':completeTrack('/'+file)
        const {data,headers}=await read(path,200)
        requireState(data.length===expected.raw&&hash(data)===expected.sha256,'Content mismatch '+file)
        const type=headers.get('content-type')?.split(';')[0].trim()
        requireState(type&&types[extname(file)]?.test(type),'MIME '+file)
        const policy=headers.get('cache-control')??''
        if(shell)requireState(policy.includes('no-store'),'Cached entry '+file)
        else{
          requireState(policy.includes('immutable')&&policy.includes('max-age=31536000'),'Cache '+file)
          immutable++
        }
        if(/^(?:br|gzip|zstd)$/.test(headers.get('content-encoding')??''))compressed++
        bytes+=data.length
        verified++
      }
    }
    await Promise.all(Array.from({length:5},work))
    requireState(compressed>0,'No transport compression')
    for(const codec of ['m4a','ogg','flac']){
      const file=Object.keys(release.objects).find(v=>v.endsWith('.'+codec))
      requireState(file,'Missing codec')
      const original=readFileSync(join(files,file))
      const {headers,data}=await read('/'+file,206,{'accept-encoding':'identity',range:'bytes=39-108'})
      requireState(headers.get('accept-ranges')==='bytes'&&headers.get('content-range')==='bytes 39-108/'+original.length&&
        data.equals(original.subarray(39,109)),'Seeking failed for '+codec)
      ranges.push(codec)
    }
  }
  const after=await health()
  return {version,verified,bytes,immutable,compressed,ranges,deviceLimit,networkLimit,requests,invalid,
    audio:playback.reason,etching:pending.status,before,after,elapsedMs:Date.now()-start}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const release=JSON.parse(readFileSync('release.json','utf8')) as Release
  if(process.argv.includes('--observe-policy')){
    // This observer has no credentials. It cannot change policy or approve any charge.
    const stop=Date.now()+240000
    for(const mode of ['paused','daily-cap','paused'] as const){
      for(;;){
        requireState(Date.now()<stop,'Operator cycle timed out')
        const state=await fetch(base+'/healthz',{headers:{origin:base},signal:AbortSignal.timeout(12000),redirect:'error'}).then(r=>r.json())
        requireState(state.id===release.id&&state.ok&&state.creditLimit===0&&state.gasLimitGwei===0,'Policy is outside test scope')
        if(state.paused===(mode==='paused'))break
        await wait(4000)
      }
      console.log('Public verification',JSON.stringify(await audit({files:'cdn',release,mode})))
    }
  }else console.log('Public verification',JSON.stringify(await audit({files:'cdn',release,meter:true})))
}
