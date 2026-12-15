import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { branch, isShell, localRelease, origin, repo, sha, verifyStatic, type Inventory, type Release } from './manifest.ts'
import { localScan } from './secrets.ts'
import { revision } from './inputs.ts'

const ship='work/live/ship'
const bare=resolve('work/live/cdn.git')
const bytes=(file:string)=>readFileSync(file)
const text=(file:string)=>readFileSync(file,'utf8')
const auth='https://github.com/'+repo+'.git'
const development=['codex','source'].join('/')
function child(cmd:string,args:string[],input?:Buffer){
  try{
    return execFileSync(cmd,args,{
      input,windowsHide:true,encoding:'buffer',maxBuffer:130*1024*1024,stdio:['pipe','pipe','pipe'],
      env:{...process.env,GH_PROMPT_DISABLED:'1',GIT_TERMINAL_PROMPT:'0',GIT_TRACE:'0',GIT_TRACE_CURL:'0',GH_DEBUG:''},
    })
  }catch(cause){
    const {status,stderr}=cause as {status:number;stderr?:Buffer}
    const step=args.find(v=>['api','fetch','init','push','repo','fast-import','show','ls-tree','rev-list','rev-parse'].includes(v))
    const msg=stderr?.toString()??''
    const hint=msg.match(/HTTP [45]\d\d|non-fast-forward|Permission denied|SSL certificate problem|Authentication failed|no credentials|workflow scope|repository creation failed|invalid refspec|could not resolve host|unable to access|already exists|unexpected end of file|not a fast-forward|bad object|unknown option/i)?.[0]
    // Retain the cause for programmatic callers. Only the bounded message reaches the console.
    throw Error([cmd,step??'operation',status,hint??'failed'].join(' '),{cause})
  }
}
const gh=(...args:string[])=>child('gh',args).toString().trim()
const git=(...args:string[])=>child('git',['--git-dir',bare,'-c','credential.helper=','-c','credential.helper=!gh auth git-credential',...args]).toString().trim()
export const pinned = (s:string)=>/^[0-9a-f]{40}$/.test(s)
const revisionFile='release.json'
const ref=['refs','heads',branch].join('/')
const liveRoot='/repos/'+repo

function runnerPackages(){
  type Module={version:string;integrity:string;resolved:string;dependencies?:Record<string,string>;optionalDependencies?:Record<string,string>}
  const source=JSON.parse(text('package-lock.json')).packages as Record<string,Module>
  const deps:Record<string,string>={}
  const subset:Record<string,Module>={}
  function visit(name:string){
    const path='node_modules/'+name
    if(subset[path])return
    const item=source[path]
    if(!item?.integrity||!item.resolved.startsWith('https://registry.npmjs.org/'))throw Error('Unpinned verification package')
    subset[path]=item
    Object.keys({...item.dependencies,...item.optionalDependencies}).forEach(visit)
  }
  for(const name of ['fflate','playwright-core','tsx','typescript']){
    visit(name)
    deps[name]=source['node_modules/'+name].version
  }
  const pkg={name:'lets-dig-public-checks',version:'1.0.0',private:true,type:'module',devDependencies:deps,allowScripts:{esbuild:false,fsevents:false}}
  return [pkg,{name:pkg.name,version:pkg.version,lockfileVersion:3,requires:true,packages:{'':pkg,...subset}}]
}

