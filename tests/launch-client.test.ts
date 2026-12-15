import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import sharp from 'sharp'
import { ChainClient } from '../src/chain/index.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { requestLimit } from '../src/network.ts'
import { sessionCounter } from '../src/session.ts'
import { localizedShell, linkMeta } from '../src/ui/link.ts'
import { birth, hall, top } from '../src/ui/panels.ts'
import { defaults } from '../src/ui/settings.ts'
import { releaseCheck } from '../src/ui/update.ts'

const delay = () => new Promise<void>(done => setImmediate(done))
const paths = {
  '/share-en.jpg': '/share-en.7dd26098155ac1e7.jpg',
  '/share-th.jpg': '/share-th.6b9f1db1f9f93bed.jpg',
  '/apple-touch.png': '/apple-touch.201a0e56c2c8fde3.png',
  '/lap.mp4': '/lap.4a57f9961607a020.mp4',
}
const origin = 'https://play.example'

test('both share cards use the matching language, immutable images, recorded game and brand notice', async () => {
  const original = await readFile('index.html','utf8')
  let source = original
  for (const lang of ['th','en','th'] as const) {
    const card = linkMeta[lang]
    const markup = localizedShell(source,lang,origin,paths)
    assert.ok(markup.includes('<html lang="' + lang + '"'))
    assert.ok(markup.includes(card.description))
    assert.ok(markup.includes(card.notice))
    assert.ok(markup.includes(card.fallback))
    assert.ok(markup.includes('href="' + paths['/lap.mp4'] + '"'))
    assert.ok(markup.includes('property="og:url" content="' + origin + card.path + '"'))
    assert.equal(markup.split(origin + paths[card.image]).length, 4)
    const linked=[...markup.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g)]
    assert.equal(linked.length,1)
    const item=JSON.parse(linked[0][1])
    assert.equal(item['@type'],'VideoGame')
    assert.equal(item.image,origin+paths[card.image])
    assert.equal(item.url,origin+card.path)
    assert.equal(item.subjectOf,origin+'/project.json')
    assert.ok(markup.includes('href="'+origin+'/llms.txt"'))
    assert.equal(markup.split('property="og:image"').length, 2)
    assert.equal(markup.split('rel="license"').length, 2)
    assert.equal(markup.split('rel="icon"').length, 2)
    assert.ok(!markup.includes('href="/lap.mp4"'))
    assert.ok(!markup.includes('undefined'))
    assert.equal(localizedShell(original,lang,origin,paths),markup)
    source = markup
  }
  assert.throws(() => localizedShell(original,'th','http://example.org',paths))
  assert.throws(() => localizedShell(original,'th',origin,{}))
  assert.throws(() => localizedShell(original,'en',origin,{...paths, '/share-en.jpg':'//foreign.test/image.jpg'}))
  assert.throws(() => localizedShell(original,'en',origin,{...paths, '/share-en.jpg':'/bad"markup'}))
  for(const name of ['/share-th.jpg','/share-en.jpg','/apple-touch.png']){
    const {width,height} = await sharp('public' + name).metadata()
    assert.deepEqual([width,height],name.endsWith('.png')?[180,180]:[1200,630])
  }
})

test('release checks detect a safe update and rollback, ignore malformed failures and coalesce requests', async () => {
  let now = 10
  const current = 'b7a5b4fad2c6acef2386'
  const next = '39dd6e53cdb4f22f9de0'
  const offers:boolean[] = []
  const replies = [Response.json({id:current}),Response.json({id:next}),Response.json({id:next}),
    new Response('not JSON'), Response.json({id:'https://foreign.invalid'}), Response.json({id:current},{status:503}),
    Response.json({id:current})]
  const seen:RequestInit[] = []
  const check = releaseCheck(current, changed => offers.push(changed), async (path,init) => {
    if(path==='/version.json')seen.push(init!)
    await delay()
    return replies.shift()!
  }, () => now)
  await Promise.all([check(), check(), check()])
  assert.equal(seen.length,1)
  assert.equal(seen[0].redirect,'error')
  assert.equal(seen[0].cache,'no-store')
  for(let i=1;i<=6;i++){
    now += 60_001
    await check()
    assert.deepEqual(offers,i===6?[true,false]:[true])
  }
  now+=60_001
  await releaseCheck(current, changed=>offers.push(changed),async()=>{throw Error('Offline')},()=>now)()
  await releaseCheck('', changed=>offers.push(changed),async()=>Response.json({id:next}),()=>now)()
  assert.equal(seen.length,7)
  assert.deepEqual(offers,[true,false])
})

test('per-page session and fault counters contain only one known field each and are optional', async () => {
  const sends:unknown[] = []
  const count = sessionCounter(async (url, init) => {
    sends.push([url,init?.method,init?.mode,init?.redirect,init?.body])
    throw Error('Unreachable')
  })
  count('start')
  count('start')
  count('error')
  count('error')
  await delay()
  assert.deepEqual(sends,['start','error'].map(kind=>['/api/session','POST','same-origin','error',JSON.stringify({kind})]))
  const unavailable = sessionCounter(() => {throw Error('Blocked')})
  assert.doesNotThrow(()=>unavailable('start'))
})

