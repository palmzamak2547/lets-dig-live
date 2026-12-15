import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import { release } from '../release.ts'
import { digest, files, signatures } from '../fast/selection.ts'

const folder = 'work/pass2/release'
const cache = folder + '/build.json'
const report = folder + '/report.json'
const state = () => signatures()([
  ...files('src/**/*.*'), ...files('public/**/*.*'), ...files('scripts/release/*.*'), ...files('scripts/animation/*.*'),
  ...files('assets/**/*.glb'), 'scripts/codec.ts', 'scripts/release.ts', 'scripts/fast/selection.ts', 'server/static.ts',
  'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
])
const atStart = state()
const input = digest(JSON.stringify([
  atStart, process.env.LETSDIG_RELEASE_ORIGIN, process.env.VITE_WALLETCONNECT_PROJECT_ID, process.versions.zlib, process.versions.brotli,
  execFileSync('ffmpeg', ['-version'], { encoding:'utf8', windowsHide:true }).split('\n')[0],
]))
const output = () => signatures()([...files('dist-public/**/*'), report].filter(path=>statSync(path).isFile()))
let hit = false
try {
  const saved = JSON.parse(readFileSync(cache,'utf8'))
  hit = input === saved.input && existsSync('dist-public/index.html') && saved.output === output()
} catch { /* Missing, changed or corrupt entries require a complete public build. */ }
if (hit && !process.argv.includes('--force')) {
  console.log('Validated and reused public release',JSON.parse(readFileSync(report,'utf8')).id)
} else {
  mkdirSync(folder,{recursive:true})
  await build({mode:'public'})
  const packaged = await release()
  if (!packaged.id || state() !== atStart) throw Error('Source changed during packaging. Rebuild before uploading.')
  writeFileSync(cache,JSON.stringify({input,output:output()}))
}
