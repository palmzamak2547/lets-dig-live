import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { createAgentRoute } from '../../server/agent/index.ts'
import { Companion, type AgentOptions } from '../../server/agent/service.ts'
import { writeJson } from '../../server/audio/files.ts'
import { type BudgetOptions, CreditBook } from '../../server/audio/ledger.ts'
import { Provider } from '../../server/audio/provider.ts'
import { scratch, tone } from './fixture.ts'

const CREATE = '/v1/convai/agents/create'
const TOKEN = '/v1/convai/conversation/token'
const TAG = 'agent_offline_fixture'
const INSPECT = '/v1/convai/agents/' + TAG
const VERSION = 'version_fixture'
const SUB = '/v1/user/subscription'
const KEY = 'fake-agent-credential-for-tests'
const TOKEN_PREFIX = 'stub.local-webrtc-token-only.'
const PRIVATE = 'inspection-only-placeholder'
const SETTINGS = { minutes: 2, rate: 3000, voice: 'existingEcho' }
const START = Date.parse('2026-12-15T01:00:00Z')
type Wire = {
  name: string
  conversation_config: {
    conversation: { max_duration_seconds: number; client_events: string[] }
    tts: { model_id: string; voice_id: string }
    asr: { provider: string }
    agent: {
      language: string
      dynamic_variables: { dynamic_variable_placeholders: Record<string, unknown> }
      prompt: { prompt: string; llm: string; tools: { type: string; name: string; parameters: { properties: Record<string, { type: string }> } }[] }
    }
  }
  platform_settings: {
    auth: { enable_auth: boolean }
    privacy: { record_voice: boolean }
    call_limits: { daily_limit: number; agent_concurrency_limit: number; bursting_enabled: boolean }
    overrides: { conversation_config_override: { conversation: { max_duration_seconds: boolean } } }
  }
}

async function fixture(t: TestContext, config: Partial<BudgetOptions> = {}) {
  const dir = await scratch(t)
  const state = {
    calls: [] as string[], request: undefined as Wire | undefined, version: VERSION, quota: 50000,
    tokens: 0, fail: '', uncertain: '', tokenCost: '0', badToken: false, now: START,
    toolIds: [] as string[]
  }
  const send: typeof fetch = async (input, init) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    const path = url.pathname
    assert.equal(url.origin, 'https://api.elevenlabs.io')
    assert.equal(req.headers.get('xi-api-key'), KEY)
    assert.equal(req.redirect, 'error')
    assert.equal(req.cache, 'no-store')
    state.calls.push(path)
    if (state.fail === path) return new Response(PRIVATE, { status: 503 })
    if (state.uncertain === path) throw new Error(PRIVATE)
    if (path === SUB) {
      return Response.json({ character_count: 0, character_limit: state.quota, voice_limit: 4, voice_slots_used: 1 })
    }
    if (path === CREATE) {
      assert.equal(req.method, 'POST')
      state.request = await req.json() as Wire
      return Response.json({ agent_id: TAG })
    }
    if (path === INSPECT) {
      assert.equal(req.method, 'GET')
      const config = structuredClone(state.request!)
      if (state.toolIds.length) {
        Object.assign(config.conversation_config.agent.prompt, { tools: [], tool_ids: state.toolIds })
      }
      return Response.json({
        ...config, metadata: { created_at_unix_secs: 1, updated_at_unix_secs: 1 },
        agent_id: TAG, version_id: state.version, private_field: PRIVATE
      })
    }
    if (path.startsWith('/v1/convai/tools/')) {
      assert.equal(req.method, 'GET')
      const id = path.split('/').at(-1)!
      return Response.json({
        id, tool_config: state.request!.conversation_config.agent.prompt.tools[state.toolIds.indexOf(id)],
        access_info: { is_creator: true, creator_name: PRIVATE, creator_email: PRIVATE, role: 'admin' },
        usage_stats: { avg_latency_secs: 0 }
      })
    }
    if (path === TOKEN) {
      assert.equal(req.method, 'GET')
      assert.deepEqual(Object.fromEntries(url.searchParams), { agent_id: TAG, version_id: VERSION })
      state.tokens++
      return Response.json({
        token: state.badToken ? 'invalid' : TOKEN_PREFIX + state.tokens,
        conversation_id: 'conversation_' + state.tokens
      }, { headers: { 'character-cost': state.tokenCost } })
    }
    if (path === '/v1/sound-generation') {
      return new Response(Uint8Array.from(tone(.5)), { headers: { 'content-type': 'audio/wav', 'character-cost': '40' } })
    }
    throw new Error('Unexpected path')
  }
  const opts: BudgetOptions = { dir, key: KEY, now: () => state.now, send, offline: false, dailyCap: 12000, ...config }
  const book = new CreditBook(opts)
  const agent = new Companion(book, SETTINGS)
  const charges = async () => JSON.parse(await readFile(join(dir, 'ledger.json'), 'utf8')).periods['2026-12-15'].charges
  return { dir, state, opts, book, agent, charges }
}

