import { spawnSync } from 'node:child_process'
import process from 'node:process'
import console from 'node:console'

let failed=false
for(const [name,script] of [['Live birth','scripts/bake/live.ts'],['KUB Testnet etch','scripts/chain/live.ts']]) {
  console.log('\n'+name)
  const result=spawnSync(process.execPath,['--env-file-if-exists=.env','--import','tsx',script],{stdio:'inherit'})
  if (result.status!==0) failed=true
}
if(failed)process.exitCode=2
