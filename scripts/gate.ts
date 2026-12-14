import { mkdir, writeFile } from 'node:fs/promises'
import { freemem, availableParallelism } from 'node:os'
import { spawn } from 'node:child_process'
import { revision } from './launch/inputs.ts'

const npm = process.env.npm_execpath
if (!npm) throw new Error('Use npm run verify')
const details: { name: string; pid?: number; seconds: number; status: number | null }[] = []
const start = performance.now()
let stamp = ''
let ok = false
const script = async (name: string) => {
  const t = performance.now()
  const env = { ...process.env }
  for (const key of ['ELEVENLABS_API_KEY','KUB_DEPLOYER_PRIVATE_KEY','CLOUDFLARE_API_TOKEN','GH_TOKEN','GITHUB_TOKEN']) delete env[key]
  const child = spawn(process.execPath, [npm!,'run',...name.split(' ')], {
    windowsHide: true, stdio: 'inherit',
    env
  })
  const status = await new Promise<number|null>((resolve, reject) => {
    child.once('error',reject)
    child.once('exit',resolve)
  })
  details.push({ name, pid:child.pid, seconds:+((performance.now()-t)/1000).toFixed(3), status })
  if (status !== 0) throw Error('Check failed in ' + name)
}
async function group(...names:string[]) {
  // Let sibling checks finish and release their files even when one fails.
  const done = await Promise.allSettled(names.map(script))
  const problem = done.find(item=>item.status==='rejected')
  if (problem) throw problem.reason
}
try {
  const shared = availableParallelism() >= 6 && freemem() > 3.5 * 1024 ** 3
  await script('motion')
  stamp = revision()
  if (shared) {
    await group('typecheck','lint','build:client')
    await group('test:unit','sim')
    await group('test:chain','verify:writing')
  } else {
    for (const name of ['typecheck','lint','test:unit','test:chain','sim','build:client','verify:writing']) await script(name)
  }
  // The two 3D timings must never compete for the same GPU.
  for (const name of ['verify:browser','verify:browser -- --en','verify:voice']) await script(name)
  if(revision()!==stamp)throw Error('Inputs changed during verification')
  ok = true
} finally {
  const seconds = +((performance.now()-start)/1000).toFixed(3)
  await mkdir('work/live',{recursive:true})
  await writeFile('work/live/gate.json',JSON.stringify({ ok,stamp,seconds,details,utc:new Date().toISOString() },null,2))
  console.table(details)
  console.log('Verification seconds',seconds)
}