test('old web view without AbortSignal shortcuts still observes cancellation and deadlines', async () => {
  const originals = ['timeout','any'].map(key => [key,Object.getOwnPropertyDescriptor(AbortSignal,key)!] as const)
  try {
    for (const [key] of originals) Object.defineProperty(AbortSignal,key,{value:undefined,configurable:true})
    const session = new AbortController()
    const pending = requestLimit(1000,session.signal)
    assert.equal(pending.aborted,false)
    session.abort()
    assert.equal(pending.aborted,true)
    assert.equal(requestLimit(800,session.signal).aborted,true)
    const deadline = requestLimit(1)
    await new Promise<void>(done=>deadline.addEventListener('abort',()=>done(),{once:true}))
    assert.equal(deadline.aborted,true)
  } finally {
    for (const [key,descriptor] of originals) Object.defineProperty(AbortSignal,key,descriptor)
  }
})

const dna = {version:1 as const,form:0 as const,grade:3,seed:119,alloy:[5,7,4,0]}
const memory = () => {
  const values=new Map<string,string>()
  return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)}}
}

test('public relay holds delay passive checks only, keep explicit etches and recover immediately', async t => {
  const timers = t.mock.method(globalThis,'setTimeout')
  let reads=0
  let reason='reserve'
  const storage=memory()
  const client=new ChainClient(undefined,storage,async ()=>{
    reads++
    return Response.json({status:reason==='network'?'offline':'disabled', reason})
  })
  t.after(()=>client.stop())
  const lastTimer=()=>timers.mock.calls.at(-1)?.arguments[1]
  client.start(true)
  await client.refresh()
  assert.equal(lastTimer(),120_000)
  for(const pause of ['reserve','not-deployed','no-signer','daily-gas']){
    reason=pause
    await client.refresh()
    assert.equal(lastTimer(),120_000)
    const before=reads
    const specimen={...dna,seed:before+700}
    assert.equal(client.discover({...specimen,alloy:[before%15+1,15-before%15,0,0]}),true)
    await delay()
    assert.equal(reads,before)
    assert.equal(client.etch(specimen),true)
    await delay()
    assert.ok(reads>before)
    assert.equal(client.getEtch(specimen)?.reason,pause)
    assert.equal(client.getEtch(specimen)?.status,'retry')
    assert.equal(client.state.lastEtch,undefined)
    assert.equal(lastTimer(),120_000)
  }
  reason='network'
  client.retry()
  await delay()
  assert.equal(lastTimer(),18_000)
  client.stop()
  reason='reserve'
  client.start(false)
  await client.refresh()
  assert.equal(lastTimer(),18_000)
})

test('updates stay out of active dives and a capped etch shows a queue, not a receipt', async () => {
  const profile = fresh(927)
  profile.picks.push({dna,reroll:0})
  profile.equipped=0
  const g = new DigGame(profile,false)
  const net = new ChainClient(undefined,memory(),async()=>Response.json({status:'disabled',reason:'daily-gas'}))
  net.etch(dna)
  await net.refresh()
  const prefs=defaults(false,'en',true,false)
  const ui={g,net,prefs,update:true}
  g.phaseTo('camp')
  assert.match(top(ui),/data-do="update"/)
  g.phaseTo('mine')
  assert.doesNotMatch(top(ui),/data-do="update"/)
  g.phaseTo('birth')
  const en=birth(ui)
  assert.match(en,/Daily limit reached/)
  assert.match(en,/Queued. Keep playing./)
  assert.doesNotMatch(en,/class="qr|data-qr=|Awaiting receipt/)
  prefs.lang='th'
  const th=birth(ui)
  assert.match(th,/โควตาวันนี้เต็มแล้ว/)
  assert.match(th,/เข้าคิวแล้ว เล่นต่อได้เลย/)
  assert.doesNotMatch(th,/data-qr=/)
  net.stop()
})

test('the held relay is distinct from a failed connection before and after joining the queue', async t => {
  const profile=fresh(927)
  profile.picks.push({dna,reroll:0})
  profile.equipped=0
  const g=new DigGame(profile,false)
  let connected=true
  const net=new ChainClient(undefined,memory(),async()=>Response.json(connected?
    {status:'disabled',reason:'reserve'}:{status:'offline',reason:'network'}))
  t.after(()=>net.stop())
  await net.refresh()
  const prefs=defaults(false,'en',true,false)
  const ui={g,net,prefs}
  for(const lang of ['th','en'] as const){
    prefs.lang=lang
    const th=lang==='th'
    g.phaseTo('camp')
    assert.match(top(ui),th?/ในเครื่อง/:/Local/)
    g.phaseTo('birth')
    const form=birth(ui)
    assert.ok(top(ui).includes('aria-label="'+(th?'กลับ':'Back')+'"'))
    assert.match(form,th?/เข้าคิวจารึก/:/Queue on device/)
    assert.match(form,th?/เปลี่ยนชื่อไม่ได้/:/locks the name/)
    g.phaseTo('hall')
    const page=hall(ui)
    for(const label of th?['กลับ','โหลดใหม่']:['Back','Refresh'])assert.ok(page.includes('aria-label="'+label+'"'))
    assert.match(page,th?/พักการจารึก/:/Etching paused/)
    assert.match(page,th?/ขุดต่อได้ตามปกติ/:/You can keep digging/)
    assert.doesNotMatch(page+form,/Offline|ออฟไลน์|<span>…<\/span>/)
  }
  g.phaseTo('birth')
  assert.ok(net.etch(dna))
  await net.refresh()
  assert.match(birth(ui),/Waiting for Testnet gas/)
  assert.doesNotMatch(birth(ui),/data-do="etch"|data-do="rename"/)
  connected=false
  await net.refresh()
  g.phaseTo('hall')
  assert.match(hall(ui),/You can still dig offline/)
  assert.doesNotMatch(hall(ui),/Etching paused/)
})
