import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rename, statfs, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { states, type State } from '../../src/world/motion/actions.ts'
import { bakeClips, removeClips, withoutSkin, type Sources } from './bake.ts'
import { io, prepare } from './geometry.ts'
import { Source } from './source.ts'

const hash = (...parts: (string|Uint8Array)[]) => {
  const digest = createHash('sha256')
  for (const p of parts) digest.update(String(p.length)+'|').update(p)
  return digest.digest('hex')
}
const optional = (path:string) => readFile(path).catch((error:NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT') throw error
  return new Uint8Array()
})
async function publish(path:string,data:Uint8Array|string) {
  const temp = path+'.'+process.pid+'.tmp'
  await writeFile(temp,data)
  await rename(temp,path)
}

const args = process.argv.slice(2)
const out = args[1] ?? 'public/models'
if (args.length && (args.length !== 2 || args[0] !== '--out' ||
    !resolve(out).startsWith(resolve('work')+sep))) throw Error('Usage: npm run motion [-- --out work/preview]')
const cache = args.length ? join(out,'cache') : 'work/animation'
const code = await Promise.all(['index','bake','poses','tracks','source','rig','retarget']
  .map(f => readFile('scripts/animation/'+f+'.ts')))
const geometry = await readFile('scripts/animation/geometry.ts')
const weights = await readFile('scripts/animation/weights.ts')
const deps = await readFile('package-lock.json')
const actions = await readFile('src/world/motion/actions.ts')
const library = await readFile('assets/motion/quaternius.glb')
const inbox = 'assets/motion/inbox'
const names = await readdir(inbox).catch((e:NodeJS.ErrnoException) => {
  if (e.code === 'ENOENT') return []
  throw e
})
const clips = new Map<State,Uint8Array>()
for (const file of names.sort()) {
  if (!file.endsWith('.glb')) continue
  const state = file.slice(0,-4) as State
  if (!states.includes(state)) throw Error('Name the source after a motion in docs/MOTION.md. Unknown ' + file)
  clips.set(state, await readFile(join(inbox,file)))
}
const revision = hash(deps,actions,...code,library,...[...clips].flatMap(([state,b]) => [state,b]))
async function sources():Promise<Sources> {
  const overrides:Sources['overrides'] = new Map()
  for (const [state,bytes] of clips) {
    const takes = new Source((await io.readBinary(bytes)).getRoot()).clips
    const clip = takes.get(state) ?? (takes.size === 1 ? [...takes.values()][0] : null)
    if (!clip) throw Error('Expected one action or a take named ' + state + ' in ' + state + '.glb')
    overrides.set(state,clip)
  }
  return {library:new Source((await io.readBinary(library)).getRoot()),overrides}
}

await mkdir(out,{recursive:true})
await mkdir(cache,{recursive:true})
let input:Sources|undefined
for (const id of ['kubit','echo'] as const) {
  const src = await readFile('assets/mascots/'+id+'.glb')
  const geometryKey = hash(deps,geometry,weights,src)
  const dest = join(out,id+'.glb')
  const litePath = join(out,id+'-motion.glb')
  const record = join(cache,hash(relative('.',dest)).slice(0,16)+'.json')
  const [saved,old,lite] = await Promise.all([optional(record),optional(dest),
    id === 'echo' ? optional(litePath) : undefined])
  let prior:Record<string,string> = {}
  if (saved.length) try { prior = JSON.parse(Buffer.from(saved).toString()) } catch { /* Rebuild an invalid cache. */ }
  const reuse = old.length > 0 && prior.geometryKey === geometryKey && hash(old) === prior.full
  if (reuse && prior.revision === revision && (!lite || hash(lite) === prior.lite)) {
    console.log(id,'unchanged',old.length,'bytes')
    continue
  }
  const disk = await statfs(out)
  if (disk.bavail*disk.bsize < 2*1024**3 + 32*1024**2) throw Error('Need at least 2 GiB free after baking')
  input ??= await sources()
  const doc = reuse ? await io.readBinary(old) : await prepare(id,src)
  removeClips(doc)
  const skeleton = id === 'echo' ? withoutSkin(doc) : undefined
  bakeClips(doc,id,input,skeleton)
  const full = await io.writeBinary(doc)
  const small = skeleton ? await io.writeBinary(skeleton) : undefined
  const check = (await io.readBinary(full)).getRoot()
  if (check.listAnimations().length !== states.length || !check.listSkins()[0]?.listJoints().length)
    throw Error('Invalid motion bake for '+id)
  if (small) await publish(litePath,small)
  await publish(dest,full)
  await publish(record,JSON.stringify({revision,geometryKey,full:hash(full),lite:small && hash(small)}))
  console.log(id,states.length,'clips',full.length,'bytes',small ? '+ '+small.length+' bytes for motion only' : '',
    reuse ? '(reused mesh and textures)' : '')
}
