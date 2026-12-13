import { startServer } from './app.ts'
import { primeVoices } from '../scripts/sound/local.ts'

const stage=process.argv.includes('--stage'), dev=process.argv.includes('--dev'), lan=process.argv.includes('--lan')
const port=Number(process.env.PORT ?? 4317)
if (stage) {
  // The offline voice cache and the production bundle are independent.
  void primeVoices()
  await (await import('vite')).build({logLevel:'warn'})
}
const app=await startServer({port,stage,dev,lan})
console.log("Let's Dig · "+(stage?'Stage':dev?'Dev':'Production')+'  '+app.origin+(lan?'   LAN enabled':''))
let stopped=false
async function stop() {
  if (stopped) return
  stopped=true
  await app.close()
}
for (const signal of ['SIGINT','SIGTERM','SIGHUP'] as const) process.on(signal,()=>void stop())
