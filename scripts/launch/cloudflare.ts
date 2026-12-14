import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { assetConfig, compatibility, database, origin, sha, site } from './manifest.ts'
import { checkGate, fetchRelease } from './repository.ts'
import { upload, type Session } from './upload.ts'
import { localScan } from './secrets.ts'
import { deployment } from '../../server/chain/deployment.ts'

const root='work/live/ship'
async function deploy(){
  checkGate()
  const account=process.env.CLOUDFLARE_ACCOUNT_ID
  const token=process.env.CLOUDFLARE_API_TOKEN
  if(!account||!/^[a-f0-9]{32}$/.test(account)||!token)throw Error('Set the Cloudflare account ID and a scoped deployment token in the private environment file.')
  const api='https://api.cloudflare.com/client/v4/accounts/'+account
  async function request<T>(path:string,method='GET',body?:object){
    const multipart=body instanceof FormData
    const response=await fetch(api+path,{
      method,headers:{Authorization:'Bearer '+token,...(multipart?{}:{'content-type':'application/json'})},
      body:multipart?body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(65000),
    })
    if(!response.ok)throw Error('Deployment HTTP '+response.status)
    const result=await response.json() as {success?:boolean;result:T}
    if(!result.success)throw Error('Missing API confirmation')
    return result.result
  }
  const {commit,id}=JSON.parse(readFileSync(join(root,'source.json'),'utf8'))
  const plan=JSON.parse(readFileSync(join(root,'plan.json'),'utf8'))
  const edge=readFileSync(join(root,'edge.mjs'))
  if(plan.edge!==sha(edge)||plan.id!==id||plan.origin!==origin)throw Error('Untrusted server module')
  localScan().check(edge,'server module')
  const archive=fetchRelease(commit)
  if(archive.release.id!==id)throw Error('Release mismatch')
  const entry='/workers/scripts/'+site
  const [{subdomain},dbs,services]=await Promise.all([
    request<{subdomain:string}>('/workers/subdomain'),
    request<{name:string;uuid:string}[]>('/d1/database?name='+database),
    request<{id:string;tags?:string[]}[]>('/workers/scripts'),
  ])
  const db=dbs.find(d=>d.name===database)
  const existed=services.find(w=>w.id===site)
  if(!db||('https://'+site+'.'+subdomain+'.workers.dev')!==origin||existed&&!existed.tags?.includes('lets-dig-launch'))
    throw Error('Unexpected live environment')
  // Keep the three public pins together across promotions. Adding a key or
  // enabling writes is deliberately outside the release workflow.
  type Binding = {name:string;type:string;text?:string}
  const keys=['KUB_HALL','KUB_MINTER','KUB_RESERVE_WEI']
  const current=existed?(await request<{bindings:Binding[]}>(entry+'/settings')).bindings:[]
  const pins=current.filter(b=>keys.includes(b.name))
  if(pins.length){
    const d=deployment()
    const expected=[d?.hall.address,d?.relayer,d?.reserveWei]
    if(!d?.hall.verified||!d.probe.verified||pins.length!==keys.length||
      !keys.every((name,i)=>pins.some(b=>b.name===name&&b.type==='plain_text'&&b.text===expected[i])))
      throw Error('Unexpected live environment')
  }
  const policy=await request<{results:{paused:number;credit_limit:number;gas_limit_gwei:number}[]}[]>('/d1/database/'+db.uuid+'/query','POST',{
    sql:'SELECT paused,credit_limit,gas_limit_gwei FROM policy WHERE id=1'
  })
  const state=policy[0]?.results[0]
  if(!state||state.paused!==1||state.credit_limit||state.gas_limit_gwei)throw Error('Pause spending and set caps to zero before promotion.')
  async function put(jwt?:string){
    const form=new FormData()
    const data={
      main_module:'edge.mjs', compatibility_date:compatibility,compatibility_flags:['fetch_redirect_error'],
      tags:['lets-dig-launch','client-'+id],keep_bindings:['secret_text'],
      observability:{enabled:false},bindings:[
        {name:'DB',type:'d1',id:db!.uuid},
        ...(existed||jwt?[{name:'ASSETS',type:'assets'}]:[]),
        {name:'GAME_ORIGIN',type:'plain_text',text:origin},{name:'RELEASE_ID',type:'plain_text',text:id},
        ...pins.map(({name,text})=>({name,type:'plain_text',text})),
        ...(!existed&&!jwt?[{name:'DEVICE_SECRET',type:'secret_text',text:randomBytes(32).toString('hex')}]:[]),
      ],
      ...(jwt?{assets:{jwt,config:assetConfig(Object.keys(archive.map))}}:existed?{keep_assets:true}:{}),
    }
    form.set('metadata',new Blob([JSON.stringify(data)],{type:'application/json'}))
    form.set('edge.mjs',new Blob([new Uint8Array(edge)],{type:'application/javascript+module'}),'edge.mjs')
    return request<{id:string;deployment_id?:string}>(entry,'PUT',form)
  }
  const start=Date.now()
  const service=await put()
  const session=await request<Session>(entry+'/assets-upload-session','POST',{manifest:archive.map})
  const files=await upload(account,session,archive)
  const client=await put(files.jwt)
  await request(entry+'/subdomain','POST',{enabled:true,previews_enabled:false})
  const result={id,commit,origin,service:service.deployment_id,client:client.deployment_id,
    uploaded:files.uploaded,seconds:(Date.now()-start)/1000}
  writeFileSync(join(root,'deployed.json'),JSON.stringify(result))
  console.log(result)
}

deploy().catch(e=>{
  const safe=e instanceof Error&&/^(?:Deployment HTTP \d{3}|Asset upload HTTP \d{3}|Unexpected live environment|Set the Cloudflare|Pause spending|Full verification is required|Commit the verified)/.test(e.message)
  console.error(safe?e.message:'Deployment stopped before a complete release was confirmed. Check the target and deployment history.')
  process.exitCode=1
})