async function serve(t: TestContext, companion: Companion) {
  const route = createAgentRoute(companion)
  const server = createServer(async (req, res) => {
    if (!await route(req, res)) { res.writeHead(404); res.end() }
  })
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve) })
  t.after(() => { server.closeAllConnections(); server.close() })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No loopback port')
  const origin = 'http://127.0.0.1:' + address.port
  const base = origin + '/api/agent/'
  const post = (data: unknown, headers: Record<string, string> = {}) => fetch(base + 'session', {
    method: 'POST', headers: { Origin: origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(data)
  })
  return { post, base }
}

test('Echo stays local during the run, offline, without a key, without approved rates and without a voice', async t => {
  const { book, state, opts } = await fixture(t)
  const options: Partial<BudgetOptions>[] = [
    { offline: true }, { key: undefined }, { dailyCap: 0 }, { dailyCap: 5999 },
    { now: () => Date.parse('2026-12-14T00:19:33Z') }
  ]
  const settings: Partial<AgentOptions>[] = [
    { minutes: 0 }, { minutes: -1 }, { minutes: 1.5 }, { minutes: 6 },
    { rate: 0 }, { rate: Infinity }, { rate: Number.MAX_SAFE_INTEGER }, { voice: '' }, { voice: '../' }
  ]
  for (const agent of [
    ...options.map(x => new Companion(new CreditBook({ ...opts, ...x }), SETTINGS)),
    ...settings.map(x => new Companion(book, { ...SETTINGS, ...x }))
  ]) {
    assert.deepEqual(await agent.status(), { enabled: false, seconds: 0 })
    await assert.rejects(agent.setup())
    await assert.rejects(agent.session('th'))
  }
  const { post, base } = await serve(t, new Companion(book, { ...SETTINGS, minutes: 0 }))
  assert.deepEqual(await (await fetch(base + 'status')).json(), { enabled: false, seconds: 0 })
  assert.equal((await post({ lang: 'th' })).status, 204)
  assert.deepEqual(state.calls, [])
})

test('SDK registers one private, capped Echo using the baked voice and only six in-game tools', async t => {
  const { dir, state, opts, book } = await fixture(t)
  await writeJson(join(dir, 'voices.json'), { voices: { echo: { id: 'bakedEchoVoice' } } })
  const config = { minutes: 2, rate: 3000 }
  const agent = new Companion(book, config)
  const other = new Companion(new CreditBook(opts), config)
  const results = await Promise.all([agent.setup(), other.setup()])
  assert.equal(results.filter(x => x.created).length, 1)
  assert.equal(results[0].hold, 6000)
  assert.deepEqual(state.calls, [SUB, CREATE, INSPECT])
  assert.deepEqual(await agent.status(), { enabled: true, seconds: 120 })
  assert.equal((await agent.setup()).created, false)
  assert.equal(state.calls.length, 3)
  const request = state.request!
  assert.equal(request.name, 'letsdig-echo-companion')
  const { conversation_config: cfg, platform_settings: platform } = request
  assert.equal(cfg.tts.voice_id, 'bakedEchoVoice')
  assert.equal(cfg.tts.model_id, 'eleven_v4_turbo')
  assert.equal(cfg.asr.provider, 'scribe_v3_live')
  assert.equal(cfg.agent.language, 'th')
  assert.equal(cfg.agent.prompt.llm, 'gpt-4.1-mini')
  assert.ok(cfg.agent.prompt.prompt.includes('{{mine_summary}}') && cfg.agent.prompt.prompt.includes('{{language}}'))
  assert.deepEqual(Object.keys(cfg.agent.dynamic_variables.dynamic_variable_placeholders), ['language', 'mine_summary'])
  assert.equal(cfg.conversation.max_duration_seconds, 120)
  assert.ok(cfg.conversation.client_events.includes('client_tool_call'))
  assert.equal(platform.auth.enable_auth, true)
  assert.equal(platform.privacy.record_voice, false)
  assert.equal(platform.overrides.conversation_config_override.conversation.max_duration_seconds, false)
  assert.deepEqual(platform.call_limits, { agent_concurrency_limit: 1, daily_limit: 2, bursting_enabled: false })
  const tools = cfg.agent.prompt.tools
  assert.deepEqual(tools.map(x => x.name), ['echo_ping', 'echo_mark', 'echo_alloy', 'echo_sell', 'echo_memory', 'echo_air'])
  for (const tool of tools) {
    assert.equal(tool.type, 'client')
    assert.deepEqual(Object.keys(tool.parameters.properties), tool.name === 'echo_mark' ? ['ore'] : [])
  }
  assert.equal(tools[1].parameters.properties.ore.type, 'string')
  await assert.rejects(new Companion(book, { ...config, minutes: 3 }).setup(), /agent-settings-changed/)
  assert.equal(state.calls.length, 3)
})

