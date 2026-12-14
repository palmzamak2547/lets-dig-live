// Start a contributor's checkout without reading operator configuration.
import process from 'node:process'
import console from 'node:console'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'

if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('ต้องใช้ Node.js 24 ขึ้นไป Please install Node.js 24 or later')
  process.exit(1)
}

const env = { ...process.env }
for (const name of Object.keys(env)) {
  if (/^(ELEVEN|KUB_|LETSDIG_|DEVICE_SECRET|CLOUDFLARE_)/i.test(name)) delete env[name]
}
env.PORT = '4317'
function run(args) {
  const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
if (!existsSync('node_modules')) {
  console.log('ติดตั้งแพ็กเกจครั้งแรก Installing from package-lock.json')
  run([process.env.npm_execpath, 'ci', '--include=dev'])
}
if (!existsSync('node_modules/tsx') || !existsSync('node_modules/vite')) {
  console.error('แพ็กเกจยังไม่ครบ Run npm ci --include=dev then npm run team')
  process.exit(1)
}
const clips = Object.values(JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')).assets)
for (const { url, sha256 } of clips) {
  const file = 'public' + url
  if (!existsSync(file) || createHash('sha256').update(readFileSync(file)).digest('hex') !== sha256) {
    console.error('ตรวจไฟล์เสียงใน Git Check this file against the repository', file)
    process.exit(1)
  }
}
console.log('Verified ElevenLabs files', clips.length)
run(['--import', 'tsx', 'scripts/animation/index.ts'])
console.log('เล่นเกม Open http://127.0.0.1:4317/?lang=th')
console.log('ทดสอบหอเสียง Try http://127.0.0.1:4317/?song=live')
run(['--import', 'tsx', 'server/start.ts', '--dev'])
