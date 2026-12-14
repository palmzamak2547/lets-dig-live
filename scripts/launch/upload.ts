import { extname } from 'node:path'
import { sha, mime, objectName, type AssetManifest } from './manifest.ts'

export type Session = {jwt:string; buckets?:string[][]}
export type Archive = {map:AssetManifest;read:(name:string)=>Uint8Array}

export async function upload(account:string, batch:Session, source:Archive, transmit:typeof fetch=fetch){
  if(!/^[0-9a-f]{32}$/.test(account)||!batch.jwt)throw Error('Invalid upload session')
  const lookup=new Map(Object.entries(source.map).map(([name,file])=>[file.hash,objectName(name)]))
  const groups=batch.buckets??[]
  if(!groups.length)return {jwt:batch.jwt,uploaded:0,total:0}
  let final='',uploaded=0,total=0
  for(const group of groups){
    const form=new FormData()
    for(const hash of group){
      const path=lookup.get(hash)
      if(!path)throw Error('Upload requested unknown bytes')
      const bytes=Buffer.from(source.read(path)), type=mime[extname(path)]
      if(!type||sha(sha(bytes)+' '+type).slice(0,32)!==hash)throw Error('Release bytes changed')
      form.append(hash,new Blob([bytes.toString('base64')],{type}),hash)
      uploaded++; total+=bytes.length
    }
    const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/assets/upload?base64=true'
    const result=await transmit(url,{
      method:'POST',headers:{Authorization:'Bearer '+batch.jwt},body:form,signal:AbortSignal.timeout(180000),redirect:'error',
    })
    if(!result.ok)throw Error('Asset upload HTTP '+result.status)
    const data=await result.json() as {success?:boolean;result?:{jwt?:string}}
    if(!data.success)throw Error('Cloudflare did not acknowledge the public asset group')
    if(data.result?.jwt)final=data.result.jwt
  }
  if(!final)throw Error('Missing asset completion confirmation')
  return {jwt:final,uploaded,total}
}

