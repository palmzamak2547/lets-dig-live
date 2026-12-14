import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { D1Database } from '@cloudflare/workers-types'
import { MODEL, PRICE } from '../server/audio/provider.ts'
import { SIGNATURE_CREDITS, signature, signatureClip, signatureDNA } from '../server/edge/signature.ts'
import { handle } from '../server/edge/worker.ts'
import { ORES } from '../src/core/dna.ts'

const now = Date.parse('2026-12-14T16:59:59.500Z')
const token = 'synthetic-transport-only'
const birth = { lang:'th', dna:{ version:2, form:0, grade:2, seed:11, alloy:[10,6,...Array<number>(10).fill(0)] } }
const another = (form: number) => ({...birth,dna:{...birth.dna,form}})
const schema = readFileSync('server/edge/schema.sql','utf8')

// Run the actual D1 constraints and hold triggers with no disk or network.
function fixture(t: TestContext) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(schema)
  function prepare(query: string) {
    const bind = (...values: (SQLInputValue | ArrayBuffer)[]) => {
      const args = values.map(v => v instanceof ArrayBuffer ? new Uint8Array(v) : v)
      const numbered = Object.fromEntries(args.map((v,i) => ['?' + (i+1),v]))
      const stmt = sql.prepare(query)
      return {
        run() {
          const results = /\?\d/.test(query) ? stmt.all(numbered) : stmt.all(...args)
          return {results,success:true,meta:sql.prepare('SELECT changes() AS changes').get()}
        },
        first() {
          const result = stmt.get(...args)
          if (result?.audio instanceof Uint8Array) return {audio:Array.from(result.audio)}
          return result ?? null
        }
      }
    }
    return { bind, ...bind() }
  }
  const db = { prepare, batch(tasks: { run(): unknown }[]) {
    sql.exec('BEGIN IMMEDIATE')
    try {
      const result = tasks.map(task => task.run())
      sql.exec('COMMIT')
      return result
    } catch (error) {
      sql.exec('ROLLBACK')
      throw error
    }
  }} as unknown as D1Database
  const allow = (credits: number) => sql.prepare('UPDATE policy SET paused=0, credit_limit=?').run(credits)
  const spent = () => Object.values(sql.prepare(
    'SELECT count(*),coalesce(sum(credits),0),coalesce(sum(gas_gwei),0) FROM holds').get()!)
  return {sql,db,allow,spent}
}

// Empty MPEG side information produces silent frames. Include variable padding
// and optional tags as in a 1.2 second encoded strike.
const audio = Uint8Array.from(Buffer.concat(Array.from({length:47},(_,i) => {
  const bytes = Buffer.alloc(417 + (i % 2))
  bytes.set([255,251,144 + (i % 2) * 2,100])
  return bytes
})))
const digest = createHash('sha256').update(audio).digest('hex')
const success = {fallback:false, signature:'/api/audio/clip/' + digest + '.mp3'}
const response = (body: BodyInit = audio, headers: Record<string,string> = {}, status = 200) =>
  new Response(body,{status,headers:{'content-type':'audio/mpeg',...headers}})

test('rejects extra statements, provider options, invented statistics and malformed DNA before charging',async t => {
  const {db,allow,spent} = fixture(t)
  allow(480)
  let calls = 0
  const send = async () => { calls++; return response() }
  const invalid = [null,[],{},Object.create(birth),{...birth,lang:'fr'}, {...birth,lang:['th']},
    ...['prompt','firstWords','coins','duration_seconds','url','recipe'].map(field => ({...birth,[field]:'ignored'})),
    ...[{power:1},{trait:'purity'},{version:3},{version:1},{grade:0},{grade:6},{seed:2**32},{seed:-1},
      {form:3},{form:0.5},{alloy:[16]},{alloy:[16,1,...Array(10).fill(0)]},
      {alloy:[15.5,0.5,...Array(10).fill(0)]},{alloy:Object.assign([...birth.dna.alloy],{prompt:'text'})}
    ].map(fields => ({...birth,dna:{...birth.dna,...fields}}))]
  for (const value of invalid) {
    assert.equal(signatureDNA(value),undefined)
    assert.deepEqual(await signature(db,now,value,false,token,send),{fallback:true,reason:'invalid'})
  }
  assert.deepEqual(spent(),[0,0,0])
  assert.equal(calls,0)
})

