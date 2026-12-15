import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { publicObject } from '../../server/static.ts'
import { entryFiles } from '../../src/discovery.ts'
import { completeTrack } from '../../src/audio/paths.ts'
import { assetHeaders } from '../../server/edge/headers.ts'
import { checkForSecrets } from './secrets.ts'

export const site = 'lets-dig'
export const origin = 'https://lets-dig.palmzamak2547.workers.dev'
export const repo = ['palmzamak2547','lets-dig-live'].join('/')
export const branch = ['codex','live'].join('/')
export const database = 'lets-dig-guard'
export const compatibility = '2026-12-14'
export const sha = (value: Uint8Array|string) => createHash('sha256').update(value).digest('hex')
export type Inventory = Record<string,{sha256:string;raw:number}>
export type AssetManifest = Record<string,{hash:string;size:number}>
export type Guard = ReturnType<typeof checkForSecrets>
export type Release = {id:string; objects:Inventory}
export const mime:Record<string,string> = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.glb':'model/gltf-binary',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg',
  '.woff2':'font/woff2','.flac':'audio/flac','.m4a':'audio/mp4','.mp4':'video/mp4','.ogg':'audio/ogg',
}
export function localRelease(): Release {
  const {id,objects}=JSON.parse(readFileSync('work/pass2/release/report.json','utf8')) as Release
  if (!/^[a-f0-9]{20}$/.test(id) || JSON.parse(readFileSync('dist-public/version.json','utf8')).id!==id)
    throw Error('Unmatched version. Build the release first.')
  return {id,objects:Object.fromEntries(Object.entries(objects).map(([name,{sha256,raw}])=>[name,{sha256,raw}]))}
}

export const isShell=(key:string)=>entryFiles.includes(key)
export const objectName=(path:string)=>path.startsWith('/bank/')?'audio/'+path.slice(6):path.slice(1)
export function manifest(release: Release) {
  const result:AssetManifest={}
  for(const [name,{sha256,raw}] of Object.entries(release.objects)){
    if ((!isShell(name) && !publicObject('/'+name)) || !/^[a-f0-9]{64}$/.test(sha256)
      || !Number.isSafeInteger(raw)||raw<=0||raw>25*1024**2 || !mime[extname(name)]) throw Error('Refusing public object '+name)
    const path=completeTrack('/'+name)
    // The asset service caches metadata with the content. Include the MIME type in its address.
    result[path]={hash:sha(sha256+' '+mime[extname(name)]).slice(0,32),size:raw}
  }
  for(const k of ['/index.html','/en.html','/version.json'])if(!result[k])throw Error('Missing localized entry')
  return result
}

export function assetConfig(paths:string[]){
  return {
    html_handling:'drop-trailing-slash',not_found_handling:'none',run_worker_first:['/api/*','/healthz'],
    _headers:assetHeaders(paths)
  }
}

export function verifyStatic(release:Release,read:(name:string)=>Uint8Array,check:Guard['check']){
  const map=manifest(release)
  for(const [path,entry] of Object.entries(map)){
    const name=objectName(path)
    const data=Buffer.from(read(name))
    if (data.length!==entry.size || sha(data)!==release.objects[name].sha256)throw Error('Untrusted distribution file: '+path)
    check(data,path)
    if(/\.html$/.test(path)){
      const html=data.toString()
      if(!html.includes('data-version="'+release.id+'"')||!html.includes('data-assets=')||
        !html.includes('property="og:image" content="'+origin+'/share-')||
        /__dig\b|data-stage=|sourceMappingURL/.test(html))throw Error('Wrong launch page')
    }
  }
  return map
}
