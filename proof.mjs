import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import console from 'node:console'
import process from 'node:process'
import { join } from 'node:path'

// Only sanitized measurements. No browser storage, cookies, headers, images or keys.
const dir=process.argv[2]
for(const file of readdirSync(dir).filter(s=>/^(?:prod-\d+|players)\.json$/.test(s))){
  const data=readFileSync(join(dir,file),'utf8')
  if(/(?:Bearer |(?:sk|pk)_[\da-zA-Z_-]{18}|privateKey|__Host-ld=|\.env\b|[A-Za-z0-9]{28}\.[A-Za-z0-9_-]{24}\.)/i.test(data))throw Error('Unexpected private material')
  const value=JSON.parse(data)
  if(!Array.isArray(value.results)&&!(file==='players.json'&&value.players?.length===20))throw Error('Unexpected report')
  const bytes=gzipSync(data).toString('base64')
  for(let i=0;i<bytes.length;i+=3200)console.log('LDMEASURE',process.env.GITHUB_JOB,process.env.ENGINE??'load',process.env.SIZE??'twenty',file,i,bytes.slice(i,i+3200))
}
