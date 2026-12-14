import { startServer } from './app.ts'

const stage = process.argv.includes('--stage')
const dev = process.argv.includes('--dev')
const lan = process.argv.includes('--lan')
const publicBuild = process.argv.includes('--public')
const port = Number(process.env.PORT ?? 4317)

async function run() {
  if (stage && !publicBuild) {
    void (await import('../scripts/sound/local.ts')).primeVoices()
    await (await import('vite')).build({ logLevel: 'warn' })
  }
  const app = await startServer({ port, stage, dev, lan, publicBuild, origins: process.env.LETSDIG_PUBLIC_ORIGINS })
  const mode = publicBuild ? 'Public' : stage ? 'Stage' : dev ? 'Dev' : 'Production'
  if (publicBuild) console.info(JSON.stringify({ event: 'listening', mode, port }))
  else console.log("Let's Dig is running in " + mode + ' mode at ' + app.origin + (lan ? '\nLAN enabled' : ''))
  let stopped = false
  const stop = async () => {
    if (stopped) return
    stopped = true
    await app.close()
  }
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => void stop())
}

run().catch(async error => {
  if (stage && !publicBuild) (await import('../scripts/sound/local.ts').catch(() => undefined))?.stopVoices()
  const reason = error?.code === 'EADDRINUSE' ? 'Port already in use. Change PORT and restart.' :
    publicBuild ? 'Check dist-public, PORT and LETSDIG_PUBLIC_ORIGINS. Use --public alone.' :
      'Check the local build, server flags and PORT.'
  console.error(JSON.stringify({ event: 'startup-failed', reason }))
  process.exitCode = 1
})
