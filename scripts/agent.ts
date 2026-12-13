import { Companion } from '../server/agent/service.ts'
import { reason } from '../server/audio/files.ts'

try {
  const result = await new Companion().setup()
  console.log(result.name, result.created ? 'created' : 'already registered',
    result.seconds, 'seconds per session,', result.hold, 'credits reserved per token')
} catch (error) {
  console.error('Echo setup unavailable (' + reason(error) + '). See docs/AGENT.md.')
  process.exitCode = 1
}
