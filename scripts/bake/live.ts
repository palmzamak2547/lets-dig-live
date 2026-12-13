import { LiveAudio } from '../../server/audio/live.ts'
import { library } from '../../server/audio/voices.ts'
import { reason } from '../../server/audio/files.ts'

const audio = new LiveAudio()
try {
  const blocked = audio.api.book.blocked
  if (blocked) {
    console.error('Live birth unavailable (' + blocked + '). No API calls.')
    process.exitCode = 2
  } else if (!(await library(audio.api.book.dir)).voices.spirit) {
    console.error('No designed spirit voice. Complete npm run bake before live verification.')
    process.exitCode = 2
  } else {
    const result = await audio.birth({ version: 1, form: 0, grade: 4, alloy: [8, 4, 4, 0], seed: 25925 }, 'th')
    if (result.fallback) {
      console.error('Live birth incomplete (' + result.reason + ').')
      process.exitCode = 1
    } else {
      console.log('Thai birth and strike available. Paid endpoint calls', audio.api.book.paid)
    }
  }
} catch (error) {
  console.error('Live birth unavailable (' + reason(error) + ').')
  process.exitCode = 1
}
