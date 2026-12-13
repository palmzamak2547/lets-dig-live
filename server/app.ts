import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { localVoices, primeVoices, stopVoices } from '../scripts/sound/local.ts'
import type { chainApi } from './chain/index.ts'

const mime: Record<string,string> = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.txt':'text/plain; charset=utf-8', '.json':'application/json; charset=utf-8', '.glb':'model/gltf-binary', '.woff2':'font/woff2', '.svg':'image/svg+xml',
  '.png':'image/png','.webp':'image/webp','.ogg':'audio/ogg', '.flac':'audio/flac','.wav':'audio/wav','.mp3':'audio/mpeg','.ico':'image/x-icon',
}
export type ListenOptions = { stage?:boolean; lan?:boolean; port?:number; dev?:boolean; chain?: typeof chainApi }
export async function startServer({stage=false,lan=false,port=4317,dev=false,chain}:ListenOptions={}) {
  if (dev && lan) throw new Error('Use the production build for LAN play')
  const root = resolve('dist')
  const host = lan?'0.0.0.0':'127.0.0.1'
  const vite=dev ? await (await import('vite')).createServer({server:{middlewareMode:true,hmr:false},appType:'spa'}) : undefined
  const index=vite?'':(await readFile(resolve(root,'index.html'),'utf8')).replace('data-stage="0"', 'data-stage="'+ Number(stage) +'"')
  const handler = async (req:IncomingMessage,res:ServerResponse) => {
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    const end=(status:number)=>{res.writeHead(status);res.end()}
    if(!lan && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host??''))return end(403)
    if(!req.url?.startsWith('/') || req.url.startsWith('//'))return end(400)
    const url = new URL(req.url,'http://127.0.0.1')
    let path: string
    try{path=decodeURIComponent(url.pathname)}catch{return end(400)}
    if (path.startsWith('/api/')) {
      if (req.method==='POST' && req.headers.origin && req.headers.origin!=='http://'+req.headers.host && req.headers.origin!=='https://'+req.headers.host)return end(403)
      if(path.startsWith('/api/chain/')) {
        const handler=chain??(await import('./chain/index.ts')).chainApi
        return await handler(req,res)
      }
      if(path.startsWith('/api/local-voice/'))return await localVoices(req,res)
      if(path.startsWith('/api/agent/') && await (await import('./agent/index.ts')).agentRoute(req,res))return
      if(await (await import('./audio/index.ts')).audioRoute(req,res)) return
      return end(404)
    }
    if (req.method!=='GET' && req.method!=='HEAD')return end(405)
    if (path.includes('\\') || path.includes('\0') || /^\/(?:work|server|scripts|outputs|tests|contracts)(?:\/|$)/i.test(path) || /(?:^|\/)\.(?!vite\/)/.test(path)) return end(404)
    if (vite) return vite.middlewares(req,res,()=>end(404))
    if (path==='/' || path==='/index.html') {
      res.writeHead(200,{'Content-Type':mime['.html'],'Cache-Control':'no-store'})
      res.end(index)
      return
    }
    if (path.endsWith('/')) path+='index.html'
    const file=resolve(root,'.'+path)
    if (!file.startsWith(root+sep) || !mime[extname(file)]) return end(404)
    const st=await stat(file).catch(()=>null)
    if(!st?.isFile())return end(404)
    const tag = '"'+st.size+'-'+Math.trunc(st.mtimeMs)+'"'
    res.setHeader('ETag',tag)
    if(req.headers['if-none-match']===tag)return end(304)
    res.writeHead(200,{'Content-Type':mime[extname(file)],'Content-Length':st.size,'Cache-Control':path.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache'})
    if(req.method==='HEAD') return res.end()
    createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  }
  const server=createServer((req,res)=> {void handler(req,res).catch(()=>{
    if(!res.headersSent) res.writeHead(500)
    res.end()
  })})
  server.requestTimeout=15000
  server.headersTimeout=10000
  await new Promise<void>((done,fail)=>{server.once('error',fail);server.listen(port,host,done)})
  const addr=server.address()
  if (!addr || typeof addr === 'string') throw new Error('Expected local TCP listener')
  const origin='http://127.0.0.1:'+addr.port
  void primeVoices()
  return { origin, close:async()=>{
    stopVoices()
    server.closeAllConnections()
    await Promise.all([vite?.close(),new Promise<void>(done=>server.close(()=>done()))])
  } }
}