test('zero cap, paused switch, missing key, replay and a missing journal cannot transmit',async t => {
  const {db,sql,allow,spent} = fixture(t)
  let calls = 0
  const attempt = (replay = false, key = token) => signature(db,now,birth,replay,key,async () => {
    calls++
    return response()
  })
  allow(0)
  assert.ok((await attempt()).fallback)
  allow(SIGNATURE_CREDITS - 1)
  assert.ok((await attempt()).fallback)
  allow(SIGNATURE_CREDITS)
  assert.ok((await attempt(false,'')).fallback)
  assert.ok((await attempt(false,'bad\nheader')).fallback)
  assert.deepEqual(await attempt(true),{fallback:true,reason:'cache-miss'})
  sql.exec('UPDATE policy SET paused=1')
  assert.ok((await attempt()).fallback)
  allow(SIGNATURE_CREDITS)
  sql.exec('DROP TABLE usage')
  assert.ok((await attempt()).fallback)
  assert.equal(calls,0)
  assert.deepEqual(spent(),[0,0,0])
})

test('a historical DNA lookup can succeed even when the current forge cannot make that alloy',async t => {
  const {db,sql,allow,spent} = fixture(t)
  allow(480)
  let calls = 0
  const send = async () => { calls++; return response() }
  const alloy = [5,...Array<number>(11).fill(1)]
  const historical = {...birth,dna:{...birth.dna,alloy}}
  assert.ok(signatureDNA(historical))
  for (const weights of [alloy,[1,15,...Array(10).fill(0)]]) {
    const invalid = {...birth,dna:{...birth.dna,alloy:weights}}
    assert.deepEqual(await signature(db,now,invalid,false,token,send),{fallback:true,reason:'invalid'})
  }
  assert.deepEqual(spent(),[0,0,0])
  const ref = createHash('sha256').update(JSON.stringify(['sound',0,alloy])).digest('hex')
  sql.prepare('INSERT INTO usage(day) VALUES(1)').run()
  sql.prepare('INSERT INTO holds VALUES(?,1,48,0)').run(ref)
  sql.prepare('INSERT INTO signatures VALUES(?,?,?)').run(ref,digest,audio)
  assert.deepEqual(await signature(db,now,historical,true,undefined,send),success)
  assert.equal(calls,0)
  assert.deepEqual(spent(),[1,48,0])
})

test('a server quote precedes one fixed request and the cache survives new grades, languages, rolls and versions',async t => {
  const {db,sql,allow,spent} = fixture(t)
  allow(480)
  let calls = 0
  const tag = new Uint8Array(128)
  tag.set([84,65,71])
  const tagged = new Uint8Array([73,68,51,4,0,0,0,0,0,3,1,2,3,...audio,...tag])
  const send: typeof fetch = async (url,options) => {
    calls++
    assert.deepEqual(spent(),[1,48,0])
    assert.equal(sql.prepare('SELECT credits FROM usage').get()?.credits,48)
    assert.match(String(sql.prepare('SELECT ref FROM holds').get()?.ref),/^[0-9a-f]{64}$/)
    assert.equal(String(url),'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128')
    assert.equal(options?.method,'POST')
    assert.equal(options?.redirect,'error')
    assert.equal(options?.signal?.aborted,false)
    const headers = new Headers(options?.headers)
    assert.equal(headers.get('xi-api-key'),token)
    assert.equal(headers.get('content-type'),'application/json')
    assert.equal(headers.get('accept'),'audio/mpeg')
    assert.deepEqual(JSON.parse(String(options?.body)),{
      text:'One dry pick strike on crystal, sharp and close. Alloy by weight, 62.5% Chimeglass at C4, 37.5% Sunbrass at E4. Root C4, harmony overtones. No voice, music or ambience.',
      model_id:MODEL.effect, duration_seconds:1.2, loop:false, prompt_influence:0.65
    })
    return response(tagged,{'content-length':String(tagged.length),'character-cost':'47.20'})
  }
  assert.equal(SIGNATURE_CREDITS,PRICE.effect(1.2))
  assert.deepEqual(await signature(db,now,birth,false,token,send),success)
  const legacy = {lang:'en',dna:{...birth.dna,version:1,grade:5,seed:0xffffffff,alloy:[10,6,0,0]}}
  assert.deepEqual(await signature(db,now+1000,legacy,false,token,send),success)
  sql.exec('UPDATE policy SET paused=1')
  assert.deepEqual(await signature(db,now+1000,birth,true,undefined,send),success)
  assert.deepEqual(await signatureClip(db,digest),audio)
  assert.equal(await signatureClip(db,digest.toUpperCase()),null)
  assert.equal(await signatureClip(db,'0'.repeat(64)),null)
  assert.deepEqual(spent(),[1,48,0])
  assert.equal(calls,1)
  const corrupt = audio.slice()
  corrupt[83]++
  sql.prepare('UPDATE signatures SET audio=?').run(corrupt)
  assert.equal(await signatureClip(db,digest),null)
  sql.exec('DROP TABLE signatures')
  assert.equal(await signatureClip(db,digest),null)
})