test('uncertain creation is never repeated, while a failed config read retries only that read', async t => {
  const a = await fixture(t)
  a.state.uncertain = CREATE
  await assert.rejects(a.agent.setup(), /network/)
  a.state.uncertain = ''
  await assert.rejects(a.agent.setup(), /previous-attempt-uncertain/)
  assert.equal(a.state.calls.filter(x => x === CREATE).length, 1)
  const b = await fixture(t)
  b.state.fail = INSPECT
  await assert.rejects(b.agent.setup(), /provider-response/)
  assert.equal((await b.agent.status()).enabled, false)
  b.state.fail = ''
  assert.equal((await b.agent.setup()).created, false)
  assert.equal(b.state.calls.filter(x => x === CREATE).length, 1)
  assert.equal((await b.agent.status()).enabled, true)
})

test('loopback HTTP never accepts a prompt, forged origin, unexpected language or rapid repeat', async t => {
  const { state, agent } = await fixture(t)
  const { post, base } = await serve(t, agent)
  await agent.setup()
  const count = state.calls.length
  assert.equal((await fetch(base + 'session')).status, 404)
  assert.deepEqual(await (await fetch(base + 'status')).json(), { enabled: true, seconds: 120 })
  const data = { lang: 'th' }
  for (const wrong of [{ ...data, prompt: 'free text' }, { ...data, seconds: 500 }, 'en', { lang: 'xx' }, null, 'x'.repeat(200)]) {
    assert.equal((await post(wrong)).status, 400)
  }
  assert.equal((await post(data, { origin: 'https://example.invalid' })).status, 403)
  assert.equal((await post(data, { 'content-type': 'text/plain' })).status, 400)
  assert.equal(state.calls.length, count)
  const res = await post({ lang: 'en' })
  assert.equal(res.status, 200)
  assert.match(res.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(await res.json(), { token: TOKEN_PREFIX + 1, seconds: 120 })
  assert.equal((await post(data)).status, 429)
  assert.equal(state.tokens, 1)
})

test('full minutes remain reserved even on a zero-cost header, no token is cached or logged, daily cap resets in Bangkok', async t => {
  const { dir, state, agent, opts, charges } = await fixture(t)
  await agent.setup()
  const a = await agent.session('th')
  const b = await new Companion(new CreditBook(opts), SETTINGS).session('th')
  assert.notEqual(a.token, b.token)
  assert.equal(state.tokens, 2)
  const chargesToday = await charges()
  assert.deepEqual(chargesToday.map((x: { debit: number }) => x.debit), [0, 6000, 6000])
  assert.equal(chargesToday[2].state, 'upper-bound')
  assert.equal((await agent.status()).enabled, false)
  const count = state.calls.length
  await assert.rejects(agent.session('en'), /insufficient-credits/)
  assert.equal(state.calls.length, count)
  for (const name of await readdir(dir)) {
    const file = await readFile(join(dir, name), 'utf8')
    for (const secret of [TOKEN_PREFIX, KEY, PRIVATE]) assert.equal(file.includes(secret), false, name)
  }
  state.now = Date.parse('2026-12-15T17:00:01Z')
  assert.equal((await agent.session('en')).token, TOKEN_PREFIX + 3)
})

test('one shared ledger protects both effect generation and concurrent agent tokens', async t => {
  const { agent, opts, charges, state } = await fixture(t, { dailyCap: 12039 })
  await agent.setup()
  await new Provider(new CreditBook(opts)).effect('bell', 1, false)
  const other = new Companion(new CreditBook(opts), SETTINGS)
  const results = await Promise.allSettled([agent.session('en'), other.session('th')])
  assert.equal(results.filter(x => x.status === 'fulfilled').length, 1)
  assert.equal(state.tokens, 1)
  assert.deepEqual((await charges()).map((x: { debit: number }) => x.debit), [0, 40, 6000])
})

test('new quota and live agent configuration checks close the gate on drift', async t => {
  const { agent, state } = await fixture(t)
  await agent.setup()
  state.quota = 5999
  await assert.rejects(agent.session('en'), /insufficient-credits/)
  state.quota = 13000
  state.version = 'version_edited'
  await assert.rejects(agent.session('th'), /agent-version-changed/)
  state.version = VERSION
  const original = structuredClone(state.request!)
  const edits: ((req: Wire) => void)[] = [
    x => { x.platform_settings.auth.enable_auth = false },
    x => { x.conversation_config.conversation.max_duration_seconds = 600 },
    x => { x.platform_settings.overrides.conversation_config_override.conversation.max_duration_seconds = true },
    x => { x.platform_settings.call_limits.bursting_enabled = true },
    x => { x.conversation_config.agent.prompt.tools[0].name = 'anything_else' },
    x => { x.conversation_config.agent.prompt.tools[3].parameters.properties.text = { type: 'string' } }
  ]
  for (const edit of edits) {
    state.request = structuredClone(original)
    edit(state.request)
    await assert.rejects(agent.session('th'), /agent-config-mismatch/)
  }
  assert.equal(state.tokens, 0)
})

test('a malformed token and an ambiguous token response both retain a full hold and expose no provider details', async t => {
  const { state, agent, charges } = await fixture(t)
  await agent.setup()
  state.badToken = true
  await assert.rejects(agent.session('th'), /agent-token-unavailable/)
  state.uncertain = TOKEN
  const { post } = await serve(t, agent)
  const res = await post({ lang: 'en' })
  assert.equal(res.status, 204)
  assert.equal(await res.text(), '')
  assert.deepEqual((await charges()).map((x: { debit: number }) => x.debit), [0, 6000, 6000])
})

test('a token request cannot reach a different host, method or version, or omit its reservation', async t => {
  const { book, state } = await fixture(t)
  const spec = { path: TOKEN, params: {}, purpose: 'test', reserve: 6000, agent: { kind: 'session', id: TAG, version: VERSION } } as const
  const url = 'https://api.elevenlabs.io'+TOKEN+'?agent_id='+TAG+'&version_id='+VERSION
  for (const wrong of [url.replace('api.elevenlabs.io', 'example.invalid'), url.replace(VERSION, 'another'), url.split('&')[0], url + '&agent_id=anything']) {
    await assert.rejects(book.transport(spec).wrapped(wrong, { method: 'GET' }), /wrong-endpoint/)
  }
  await assert.rejects(book.transport(spec).wrapped(url, { method: 'POST' }), /wrong-endpoint/)
  await assert.rejects(book.transport({ ...spec, reserve: 0 }).wrapped(url, { method: 'GET' }), /invalid-reservation/)
  assert.deepEqual(state.calls, [])
})

test('ID-only tool readback verifies six exact declarations without writing account resources', async t => {
  const { agent, state } = await fixture(t)
  state.toolIds = Array.from({ length: 6 }, (_, i) => 'tool_test_' + i)
  await agent.setup()
  assert.equal(state.calls.filter(x => x.startsWith('/v1/convai/tools/')).length, 6)
  state.request!.conversation_config.agent.prompt.tools[1].name = 'unknown'
  await assert.rejects(agent.session('en'), /agent-config-mismatch-tools/)
  const reads = state.calls.length
  state.toolIds[0] = '../others'
  await assert.rejects(agent.session('en'), /agent-config-mismatch-tools/)
  assert.deepEqual(state.calls.slice(reads), [SUB, INSPECT])
  assert.equal(state.tokens, 0)
})

test('unsettled minutes reduce remaining quota and a separate token fee stops further spending', async t => {
  const { agent, state, opts } = await fixture(t)
  await agent.setup()
  await agent.session('en')
  state.quota = 6039
  await assert.rejects(new Provider(new CreditBook(opts)).effect('one bell', 1, false), /insufficient-credits/)
  state.quota = 30000
  state.tokenCost = '1'
  await assert.rejects(agent.session('th'), /price-review/)
  assert.equal((await agent.status()).enabled, false)
  await assert.rejects(new Provider(new CreditBook(opts)).effect('one bell', 1, false), /price-review/)
})
