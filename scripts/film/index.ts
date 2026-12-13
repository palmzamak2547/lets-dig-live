import { execFileSync } from 'node:child_process'
import { take } from './play.ts'
import { title } from './title.ts'
import { assemble } from './assemble.ts'

execFileSync('ffmpeg',['-version'],{windowsHide:true,stdio:'ignore'})
if(!process.argv.includes('--edit-only')){
  for(const id of ['run','brass','hush','entry'] as const)await take(id)
}
await title()
assemble()
