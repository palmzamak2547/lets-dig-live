import { createHash } from 'node:crypto'
import { existsSync,readFileSync } from 'node:fs'
import { mkdir,rename,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { height,places,width,type Place } from '../../src/world/environment/layout.ts'
import { stage,render } from './render.ts'

const folder='src/world/environment'
const record=join(folder,'probes.json')
const path=(key:Place)=>join(folder,key+'.webp')
const hash=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex')
const options={nearLossless:true,quality:60,effort:6}

async function bake(){
  const args=process.argv.slice(2)
  if(args.some(s=>s!=='--check' && s!=='--force')||args.length>1)throw Error('Use --force or --check')
  const previous=existsSync(record)?JSON.parse(readFileSync(record,'utf8')):null
  const files=await stage()
  const recipe=hash(JSON.stringify([
    ...Array.from(files,([name,file])=>[name,hash(file)]).sort(),
    options,sharp.versions.webp,
  ]))
  const dirty=places.filter(place=>args.includes('--force')||previous?.recipe!==recipe||
    !existsSync(path(place))||previous?.sha256?.[place]!==hash(readFileSync(path(place))))
  if(!dirty.length){console.log('All five room probes are current. No Chrome launch.');return}
  if(args.includes('--check'))throw Error('Run npm run reflections for '+dirty.join(', '))
  const staged=new Map<Place,Buffer>()
  for(const [place,png] of await render(dirty,files)){
    const image=sharp(png).removeAlpha()
    const {data,info}=await image.clone().webp(options).toBuffer({resolveWithObject:true})
    if(info.width!==width||info.height!==height)throw Error('Unknown layout for '+place)
    const stats=await sharp(data).stats()
    if(stats.isOpaque===false||Math.max(...stats.channels.map(c=>c.max))<96)throw Error('Invalid radiance for '+place)
    staged.set(place,data)
  }
  if(staged.size!==dirty.length)throw Error('Incomplete room capture')
  await mkdir(folder,{recursive:true})
  async function save(file:string,data:Buffer|string){
    if(existsSync(file)&&hash(readFileSync(file))===hash(data))return
    const tmp=file+'.tmp'
    await writeFile(tmp,data)
    await rename(tmp,file)
  }
  for(const [place,data] of staged)await save(path(place),data)
  const sha256=Object.fromEntries(places.map(k=>[k,hash(readFileSync(path(k)))]))
  await save(record,JSON.stringify({recipe,sha256},null,2)+'\n')
  console.log('Refreshed',dirty.join(', '),'total bytes',places.reduce((n,k)=>n+readFileSync(path(k)).length,0))
}
await bake()
