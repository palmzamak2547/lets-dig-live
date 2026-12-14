import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { assetConfig, compatibility, localRelease, origin, sha, site, verifyStatic } from './manifest.ts'
import { inspectBuild, localScan } from './secrets.ts'

const guard = localScan()
const scan = inspectBuild(guard)
const release = localRelease()
const manifest = verifyStatic(release, key=>readFileSync(join('dist-public',key)), guard.check)
const out = 'work/live/ship'
await mkdir(out,{recursive:true})
const bundle = await build({
  entryPoints:['server/edge/worker.ts'], format:'esm', target:'es2023', platform:'browser',
  treeShaking:true, bundle:true, minify:true, legalComments:'none', sourcemap:false, write:false, metafile:true,
})
const server=bundle.outputFiles[0].contents
guard.check(Buffer.from(server),'edge.mjs')
if (server.length>3*1024**2 || bundle.metafile.inputs['src/main.ts'])throw Error('Unexpected edge modules')
const config=assetConfig(Object.keys(manifest))
const link=JSON.parse(await readFile('dist-public/version.json','utf8'))
if(link.id!==release.id)throw Error('Version changed')
for(const [name,data] of Object.entries({
  'edge.mjs':server, 'manifest.json':JSON.stringify(manifest),
  'plan.json':JSON.stringify({id:release.id,site,origin,compatibility,config,edge:sha(server)}),
  'files.json':JSON.stringify(release),
})){
  await writeFile(resolve(out,name),data)
}
console.log({id:release.id,staticFiles:Object.keys(manifest).length,edgeBytes:server.length,validated:guard.total(),...scan})

