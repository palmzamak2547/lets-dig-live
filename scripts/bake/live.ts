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
    // A single fixed current-version alloy exercises all three strata without
    // purchasing another signature on a subsequent verification.
    const result = await audio.birth({
      version: 2, form: 1, grade: 4, alloy: [1, 0, 0, 0, 2, 0, 0, 0, 9, 0, 4, 0], seed: 25925
    }, 'th')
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
