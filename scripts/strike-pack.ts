import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, existsSync,writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

/** The first tap may precede the audio manifest. Carry two short slices of
 * the real anvil and its base in the entry module. Log companding needs no
 * container, asynchronous decode, second request or platform codec. */
export function strikePack(){
  const root='public/audio'
  const list=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8')).assets
  const inputs=['anvil','beat','hammer'].map(k=>{
    const url=String(list[k]?.url)
    if(!/^\/audio\/[a-z0-9-]+\.[\da-f]{16}\.(ogg|mp3)$/i.test(url))throw Error('Invalid soundtrack entry')
    return 'public'+url
  })
  const key=createHash('sha256').update('cold-hammer-v1')
  for(const p of inputs)key.update(readFileSync(p))
  const cache=join('work','bake','onset')
  const file=join(cache,key.digest('hex')+'.bin')
  if(existsSync(file)){
    const bytes=readFileSync(file)
    if(bytes.length===12_000)return bytes.toString('base64')
  }
  // The steel speaks at a different pitch with each press. The foot of
  // the anvil stays at concert pitch. Short raised-cosine ends remove DC.
  const rate=24_000
  const [face,base,tip]=inputs.map(p=>{
    const decoded=spawnSync('ffmpeg',['-nostdin','-v','error','-i',p,'-map','0:a:0','-t','0.40','-ar',String(rate),'-ac','1','-f','f32le','pipe:1'],
      {windowsHide:true,timeout:8000})
    if(decoded.status!==0||decoded.stdout.length<9_000*4)throw new Error('The opening strike needs FFmpeg and the baked audio bank')
    return new Float32Array(decoded.stdout.buffer,decoded.stdout.byteOffset,decoded.stdout.length/4)
  })
  const data=Buffer.alloc(12_000)
  const write=(from:number,n:number,tail:number,read:(i:number)=>number)=>{
    for(let i=0;i<n;i++){
      const env=Math.min(1,i/14)*(.5-.5*Math.cos(Math.PI*Math.min(1,(n-i-1)/tail)))
      const x=env*Math.max(-1,Math.min(1,read(i)))
      data[from+i]=128+Math.round(Math.sign(x)*127*Math.log1p(255*Math.abs(x))/Math.log(256))
    }
  }
  write(0,8_400,3500,i=>face[i])
  write(8_400,3_600,1850,i=>.53*base[i]+.48*tip[i])
  mkdirSync(cache,{recursive:true})
  writeFileSync(file,data)
  return data.toString('base64')
}