export function approvedPacket(){
  const release=localRelease(), guard=localScan()
  const map=new Map<string,Buffer>()
  const add=(name:string,data:Buffer|string)=>{
    if(map.has(name)||!/^[-a-zA-Z0-9_./]+$/.test(name)||name.includes('..'))throw Error('Unexpected deployment path')
    guard.check(data,name)
    map.set(name,Buffer.from(data))
  }
  // Only the content served by the CDN and the independent launch checks.
  // No server, key material, private history, captures or development tree.
  verifyStatic(release,key=>bytes(join('dist-public',key)),guard.check)
  for(const key of Object.keys(release.objects))add('cdn/'+key,bytes(join('dist-public',key)))
  add('.github/workflows/check.yml',bytes('scripts/launch/live.yml'))
  for(const path of ['scripts/first-meter.js','scripts/writing.ts',...['lap','journey','deep','evidence'].map(x=>'scripts/prod/'+x+'.ts')]){
    add(path,bytes(path))
  }
  add('proof.mjs',bytes('scripts/launch/proof.mjs'))
  for(const path of ['src/audio/paths.ts','src/discovery.ts','scripts/launch/public-check.ts'])add(path,bytes(path))
  add('llms.txt',bytes('dist-public/llms.txt'))
  add('project.json',bytes('dist-public/project.json'))
  add('project.schema.json',bytes('dist-public/project.schema.json'))
  add('scripts/check-project.mjs',bytes('scripts/check-project.mjs'))
  add('players.mjs',bytes('work/live/load/players.mjs'))
  const [pkg,lock]=runnerPackages()
  add('package.json',JSON.stringify(pkg,null,2))
  add('package-lock.json',JSON.stringify(lock,null,2))
  add('README.md',[
    "# Let's Dig", '', '[Play the four-note challenge]('+origin+'/?song=k37888936-s481659466-u&lang=en) or [start a new round]('+origin+'/?song=mainnet&lang=en).', '',
    'Strike the anvil four times. Watch the gems, repeat the melody, then dive and press Ping to find ore. No wallet required.', '',
    '[Project guide](llms.txt), [game data](project.json), [JSON Schema](project.schema.json) and [source](https://github.com/'+repo+'/tree/'+development+'). Run `node scripts/check-project.mjs` for an offline replay.', '',
    '[ทำนอง KUB Mainnet]('+origin+'/?song=mainnet&lang=th) และ [โจทย์อ้างอิง]('+origin+'/?song=k37888936-s481659466-u&lang=th)', '',
    '[เล่นเกม]('+origin+') และ [ลองทำนองจาก KUB Testnet]('+origin+'/?song=live)', '', '[Play in English]('+origin+'/en)', '',
    '## อยากแก้เกม เริ่มตรงนี้', '',
    '**[เปิดโค้ดเกม](https://github.com/'+repo+'/tree/'+development+')** และ [คู่มือทีมภาษาไทย](https://github.com/'+repo+'/blob/'+development+'/CONTRIBUTING.md)', '',
    'ใช้ Node.js 24 และ Git เปิดเทอร์มินัลแล้วรันสามบรรทัดนี้ได้เลย ไม่ต้องใช้คีย์', '',
    '```sh','git clone -b '+development+' '+auth+' lets-dig','cd lets-dig','npm run team','```','',
    'ถ้าโคลนสาขานี้มาแล้ว ให้ตรวจงานค้างด้วย `git status` เมื่อพร้อมจึงใช้ `git fetch origin` แล้ว `git switch '+development+'` เลือกฐาน Pull Request เป็น `'+development+'`', '',
    '## Release files','',
    'This branch supplies the Cloudflare production site and browser checks. Its public files are content addressed.',
    'A game by Tipjai. Mascots belong to KUB Chain and ElevenLabs.',
    'The melody uses public Mainnet data. A duet needs a confirmed Mainnet receipt. Pick requests stay in a separate local Testnet queue.',
    '', 'The game authors and brand owners retain their rights. Third-party license information is linked from the game.', '',
  ].join('\n'))
  return {map,release}
}

export function checkGate(){
  const gate=JSON.parse(text('work/live/gate.json'))
  if(!gate.ok || gate.stamp!==revision() || !gate.details.every((v:{status:number})=>v.status===0))
    throw Error('Full verification is required for these inputs')
  if(child('git',['status','--porcelain']).length)throw Error('Commit the verified local revision first')
  return gate.utc as string
}

export function fetchRelease(commit:string){
  if(!pinned(commit))throw Error('Unknown delivery revision')
  const zip=child('gh',['api',liveRoot+'/zipball/'+commit])
  const objects=new Map<string,Uint8Array>()
  for(const [path,data] of Object.entries(unzipSync(zip))){
    const name=path.slice(path.indexOf('/')+1)
    if(path.endsWith('/'))continue
    if(objects.has(name)||name.includes('..')||name.startsWith('/'))throw Error('Invalid deployment archive')
    objects.set(name,data)
  }
  const read=(name:string)=>{
    const data=objects.get(name)
    if(!data)throw Error('Missing release object '+name)
    return data
  }
  const release=JSON.parse(Buffer.from(read(revisionFile)).toString()) as Release
  const guard=localScan()
  const map=verifyStatic(release,k=>read('cdn/'+k),guard.check)
  for(const [name,data] of objects){
    if(name.startsWith('cdn/')&&!Object.hasOwn(release.objects,name.slice(4)))throw Error('Unexpected file in remote deployment')
    guard.check(Buffer.from(data),name)
  }
  return {release,map,read:(name:string)=>read('cdn/'+name),files:objects.size}
}

