import assert from 'node:assert/strict'
import { createServer } from 'node:https'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHandler } from '../server/app.ts'
import { Operations } from '../server/ops.ts'

/** Private HTTPS origin for testing the packaged game and its real response
 * policy. An ephemeral test certificate lives only in memory for this run.
 * No key, allow-list entry or exception is installed on the machine. */
export async function testOrigin(){
  if(process.env.LETSDIG_OFFLINE!=='1')throw new Error('Offline browser checks only')
  const bundled=join(process.env.ProgramFiles||'C:/Program Files','Git','usr','bin','openssl.exe')
  const bin=process.env.LETSDIG_TEST_OPENSSL||(process.platform==='win32'&&existsSync(bundled)?bundled:'openssl')
  const pair=spawnSync(bin,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1',
    '-addext','subjectAltName=IP:127.0.0.1','-keyout','-','-out','-'],{encoding:'utf8',windowsHide:true,timeout:12_000})
  if(pair.status!==0)throw new Error('Could not make the in-memory certificate. Set LETSDIG_TEST_OPENSSL to OpenSSL 3.')
  const key=pair.stdout.match(/-----BEGIN PRIVATE KEY-----[^]*?-----END PRIVATE KEY-----/)?.[0]
  const cert=pair.stdout.match(/-----BEGIN CERTIFICATE-----[^]*?-----END CERTIFICATE-----/)?.[0]
  assert.ok(key&&cert,'Expected a temporary certificate in PEM format')
  let requests=0,failures=0,bytes=0
  const operations=new Operations(()=>{})
  let handler:Awaited<ReturnType<typeof createHandler>>
  const server=createServer({key,cert},(req,res)=>{
    req.headers['x-real-ip']=req.socket.remoteAddress
    req.headers['x-forwarded-proto']='https'
    res.on('finish',()=>{
      requests++
      if(res.statusCode>=400)failures++
      bytes+=Number(res.getHeader('content-length')||0)
    })
    if(handler)void handler(req,res)
    else {res.statusCode=503;res.end()}
  })
  await new Promise<void>((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const close=()=>new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections()})
  try{
    const addr=server.address()
    assert.ok(addr&&typeof addr==='object')
    const origin='https://127.0.0.1:'+addr.port
    handler=await createHandler({mode:'public',origins:origin,operations})
    return {origin,close,stats:()=>({requests,failures,bytes})}
  }catch(e){await close();throw e}
}
