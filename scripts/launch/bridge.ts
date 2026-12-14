import { constants, createCipheriv, createDecipheriv, generateKeyPairSync, privateDecrypt, randomBytes } from 'node:crypto'
import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { checkGate, fetchRelease } from './repository.ts'
import { upload, type Session } from './upload.ts'
import { sha } from './manifest.ts'

// Only encrypted, short-lived envelopes cross the connector boundary.
// A one-use local keypair lives in this process, never on disk or on a command line.
async function transfer(){
  checkGate()
  const base='work/live/ship'
  const {commit,id}=JSON.parse(await readFile(join(base,'source.json'),'utf8'))
  const archive=fetchRelease(commit)
  if(archive.release.id!==id)throw Error('Wrong public version')
  const pending=JSON.parse(await readFile(join(base,'manifest.json'),'utf8'))
  if(sha(JSON.stringify(archive.map))!==sha(JSON.stringify(pending)))throw Error('Unverified remote manifest')
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:3072})
  const request=randomBytes(12).toString('hex')
  const offer={id,commit,pid:process.pid,request,key:publicKey.export({type:'spki',format:'der'}).toString('base64')}
  await writeFile(join(base,'offer.json'),JSON.stringify(offer))
  const file=join(base,request+'.sealed')
  const start=Date.now()
  let payload:Buffer|undefined
  while(!payload && Date.now()-start<150000){
    payload=await readFile(file).catch(()=>undefined)
    if(!payload)await wait(350)
  }
  if(!payload)throw Error('Handshake timeout')
  const {wrapped,iv,box}=JSON.parse(payload.toString())
  const key=privateDecrypt({key:privateKey,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},Buffer.from(wrapped,'base64'))
  const open=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64'))
  const raw=Buffer.from(box,'base64')
  open.setAuthTag(raw.subarray(-16))
  const sealed=Buffer.concat([open.update(raw.subarray(0,-16)),open.final()])
  const job=JSON.parse(sealed.toString()) as {account:string;release:string;session:Session}
  if(job.release!==id)throw Error('Release mismatch')
  const {jwt,uploaded,total}=await upload(job.account,job.session,archive)
  const nonce=randomBytes(12)
  const seal=createCipheriv('aes-256-gcm',key,nonce)
  const reply=Buffer.concat([seal.update(jwt),seal.final(),seal.getAuthTag()])
  key.fill(0)
  await writeFile(join(base,request+'.reply'),JSON.stringify({iv:nonce.toString('base64'),box:reply.toString('base64')}))
  console.log({id,commit,uploaded,total})
}
transfer().catch(e=>{
  console.error(e instanceof Error && /^(?:Asset upload HTTP \d{3}|Handshake timeout|Wrong public version|Missing asset completion confirmation|Unverified remote manifest|Full verification is required for these inputs|Commit the verified local revision first)$/.test(e.message)?e.message:'Asset transfer failed safely')
  process.exitCode=1
})