function publish(){
  const {map,release}=approvedPacket()
  const launch=process.argv.includes('--publish')
  if(!launch){
    console.log({dryRun:true,id:release.id,files:map.size+1,bytes:[...map.values()].reduce((a,b)=>a+b.length,0)})
    return
  }
  const verified=checkGate()
  if(gh('api','/user','--jq','.login')!==repo.split('/')[0])throw Error('Wrong deployment account')
  const start=Date.now()
  const remoteClock=new Date().toISOString()
  mkdirSync(bare,{recursive:true})
  if(!existsSync(join(bare,'HEAD')))child('git',['init','--bare','--initial-branch='+branch,bare])
  let prior=''
  try{prior=gh('api',liveRoot+'/commits/'+encodeURIComponent(branch),'--jq','.sha')}
  catch{
    const label='Public Cloudflare release and browser verification for Lets Dig'
    if(process.argv.includes('--resume-empty')){
      const info=JSON.parse(gh('api',liveRoot))
      if(info.description!==label||info.full_name!==repo||info.size!==0||!info.permissions?.admin||
        gh('api',liveRoot+'/branches','--jq','length')!=='0')throw Error('Unrecognized empty repo')
    }else{
      if(!process.argv.includes('--create'))throw Error('No existing production branch')
      // Creation fails if the repository already exists. Never write into an unrelated branch.
      gh('repo','create',repo,'--public','--disable-issues','--disable-wiki','--description',label)
    }
  }
  if(prior){
    if(!pinned(prior))throw Error('Bad prior revision')
    git('fetch','--no-tags',auth,ref)
    if(git('rev-parse','FETCH_HEAD')!==prior)throw Error('Deployment branch moved')
    const prev=JSON.parse(git('show',prior+':'+revisionFile)) as Release
    if(!/^[a-f0-9]{20}$/.test(prev.id)||!prev.objects)throw Error('Unrecognized release history')
    const old:Inventory={}
    for(const [name,file] of Object.entries(prev.objects)){
      if(isShell(name))continue
      const next=release.objects[name]
      if(next && next.sha256!==file.sha256)throw Error('An immutable file changed')
      if(!next)old[name]=file
    }
    // Retain every previously published immutable URL for tabs still in flight.
    release.objects={...old,...release.objects}
  }
  map.set(revisionFile,Buffer.from(JSON.stringify(release)))
  const parts:Buffer[]=[Buffer.from('commit '+ref+'\ncommitter Let\'s Dig Release <release@users.noreply.github.com> '+Math.floor(Date.now()/1000)+' +0000\ndata 27\nDeploy '+release.id+'\n'+(prior?'from '+prior+'\n':''))]
  for(const [path,content] of map){
    parts.push(Buffer.from('M 100644 inline '+path+'\ndata '+content.length+'\n'),content,Buffer.from('\n'))
  }
  parts.push(Buffer.from('\ndone\n'))
  child('git',['--git-dir',bare,'fast-import','--quiet'],Buffer.concat(parts))
  const commit=git('rev-parse',ref)
  const list=git('ls-tree','-r','--name-only',commit).split('\n')
  const expected=[...map.keys(),...Object.keys(release.objects).map(k=>'cdn/'+k)]
  if(list.length!==new Set(expected).size || list.some(name=>!expected.includes(name)))throw Error('Unexpected release tree')
  if(git('rev-list','--parents','-1',commit)!==[commit,prior].filter(Boolean).join(' '))throw Error('Unexpected history')
  console.log({event:'delivery-commit',utc:remoteClock,verified,commit,id:release.id})
  git('push','--no-follow-tags',auth,commit+':'+ref)
  if(gh('api',liveRoot+'/commits/'+encodeURIComponent(branch),'--jq','.sha')!==commit)throw Error('Missing remote revision')
  const packet=fetchRelease(commit)
  if(sha(JSON.stringify(packet.release))!==sha(JSON.stringify(release)))throw Error('Manifest mismatch')
  writeFileSync(join(ship,'source.json'),JSON.stringify({commit,prior,id:release.id,verified,utc:remoteClock,files:packet.files}))
  writeFileSync(join(ship,'manifest.json'),JSON.stringify(packet.map))
  console.log({event:'checked-remote',commit,items:packet.files,seconds:(Date.now()-start)/1000})
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{publish()}catch(e){
    console.error(e instanceof Error && !('cmd' in e)? e.message:'Delivery command failed without publishing credentials.')
    process.exitCode=1
  }
}
