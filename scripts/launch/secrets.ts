import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { privateKeyToAccount } from 'viem/accounts'

type Secrets = {key:string; audio:string; extra?:string[]}
export function checkForSecrets({key,audio,extra=[]}:Secrets) {
  if(!/^0x[a-f0-9]{64}$/i.test(key)||audio.length<20||/\s/.test(audio))throw Error('Both local key references are required')
  const address=privateKeyToAccount(key as `0x${string}`).address
  const needles=new Set<string>()
  for(const word of [key,key.slice(2),address,address.slice(2),audio,...extra]){
    for(const item of [word,word.toLowerCase(),word.toUpperCase()]){
      needles.add(item)
      needles.add(Buffer.from(item).toString('base64').replace(/=+$/,''))
      needles.add(Buffer.from(item).toString('base64url'))
      needles.add(Buffer.from(item).toString('hex'))
    }
  }
  const patterns=[...needles].map(v=>Buffer.from(v))
  patterns.push(...[key,audio,address].map(s=>Buffer.from(s,'utf16le')),Buffer.from(key.slice(2),'hex'),Buffer.from(address.slice(2),'hex'))
  let scanned=0
  function check(bytes:Buffer|string,source:string){
    const raw=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes)
    if(patterns.some(pattern=>raw.includes(pattern))||
      raw.toString('latin1').toLowerCase().includes(address.slice(2).toLowerCase()))throw Error('Private reference in '+source)
    scanned++
  }
  return {check,total:()=>scanned}
}

export function localScan(){
  const get=(name:string)=>existsSync(name)?parseEnv(readFileSync(name,'utf8')):{}
  const local=get('.env')
  const audio=local.ELEVENLABS_API_KEY||get(process.env.LETSDIG_AUDIO_ENV??join('C:/','dev','letsdig','.env')).ELEVENLABS_API_KEY
  return checkForSecrets({key:local.KUB_DEPLOYER_PRIVATE_KEY??'',audio:audio??'',
    extra:['CLOUDFLARE_API_TOKEN','DEVICE_SECRET'].flatMap(name=>local[name]?[local[name]]:[])})
}

export function inspectBuild(guard:ReturnType<typeof localScan>){
  const inventory:string[]=[]
  function visit(root:string,logs=false){
    if(!existsSync(root))return
    for(const file of readdirSync(root,{recursive:true,encoding:'utf8'})){
      const path=join(root,file)
      if(logs&&!/\.(?:log|jsonl?|rendered)$/.test(file))continue
      if(!statSync(path).isFile())continue
      const raw=readFileSync(path)
      const plain=file.endsWith('.br')?brotliDecompressSync(raw):file.endsWith('.gz')?gunzipSync(raw):raw
      guard.check(plain,path)
      if(plain!==raw)guard.check(raw,path)
      if(!logs && (/\.map(?:\.|$)/.test(file)||/\.(?:js|mjs|html|css)$/.test(file)&&
          /sourceMappingURL=|__dig\b|ELEVENLABS_API_KEY|KUB_DEPLOYER_PRIVATE_KEY|BEGIN (?:EC |RSA )?PRIVATE KEY/.test(plain.toString()))){
        throw Error('Debug or private material found in '+path)
      }
      inventory.push(path)
    }
  }
  if(!existsSync('dist-public/version.json'))throw Error('Build a fresh public release first')
  visit('dist-public')
  visit('work/live',true)
  return {files:inventory.length,samples:guard.total(),sourceMaps:0}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify({event:'private-data-gate',...inspectBuild(localScan())}))
}