test('forms and every ore pitch come from the game, with finite holds across concurrent requests',async t => {
  const {db,allow,spent} = fixture(t)
  allow(192)
  const prompts: string[] = []
  const send: typeof fetch = async (_,options) => {
    prompts.push(JSON.parse(String(options?.body)).text)
    return response()
  }
  const drill = {...birth,dna:{...birth.dna,form:1,alloy:[0,0,0,0,0,0,0,0,0,0,0,16]}}
  const hammer = {...birth,dna:{...birth.dna,form:2,alloy:[...Array(8).fill(2),0,0,0,0]}}
  const deeper = {...birth,dna:{...birth.dna,form:2,alloy:[...Array(8).fill(0),4,4,4,4]}}
  const requests = Array.from({length:16},(_,seed) => ({...drill,dna:{...drill.dna,seed}}))
  await Promise.all(requests.map(value => signature(db,now,value,false,token,send)))
  assert.equal(prompts.length,1)
  assert.match(prompts[0],/^A drill .*100% Last Light at E♭4\. Root E♭4, purity/)
  assert.deepEqual(await signature(db,now,hammer,false,token,send),success)
  assert.match(prompts[1],/^One heavy hammer .*Root C4, discord/)
  assert.deepEqual(await signature(db,now,deeper,false,token,send),success)
  for (const ore of ORES) assert.ok(prompts.some(p => p.includes(ore.en + ' at ' + ore.note)))
  await Promise.all([birth,another(1),another(2)].map(value => signature(db,now,value,false,token,send)))
  assert.deepEqual(spent(),[4,192,0])
  assert.equal(prompts.length,4)
})

test('a dropped provider response or failed cache write never bills again, even on a later day',async t => {
  const {db,sql,allow,spent} = fixture(t)
  allow(480)
  sql.exec("CREATE TRIGGER deny_insert BEFORE INSERT ON signatures BEGIN SELECT RAISE(ABORT,'test'); END;")
  let calls = 0
  const send = async () => {
    if (++calls === 1) throw new Error(token)
    return response()
  }
  for (const input of [birth,another(1)]) {
    assert.deepEqual(await signature(db,now,input,false,token,send),{fallback:true,reason:'unavailable'})
    const alias = {lang:'en',dna:{...input.dna,grade:5,seed:0xffffffff}}
    assert.ok((await signature(db,now+1000,alias,false,token,send)).fallback)
  }
  assert.equal(calls,2)
  assert.deepEqual(spent(),[2,96,0])
  assert.equal(sql.prepare('SELECT * FROM signatures').get(),undefined)
})

