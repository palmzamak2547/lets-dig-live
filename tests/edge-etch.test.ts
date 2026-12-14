import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test, { type TestContext } from 'node:test'
import type { D1Database } from '@cloudflare/workers-types'
import { decodeFunctionData, encodeFunctionData, parseTransaction, toHex, type Address } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { compile } from '../scripts/chain/compile.ts'
import { abi } from '../server/chain/hall.ts'
import { approvedForge, etchReady, readEtchHall, relayEtch, type EtchEnv } from '../server/edge/etch.ts'
import { handle } from '../server/edge/worker.ts'
import { revalidate } from '../src/chain/cache.ts'
import { packDNA } from '../src/chain/codec.ts'
import { intent, NETWORK, txLink, type Action, type SignedAction } from '../src/chain/protocol.ts'
import { scoreFor, slots } from '../src/core/beat.ts'
import { nameOf, stats } from '../src/core/dna.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { localChain } from './chain/anvil.ts'

const now = Date.parse('2026-12-14T09:00:00Z')
const price = 30_000_000_000n
const mix = [2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]
const recipe = (seed = 312) => ({
  seed, nonce: 7, mix, form: 1, flawless: true, taps: slots(scoreFor(mix, 0)).map(b => b * 600),
  reroll: 3, assisted: false, test: false,
})

function ledger(t: TestContext) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(readFileSync('server/edge/schema.sql', 'utf8'))
  const prepare = (query: string) => ({
    bind: (...values: (number | string)[]) => {
      const stmt = sql.prepare(query)
      const numbered = Object.fromEntries(values.map((v, i) => ['?' + (i + 1), v]))
      const run = () => ({
        success: true, results: /\?\d/.test(query) ? stmt.all(numbered) : stmt.all(...values),
        meta: sql.prepare('SELECT changes() AS changes').get(),
      })
      return { run, all: run, first: () => stmt.get(...values) ?? null }
    },
  })
  const db = { prepare, batch: async (tasks: { run: () => unknown }[]) => {
    sql.exec('BEGIN IMMEDIATE')
    try { const result = tasks.map(t => t.run()); sql.exec('COMMIT'); return result }
    catch (err) { sql.exec('ROLLBACK'); throw err }
  } } as unknown as D1Database
  const charged = () => Number(sql.prepare('SELECT COALESCE(SUM(gas_gwei),0) AS n FROM usage').get()!.n)
  const holds = () => Number(sql.prepare('SELECT COUNT(*) AS n FROM holds').get()!.n)
  return { sql, db, charged, holds }
}

test('the worker derives the complete v2 tool from independently approved inputs', () => {
  const data = recipe()
  const game = new DigGame(fresh(data.seed))
  game.form = data.form
  game.mix = data.mix
  game.forgeNonce = data.nonce
  const expected = game.dna(5)
  const result = approvedForge(JSON.stringify(data))
  assert.deepEqual(result, { dna: packDNA(expected), stats: stats(expected), name: nameOf(expected, data.reroll), reroll: data.reroll })
  assert.equal(approvedForge(JSON.stringify({ ...data, flawless: false })).dna, packDNA(game.dna(4)))
  assert.equal(approvedForge(JSON.stringify({ ...data, taps: [] })).dna, packDNA(game.dna(1)))
  for (const patch of [
    { seed: -1 }, { nonce: 2 ** 32 }, { mix: [1, 2, 3, 0] }, { mix: Array(12).fill(1) },
    { form: 3 }, { taps: [0, 0] }, { taps: [1, 100] }, { taps: [9000] }, { grade: 5 },
    { reroll: -1 }, { flawless: 1 }, { assisted: true }, { test: true },
  ]) assert.throws(() => approvedForge(JSON.stringify({ ...data, ...patch })))
})

test('the unprovisioned worker needs no credentials, RPC or approval table', async t => {
  const { db, holds } = ledger(t)
  t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected network') })
  assert.equal(etchReady({ DB: db }), false)
  assert.deepEqual(await relayEtch({ DB: db }, {}, now), { status: 'retry', reason: 'reserve' })
  assert.deepEqual(await readEtchHall({ DB: db }, new URLSearchParams()), { status: 'disabled', reason: 'reserve' })
  assert.equal(holds(), 0)
})

