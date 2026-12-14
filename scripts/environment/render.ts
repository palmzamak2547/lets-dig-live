import { createServer } from 'node:http'
import { once } from 'node:events'
import { extname } from 'node:path'
import { build } from 'vite'
import { chromium } from 'playwright-core'
import type { Place } from '../../src/world/environment/layout.ts'

export async function stage(){
  const bundle=await build({
    configFile:false,envDir:false,publicDir:false,logLevel:'error',
    define:{__PUBLIC_GAME__:'false'},
    build:{target:'es2022',write:false,rolldownOptions:{
      input:'scripts/environment/capture.ts',preserveEntrySignatures:'strict',
    }},
  })
  const files=new Map<string,Uint8Array|string>()
  const result=Array.isArray(bundle)?bundle[0]:bundle
  if(!('output' in result))throw Error('Expected Vite build output')
  for(const f of result.output){
    files.set('/'+f.fileName,f.type==='chunk'?f.code:f.source)
    if(f.type==='chunk' && f.isEntry)files.set('/',`<!doctype html><link rel="icon" href="data:,"><script type="module">import {capture} from "/${f.fileName}";window.snap=capture</script>`)
  }
  return files
}

export async function render(places:readonly Place[],files:Map<string,Uint8Array|string>){
  const mime:Record<string,string>={'.js':'text/javascript','.webp':'image/webp','':'text/html'}
  const failures:string[]=[]
  const server=createServer((req,res)=>{
    const url=req.url??''
    const file=files.get(url)
    if(!file){failures.push('Missing local texture '+url);res.writeHead(404).end();return}
    res.writeHead(200,{
      'Content-Type':mime[extname(url)]??'application/octet-stream',
      'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;",
    })
    res.end(file)
  })
  const images=new Map<Place,Buffer>()
  let browser
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const address=server.address()
    if(!address || typeof address==='string')throw Error('No loopback port')
    const origin='http://127.0.0.1:'+address.port
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-background-networking']})
    const page=await browser.newPage({viewport:{width:400,height:320}})
    await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
    page.on('pageerror',e=>failures.push(e.message.slice(0,260)))
    page.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(0,260))})
    await page.goto(origin)
    for(const place of places){
      const image=await page.evaluate((key)=>(window as Window & {snap?:(place:Place)=>Promise<string>}).snap?.(key),place)
      if(failures.length || !image)throw Error(failures.join('\n')||'No image from Chrome')
      images.set(place,Buffer.from(image,'base64'))
    }
  }finally{
    await browser?.close()
    server.close()
  }
  return images
}