test('a lost D1 acknowledgement keeps the committed hold and sends nothing',async t => {
  const {db,allow,spent} = fixture(t)
  allow(480)
  const commit = db.batch.bind(db)
  t.mock.method(db,'batch',async (tasks: Parameters<typeof commit>[0]) => {
    await commit(tasks)
    throw new Error('receipt lost')
  },{times:1})
  let calls = 0
  const send = async () => { calls++; return response() }
  for (const time of [now,now+1000]) assert.ok((await signature(db,time,birth,false,token,send)).fallback)
  assert.equal(calls,0)
  assert.deepEqual(spent(),[1,48,0])
})

test('bad status, encoding, length, content and redirects cannot enter the cache or leak response data',async t => {
  const {db,allow,spent,sql} = fixture(t)
  allow(2400)
  const wrongRate = audio.slice()
  wrongRate[2] = 148
  const echo = audio.slice()
  echo.set(new TextEncoder().encode(token),90)
  const responses = [
    response(audio,{},429), response(audio,{location:'https://example.invalid/'},302),
    Object.defineProperty(response(),'redirected',{value:true}),
    Object.defineProperty(response(),'url',{value:'https://other.example/'}),
    response(audio,{'content-type':'text/plain'}),response(audio,{'content-length':'90000'}),
    response(audio,{'content-length':'1234'}),response(new Uint8Array(32769)),
    response(new ReadableStream({start(s) { s.enqueue(audio); s.enqueue(audio); s.close() }})),
    response(token),response(audio.slice(0,417)),response(audio.slice(0,-1)),
    response(wrongRate),response(echo),response(new Uint8Array([73,68,51,4,0,0,0,0,255,0,...audio]))
  ]
  for (const [i,res] of responses.entries()) {
    const value = {...birth,dna:{...birth.dna,form:i%3,alloy:ORES.map((_,id) => id === Math.floor(i/3) ? 16 : 0)}}
    assert.deepEqual(await signature(db,now,value,false,token,async () => res),{fallback:true,reason:'unavailable'})
  }
  assert.deepEqual(spent(),[responses.length,responses.length*48,0])
  assert.equal(sql.prepare('SELECT * FROM signatures').get(),undefined)
})

test('the deadline covers a stalled body and the one reservation remains charged',async t => {
  const {db,allow,spent} = fixture(t)
  allow(480)
  t.mock.timers.enable({apis:['setTimeout']})
  let aborted = false
  const send: typeof fetch = async (_,options) => response(new ReadableStream({
    pull(stream) {
      t.mock.timers.tick(12_000)
      aborted = !!options?.signal?.aborted
      stream.enqueue(audio)
      stream.close()
    }
  }))
  assert.ok((await signature(db,now,birth,false,token,send)).fallback)
  assert.ok(aborted)
  assert.deepEqual(spent(),[1,48,0])
})

test('a higher price pauses new spending and records the excess on the original day',async t => {
  const {sql,db,allow,spent} = fixture(t)
  allow(480)
  let calls = 0
  const send = async () => { calls++; return response(audio,{'character-cost':'48.1'}) }
  assert.ok((await signature(db,now,birth,false,token,send)).fallback)
  assert.equal(sql.prepare('SELECT paused FROM policy').get()?.paused,1)
  assert.equal(sql.prepare('SELECT credits FROM usage').get()?.credits,49)
  assert.ok((await signature(db,now+1000,another(1),false,token,send)).fallback)
  assert.equal(calls,1)
  assert.deepEqual(spent(),[1,49,0])
})

function routes(t: TestContext, send: typeof fetch) {
  // Keep provider reservation and request admission on the same fixture
  // day even when the test machine has passed Bangkok midnight.
  t.mock.method(Date,'now',()=>now)
  t.mock.method(globalThis,'fetch',send)
  const {db,sql,allow,spent} = fixture(t)
  const origin = 'https://game.example'
  const env = {
    DB:db, DEVICE_SECRET:'test-device'.repeat(4), GAME_ORIGIN:origin,
    RELEASE_ID:'test', ELEVENLABS_API_KEY:token
  }
  let cookie = ''
  async function call(path: string, data?: unknown, method = data === undefined ? 'GET' : 'POST', source = origin) {
    const req = new Request(origin+path,{
      method, body:JSON.stringify(data),
      headers:{ origin:source,cookie,'cf-connecting-ip':'192.0.2.49','content-type':'application/json' }
    })
    const res = await handle(req,env,now)
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return res
  }
  return {call,sql,env,allow,spent}
}