test('on isolated Paris Anvil a D1 approval can produce one bounded, signed public etch', async t => {
  const { sql, db, charged, holds } = ledger(t)
  const local = await localChain()
  t.after(local.stop)
  // This temporary identity exists only for the lifetime of the local test process.
  const key = generatePrivateKey()
  const signer = privateKeyToAccount(key)
  const guest = privateKeyToAccount(generatePrivateKey())
  const other = privateKeyToAccount(generatePrivateKey())
  await local.test.setBalance({ address: signer.address, value: 5n * 10n ** 18n })
  const creation = await signer.signTransaction({ type: 'legacy', chainId: NETWORK,
    nonce: 0, gas: 5_000_000n, gasPrice: price, data: compile('HallOfEchoes', true).bytecode })
  const hash = await local.client.sendRawTransaction({ serializedTransaction: creation })
  const hall = (await local.client.waitForTransactionReceipt({ hash, pollingInterval: 25, timeout: 5000 })).contractAddress
  assert.ok(hall)
  const env: EtchEnv = {
    DB: db, KUB_HALL: hall, KUB_MINTER: signer.address,
    KUB_RESERVE_WEI: (25n * 10n ** 17n).toString(), KUB_DEPLOYER_PRIVATE_KEY: key,
  }
  assert.equal(etchReady(env), true)
  assert.equal(etchReady({ ...env, KUB_DEPLOYER_PRIVATE_KEY: '0'.repeat(64) }), false)
  const rpc = globalThis.fetch
  let sends = 0, calls = 0, seenMax = 0
  let quote = 0n
  let scenario = ''
  const intercepted = async (input: RequestInfo | URL, init?: RequestInit) => {
    const destination = input instanceof Request ? input.url : String(input)
    if (destination === local.url || destination === local.url + '/') return rpc(input, init)
    // No remote destination is ever passed to the network stack.
    assert.equal(destination, 'https://rpc-testnet.bitkubchain.io')
    assert.equal(init?.redirect, 'error')
    calls++
    const { id, method, params } = JSON.parse(String(init?.body))
    const synthetic = (result: unknown) => Response.json({ jsonrpc: '2.0', id, result })
    if (scenario === 'price' && method === 'eth_gasPrice') return synthetic(toHex(price + 1n))
    if (scenario === 'gas' && method === 'eth_estimateGas') return synthetic(toHex(400001))
    if (scenario === 'nonce' && method === 'eth_getTransactionCount' && params[1] === 'pending') return synthetic('0x12345')
    if (scenario === 'code' && method === 'eth_getCode') return synthetic('0x1234')
    if (scenario === 'large' && method === 'eth_chainId') return synthetic('x'.repeat(200000))
    if (method === 'eth_sendRawTransaction') {
      sends++
      const tx = parseTransaction(params[0])
      const call = decodeFunctionData({ abi, data: tx.data! })
      const valid = tx.type === 'legacy' && tx.chainId === NETWORK && tx.to?.toLowerCase() === hall.toLowerCase() &&
        (tx.value ?? 0n) === 0n && tx.gasPrice === quote && quote > 0n && quote <= price && tx.gas! <= 400_000n && call.functionName === 'etch' &&
        call.args[0] === guest.address && call.args[4] === false
      assert.ok(valid, 'Only a canonical zero-value etch may reach the isolated node')
      seenMax = Number((tx.gas! * tx.gasPrice! + 999_999_999n) / 1_000_000_000n)
      if (scenario === 'lost-before') throw Error('pre-acknowledgement loss')
    }
    const response = await rpc(local.url, init)
    if (method === 'eth_gasPrice') quote = BigInt((await response.clone().json()).result)
    if (scenario === 'lost-after' && method === 'eth_sendRawTransaction') throw Error('missing acknowledgement')
    if (scenario === 'tamper' && method === 'eth_getTransactionByHash') {
      const payload = await response.json()
      return synthetic({ ...payload.result, input: '0x' })
    }
    if (scenario === 'reorg' && method === 'eth_getBlockByNumber') {
      const payload = await response.json()
      return synthetic({ ...payload.result, hash: '0x' + 'b'.repeat(64) })
    }
    return response
  }
  t.mock.method(globalThis, 'fetch', intercepted)
  const sign = async (action: Action, contract: Address = hall): Promise<SignedAction> => ({
    guest: guest.address, contract, action, signature: await guest.signMessage({ message: intent(action, contract, guest.address) }),
  })
  const permit = async (seed: number, expires = now + 600_000) => {
    const raw = JSON.stringify(recipe(seed))
    const tool = approvedForge(raw)
    sql.prepare('INSERT INTO etch_approvals(contract,dna,guest,recipe,expires_ms) VALUES(?,?,?,?,?)')
      .run(hall.toLowerCase(), tool.dna, guest.address.toLowerCase(), raw, expires)
    return sign({ kind: 'etch', dna: tool.dna, reroll: tool.reroll })
  }
  const first = await permit(11)
  const initial = approvedForge(JSON.stringify(recipe(11)))
  const relay = (data: unknown = first, settings = env) => relayEtch(settings, data, now)
  await t.test('no allowance, no spend and no accidental exposure of operator inputs', async () => {
    assert.equal((await relay()).reason, 'daily-gas')
    assert.equal(holds(), 0)
    assert.equal(charged(), 0)
    assert.equal(sends, 0)
    sql.exec('UPDATE policy SET paused=0,gas_limit_gwei=1000000000')
  })

  await t.test('wrong signer, targets, assisted names, unsupported jobs, malformed DNA and stale eligibility stop locally', async () => {
    const baseline = calls
    for (const request of [
      null, { ...first, assisted: true }, { ...first, to: other.address }, { ...first, amount: 1 },
      { ...first, stats: { power: 100 } }, { ...first, test: true }, { ...first, gasPrice: 1 },
      { ...first, guest: other.address }, { ...first, signature: 'bad' }, { ...first, contract: other.address },
      { ...first, action: { ...first.action, dna: initial.dna.toUpperCase() } },
      { ...first, action: { ...first.action, name: 'unapproved' } },
      await sign({ kind: 'discover', dna: initial.dna, assisted: false }),
      await sign({ kind: 'move', to: other.address, tokenId: 1, dna: initial.dna }),
      await sign({ kind: 'etch', dna: initial.dna, reroll: 4 }),
      await sign({ kind: 'etch', dna: initial.dna, reroll: 3 }, other.address),
    ]) assert.equal((await relay(request)).status, 'rejected')
    const unearned = approvedForge(JSON.stringify(recipe(88)))
    assert.equal((await relay(await sign({ kind: 'etch', dna: unearned.dna, reroll: 3 }))).reason, 'approval')
    assert.equal((await relay(await permit(45, now - 1))).reason, 'approval')
    const mismatch = await permit(89)
    sql.prepare('UPDATE etch_approvals SET recipe=? WHERE dna=?').run(JSON.stringify(recipe(88)), approvedForge(JSON.stringify(recipe(89))).dna)
    assert.notEqual((await relay(mismatch)).status, 'confirmed')
    assert.equal(calls, baseline)
  })

  await t.test('network, code, gas, pending nonce, owner and reserve guards leave both ledgers empty', async () => {
    try {
      await local.changeChainId(31337)
      assert.equal((await relay()).status, 'retry')
    } finally { await local.changeChainId(NETWORK) }
    for (scenario of ['price', 'gas', 'nonce', 'code', 'large']) assert.notEqual((await relay()).status, 'confirmed')
    scenario = ''
    assert.equal((await relay(first, { ...env, KUB_MINTER: other.address })).status, 'retry')
    assert.equal((await relay(first, { ...env, KUB_DEPLOYER_PRIVATE_KEY: generatePrivateKey() })).status, 'retry')
    assert.equal((await relay(first, { ...env, KUB_RESERVE_WEI: (5n * 10n ** 18n).toString() })).reason, 'reserve')
    assert.equal((await relay(first, { ...env, KUB_RESERVE_WEI: '1' })).reason, 'reserve')
    sql.exec('UPDATE policy SET gas_limit_gwei=1')
    assert.equal((await relay()).reason, 'daily-gas')
    sql.exec('UPDATE policy SET gas_limit_gwei=1000000000')
    assert.equal(holds(), 0)
    assert.equal(sends, 0)
  })

  await t.test('a committed hold survives a pause, a lost reply or midnight without sending', async sub => {
    const real = Date.now
    let skew = 0
    sub.mock.method(Date, 'now', () => real() + skew)
    const end = Date.parse('2026-12-14T16:59:55Z')
    for (const fault of ['pause', 'unknown', 'midnight']) {
      const isolated = ledger(sub)
      isolated.sql.exec('UPDATE policy SET paused=0,gas_limit_gwei=1000000000')
      isolated.sql.prepare('INSERT INTO etch_approvals(contract,dna,guest,recipe,expires_ms) VALUES(?,?,?,?,?)')
        .run(hall.toLowerCase(), initial.dna, guest.address.toLowerCase(), JSON.stringify(recipe(11)), end + 60_000)
      const batch = isolated.db.batch.bind(isolated.db)
      const DB = {
        prepare: isolated.db.prepare,
        batch: async (tasks: Parameters<typeof batch>[0]) => {
          const acknowledged = await batch(tasks)
          if (fault === 'unknown') throw Error('ambiguous reservation')
          if (fault === 'pause') isolated.sql.exec('UPDATE policy SET paused=1')
          if (fault === 'midnight') skew += 10_000
          return acknowledged
        },
      } as D1Database
      const config = { ...env, DB }
      assert.equal((await relayEtch(config, first, end)).status, 'retry')
      assert.equal((await relayEtch(config, first, end + 10_000)).reason, 'pending')
      assert.equal(isolated.holds(), 1)
      assert.ok(isolated.charged() > 0)
      assert.equal(sends, 0)
    }
  })

  await t.test('parallel retries give the same approved tool one transaction and one maximum daily charge', async () => {
    const results = await Promise.all([relay(), relay(), relay()])
    assert.equal(results.every(item => item.status === 'retry'), true)
    assert.equal(sends, 1)
    assert.equal(holds(), 1)
    assert.equal(charged(), seenMax)
    assert.ok(seenMax > 0)
    assert.equal((await relay()).reason, 'pending')
    await local.test.mine({ blocks: 2 })
    const confirmed = await relay({ ...first, guest: first.guest.toLowerCase() })
    assert.equal(confirmed.status, 'confirmed')
    const receipt = confirmed.receipt!
    assert.equal(receipt.tokenId, 1)
    assert.equal(receipt.cached, false)
    assert.equal(receipt.url, txLink(receipt.hash))
    const q = new URLSearchParams({ page: '0', check: String(receipt.block), inspect: receipt.hash, anchor: '0' })
    const state = await readEtchHall(env, q)
    assert.equal(state.status, 'online')
    assert.equal(state.canonical?.[receipt.block], receipt.blockHash)
    assert.deepEqual(state.checked?.[receipt.hash]?.receipt, receipt)
    assert.equal(state.checked?.[receipt.hash]?.dna, initial.dna)
    const cached = { ...receipt, cached: true }
    const proof = state.checked?.[receipt.hash]
    assert.ok(proof)
    assert.deepEqual(revalidate(first.action, cached, proof, first.guest), receipt)
    assert.equal(revalidate(first.action, cached, proof, other.address), undefined)
    assert.equal(state.hall?.picks.length, 1)
    assert.equal(state.hall?.picks[0].owner, guest.address)
    assert.deepEqual(state.hall?.picks[0].name, initial.name)
    const spectator = { ...env, KUB_DEPLOYER_PRIVATE_KEY: undefined }
    assert.equal(etchReady(spectator), false)
    const archive = await readEtchHall(spectator, new URLSearchParams())
    assert.equal(archive.status, 'disabled')
    assert.equal(archive.hall?.picks[0].owner, guest.address)
    assert.deepEqual(await relay(first, spectator), { status: 'retry', reason: 'reserve' })
    scenario = 'tamper'
    assert.notEqual((await relay()).status, 'confirmed')
    scenario = 'reorg'
    assert.equal((await relay()).reason, 'pending')
    const changed = await readEtchHall(env, q)
    assert.notEqual(changed.canonical?.[receipt.block], receipt.blockHash)
    assert.equal(changed.checked?.[receipt.hash], undefined)
    scenario = ''
    assert.equal((await relay()).receipt?.hash, receipt.hash)
    assert.equal(sends, 1)
  })

  await t.test('the Worker rechecks a paid job and keeps verified Hall reads available during a pause', async () => {
    const origin = 'https://fixture.invalid'
    const worker = { ...env, GAME_ORIGIN: origin, DEVICE_SECRET: crypto.randomUUID(), RELEASE_ID: 'fixture' }
    const request = (path: string, data?: unknown) => handle(new Request(origin + '/api/chain/' + path, {
      method: data ? 'POST' : 'GET',
      headers: { origin, 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '192.0.2.1', 'content-type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
    }), worker, now)
    const sent = await request('relay', first)
    assert.equal(sent.status, 200)
    const text = await sent.text()
    assert.ok(![key, first.signature, 'recipe', 'nonce'].some(field => text.includes(field)))
    const result = JSON.parse(text)
    assert.equal(result.status, 'confirmed')
    const { block, hash } = result.receipt
    sql.exec('UPDATE policy SET paused=1')
    try {
      const state = await (await request('hall?page=0&check=' + block + '&inspect=' + hash)).json()
      assert.equal(state.status, 'disabled')
      assert.equal(state.checked[hash].receipt.tokenId, 1)
      assert.equal((await (await request('relay', { kind: 'availability' })).json()).status, 'retry')
    } finally { sql.exec('UPDATE policy SET paused=0') }
    assert.equal(holds(), 1)
    assert.equal(sends, 1)
  })

  await t.test('contract-backed Hall excludes smoke records and rejects public reuse of their DNA', async () => {
    const hidden = await permit(21)
    const tool = approvedForge(JSON.stringify(recipe(21)))
    const hiddenCall = encodeFunctionData({ abi, functionName: 'etch',
      args: [signer.address, BigInt(tool.dna), tool.name.en, tool.name.th, true] })
    const nonce = await local.client.getTransactionCount({ address: signer.address })
    const raw = await signer.signTransaction({ type: 'legacy', chainId: NETWORK, gasPrice: price,
      gas: 400_000n, value: 0n, to: hall, nonce, data: hiddenCall })
    const hiddenHash = await local.client.sendRawTransaction({ serializedTransaction: raw })
    await local.client.waitForTransactionReceipt({ hash: hiddenHash, pollingInterval: 25, timeout: 5000 })
    const page = await readEtchHall(env, new URLSearchParams({ page: '99' }))
    assert.equal(page.hall?.page, 0)
    assert.equal(page.hall?.totalPicks, 1)
    assert.equal((await relay(hidden)).reason, 'already-etched')
    assert.equal(holds(), 1)
    assert.equal(sends, 1)
  })

  await t.test('an ambiguous acknowledgement may recover the exact receipt, never another payment', async () => {
    const job = await permit(32)
    const before = charged()
    scenario = 'lost-after'
    assert.equal((await relay(job)).status, 'retry')
    scenario = ''
    await local.test.mine({ blocks: 2 })
    assert.equal((await relay(job)).receipt?.tokenId, 3)
    assert.equal(sends, 2)
    assert.equal(holds(), 2)
    assert.equal(charged(), before + seenMax)
  })

  await t.test('an unknown transaction remains pinned and prevents a conflicting nonce even on a new day', async () => {
    const jobs = [await permit(42, now + 172_800_000), await permit(43, now + 172_800_000)]
    scenario = 'lost-before'
    const results = await Promise.all(jobs.map(job => relay(job)))
    assert.deepEqual(results.map(r => r.reason).sort(), ['busy', 'network'])
    const winning = results.findIndex(r => r.reason === 'network')
    const job = jobs[winning], another = jobs[1 - winning]
    scenario = ''
    assert.equal((await relay(job)).reason, 'pending')
    assert.equal((await relayEtch(env, job, now + 86_400_000)).reason, 'pending')
    assert.equal((await relay(another)).reason, 'busy')
    assert.equal(sends, 3)
    assert.equal(holds(), 3)
    const rows = sql.prepare('SELECT * FROM etch_approvals WHERE tx_hash IS NOT NULL').all()
    assert.equal(rows.length, 3)
    for (const row of rows) {
      assert.match(String(row.tx_hash), /^0x[a-f0-9]{64}$/)
      assert.ok(!Object.hasOwn(row, 'signature') && !Object.hasOwn(row, 'raw'))
    }
  })
})
