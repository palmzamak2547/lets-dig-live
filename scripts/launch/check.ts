import { writeFileSync } from 'node:fs'
import { localScan } from './secrets.ts'
import { localRelease } from './manifest.ts'
import { audit } from './public-check.ts'

const scanner=localScan()
const mode=process.argv.includes('--cap')?'daily-cap':process.argv.includes('--paused')?'paused':undefined
const report=await audit({files:'dist-public',release:localRelease(),check:scanner.check,mode,meter:process.argv.includes('--meter')})
const proof={...report,scanned:scanner.total(),utc:new Date().toISOString()}
writeFileSync('work/live/ship/check-'+(mode??'cdn')+'.json',JSON.stringify(proof,null,2))
console.log(proof)