test('the Worker serves first-party cached MP3 bytes under the same admission gate and keeps speech local',async t => {
  let calls = 0
  const {call,sql,env,allow,spent} = routes(t,async () => { calls++; return response() })
  allow(96)
  env.ELEVENLABS_API_KEY = ''
  assert.deepEqual(await (await call('/api/audio/status')).json(),{enabled:false})
  env.ELEVENLABS_API_KEY = token
  assert.deepEqual(await (await call('/api/audio/status')).json(),{enabled:true})
  const first = await call('/api/audio/birth',birth)
  assert.equal(first.status,200)
  assert.deepEqual(await first.json(),success)
  assert.deepEqual(await (await call('/api/audio/birth',{...birth,lang:'en'})).json(),success)
  const echo = await call('/api/audio/echo',{kind:'haul',lang:'th'})
  assert.deepEqual(await echo.json(),{fallback:true,reason:'recorded'})
  assert.equal((await call('/api/audio/birth',{...birth,prompt:'speech'})).status,400)
  sql.exec('UPDATE policy SET paused=1')
  assert.deepEqual(await (await call('/api/audio/replay',birth)).json(),success)
  assert.deepEqual(await (await call('/api/audio/birth',another(1))).json(),{fallback:true,reason:'paused'})
  const clip = await call(success.signature)
  assert.equal(clip.status,200)
  assert.equal(clip.headers.get('content-type'),'audio/mpeg')
  assert.equal(clip.headers.get('content-length'),String(audio.length))
  assert.equal(clip.headers.get('x-content-type-options'),'nosniff')
  assert.match(clip.headers.get('cache-control') ?? '',/^private, .*immutable/)
  assert.deepEqual(new Uint8Array(await clip.arrayBuffer()),audio)
  const head = await call(success.signature,undefined,'HEAD')
  assert.equal(head.status,200)
  assert.equal(head.body,null)
  assert.equal((await call(success.signature,undefined,'GET','https://third.example')).status,403)
  assert.equal((await call(success.signature,{})).status,405)
  assert.equal((await call(success.signature+'?params')).status,400)
  assert.equal((await call(success.signature.replace(digest,'3'.repeat(64)))).status,404)
  assert.equal((await call(success.signature.replace(digest,'invalid'))).status,404)
  sql.exec("UPDATE throttle SET hits=1000 WHERE bucket LIKE 'device:%'")
  assert.equal((await call(success.signature)).status,429)
  assert.equal(calls,1)
  assert.deepEqual(spent(),[1,48,0])
})

test('the Worker falls back without reporting provider details and honors the remaining daily limit',async t => {
  let calls = 0
  const {call,allow,spent} = routes(t,async () => { calls++; throw new Error(token) })
  allow(0)
  assert.deepEqual(await (await call('/api/audio/birth',birth)).json(),{fallback:true,reason:'daily-cap'})
  assert.equal(calls,0)
  allow(48)
  const impossible = {...birth,dna:{...birth.dna,alloy:[1,15,...Array(10).fill(0)]}}
  assert.equal((await call('/api/audio/birth',impossible)).status,400)
  assert.deepEqual(spent(),[0,0,0])
  const failed = await call('/api/audio/birth',birth)
  assert.equal(failed.status,200)
  assert.deepEqual(await failed.json(),{fallback:true,reason:'unavailable'})
  assert.equal([...failed.headers.values()].some(header => header.includes(token)),false)
  assert.deepEqual(await (await call('/api/audio/status')).json(),{enabled:false})
  assert.deepEqual(await (await call('/api/audio/birth',another(1))).json(),{fallback:true,reason:'daily-cap'})
  assert.deepEqual(await (await call('/api/audio/replay',birth)).json(),{fallback:true,reason:'cache-miss'})
  assert.equal(calls,1)
  assert.deepEqual(spent(),[1,48,0])
})
