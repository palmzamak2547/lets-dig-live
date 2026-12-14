import { completeTrack, seekable } from '../../src/audio/paths.ts'
import { fixed } from './headers.ts'

export type MediaAssets = { ASSETS?:{fetch:(request:Request)=>Promise<Response>} }

/** Canonical recording URLs are for native playback. Normal game decoding
 * requests the same immutable content directly, without a function invocation. */
export async function seek(req:Request, env:MediaAssets) {
  const url=new URL(req.url)
  if(!seekable(url.pathname)||!env.ASSETS||url.search)return new Response(null,{status:404,headers:fixed})
  if(req.method!=='GET'&&req.method!=='HEAD')return new Response(null,{status:405,headers:fixed})
  url.pathname=completeTrack(url.pathname)
  const raw=await env.ASSETS.fetch(new Request(url,{headers:{'accept-encoding':'identity'}}))
  if(raw.status!==200)return new Response(null,{status:raw.status,headers:fixed})
  const headers=new Headers(raw.headers)
  for(const [k,v] of Object.entries(fixed))headers.set(k,v)
  headers.set('Cache-Control','public, max-age=31536000, immutable')
  headers.set('Accept-Ranges','bytes')
  const range=req.headers.get('range')
  const match=req.headers.get('if-range')
  if(!range||match&&match!==headers.get('etag')){
    if(req.method==='HEAD')void raw.body?.cancel()
    return new Response(req.method==='HEAD'?null:raw.body,{headers})
  }
  // Assets are fingerprinted by the release packager and individually bounded.
  const data=await raw.arrayBuffer()
  const size=data.byteLength
  const parts=/^bytes=(\d{0,12})-(\d{0,12})$/.exec(range)
  const start=parts?.[1]?Number(parts[1]):Math.max(0,size-Number(parts?.[2]))
  const end=parts?.[1]&&parts[2]?Math.min(size-1,Number(parts[2])):size-1
  headers.delete('content-encoding')
  if(!Number.isSafeInteger(start)||start>end||start>=size){
    headers.set('Content-Range','bytes */'+size)
    headers.set('Content-Length','0')
    headers.set('Cache-Control','no-store')
    return new Response(null,{status:416,headers})
  }
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
  headers.set('Content-Length',String(end-start+1))
  return new Response(req.method==='HEAD'?null:data.slice(start,end+1),{status:206,headers})
}
