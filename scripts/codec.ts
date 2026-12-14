/** Build the optional AAC-LC bank from the mastered local release.
 * Usage: node --import tsx scripts/codec.ts [dist] [work/codec]
 * The source manifest and the checksummed masters are read-only. */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const run=promisify(execFile)
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex')
const version=1
const guard=2048
const rate=48000
const gain=.6875
type Master={url:string,id:string,sha256:string,duration:number,bus:string,loop:boolean,loopFrames?:number}
type Saved={hash:string,key:string}

function localDir(name:string){
  const dir=resolve(name)
  const rel=relative(process.cwd(),dir)
  if(!rel || isAbsolute(rel) || rel==='..' || rel.startsWith('..'+sep) || rel.split(sep)[0].toLowerCase()==='public'){
    throw Error('Use a project build or cache folder outside public/')
  }
  return dir
}

function filters(frames:number,loop:boolean){
  // A millisecond edit list can clip up to 24 samples from a short voice.
  // Give the AAC codec headroom for reconstructed transients on fixed-point decoders.
  if(!loop)return ['-movie_timescale',String(rate),'-af','volume='+gain+',apad=whole_len='+frames+',atrim=end_sample='+frames+',asetpts=PTS-STARTPTS']
  // Put a small amount of the actual music across each encode boundary.
  // Playback keeps exactly the centre 16/32 beats, including its first transient.
  const pieces=[
    '[0:a]asplit=3[tail][whole][head]',
    '[tail]atrim=start_sample='+(frames-guard)+':end_sample='+frames+',asetpts=PTS-STARTPTS[pre]',
    '[whole]atrim=end_sample='+frames+',asetpts=PTS-STARTPTS[body]',
    '[head]atrim=end_sample='+guard+',asetpts=PTS-STARTPTS[post]',
    '[pre][body][post]concat=n=3:v=0:a=1[guarded]',
  ]
  return ['-filter_complex',pieces.join(';'),'-map','[guarded]']
}

async function cached(file:string,key:string,name:(hash:string)=>string){
  try {
    const entry=JSON.parse(await readFile(file,'utf8')) as Saved
    if(entry.key!==key || !/^[\da-f]{64}$/.test(entry.hash))return
    const bytes=await readFile(name(entry.hash))
    if(digest(bytes)===entry.hash)return {hash:entry.hash,size:bytes.length}
  } catch { /* Missing or corrupt cache. Convert this clip only. */ }
}

export async function prepareAudio(outputRoot='dist',cacheRoot='work/codec'){
  const target=join(localDir(outputRoot),'audio')
  const cache=localDir(cacheRoot)
  const storage=join(cache,'audio')
  const manifest=JSON.parse(await readFile('public/audio/manifest.json','utf8'))
  const assets=Object.values<Master>(manifest.assets)
  if(!assets.length)throw Error('The release audio manifest is empty')
  await mkdir(target,{recursive:true})
  await mkdir(storage,{recursive:true})
  const files:Record<string,string>={}
  const encoder=(await run('ffmpeg',['-version'],{windowsHide:true})).stdout.split('\n',1)[0]
  let converted=0,bytes=0
  for(const a of assets){
    if(!/^\/audio\/[A-Za-z0-9.]+\.(ogg|flac)$/.test(a.url)||!/^\w[\w.]*$/.test(a.id))throw Error('Unexpected audio path')
    const input=resolve('public','.'+a.url)
    const source=digest(await readFile(input))
    if(source!==a.sha256)throw Error('Master checksum mismatch for '+a.id)
    const frames=a.loop?a.loopFrames!:Math.round(a.duration*rate)
    if(!Number.isSafeInteger(frames)||frames<=guard||frames>rate*60)throw Error('Unexpected sample count for '+a.id)
    const bitrate=a.loop?'160k':a.bus==='voice'?'96k':'128k'
    const args=[
      '-nostdin','-v','error','-threads','1','-filter_threads','1','-filter_complex_threads','1',
      '-i',input,'-vn',...filters(frames,a.loop),
      '-map_metadata','-1','-ar',String(rate),'-c:a','aac','-profile:a','aac_low','-b:a',bitrate,
      '-threads','1','-flags:a','+bitexact','-movflags','+faststart',
    ]
    const key=digest(JSON.stringify({version,encoder,source,args:args.map(v=>v===input?'input':v)}))
    const receipt=join(cache,key+'.json')
    const basename=(hash:string)=>a.id+'.'+hash.slice(0,16)+'.m4a'
    const name=(hash:string)=>join(storage,basename(hash))
    let hit=await cached(receipt,key,name)
    if(!hit){
      const stage=join(cache,key+'.'+process.pid+'.m4a')
      try {
        await run('ffmpeg',[...args,'-y',stage],{windowsHide:true,timeout:60_000})
        const data=await readFile(stage)
        if(data.subarray(4,8).toString()!=='ftyp')throw Error('Invalid AAC container for '+a.id)
        const hash=digest(data)
        await rename(stage,name(hash))
        await writeFile(receipt,JSON.stringify({key,hash}))
        hit={hash,size:data.length}
        converted++
      } finally { await unlink(stage).catch(()=>undefined) }
    }
    if(target!==storage)await copyFile(name(hit.hash),join(target,basename(hit.hash)))
    files[a.url]='/audio/'+basename(hit.hash)
    bytes+=hit.size
  }
  const table=JSON.stringify({version,guard,gain,files})
  await writeFile(join(target,'aac.json'),table)
  return {clips:assets.length,converted,reused:assets.length-converted,bytes,indexBytes:Buffer.byteLength(table)}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(await prepareAudio(process.argv[2],process.argv[3]))
}
