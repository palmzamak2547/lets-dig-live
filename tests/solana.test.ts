import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { solanaBlock } from '../server/chain/solana.ts'

const genesis = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
const slot = 481659466
const hash = 'CYordPGwJqMnXf4KepnZ7bNddngENioP2TbdT83Qxq7s'

function clock(head = slot) {
  const bytes = Buffer.alloc(40)
  bytes.writeBigUInt64LE(BigInt(head))
  return {
    context: { slot: head },
    value: { owner: 'Sysvar1111111111111111111111111111111111111', executable: false, space: 40,
      data: [bytes.toString('base64'), 'base64'] },
  }
}

function fixture(t: TestContext) {
  const results: unknown[] = [genesis, clock(), { blockhash: hash }]
  const calls: { url: string; init: RequestInit; request: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body))
    calls.push({ url, init, request })
    init.signal?.throwIfAborted()
    const result = results[request.id - 1]
    return result instanceof Response ? result : Response.json({ jsonrpc: '2.0', id: request.id, result })
  })
  return { calls, results }
}

test('Solana reads only finalized public metadata on one deadline', async t => {
  const { calls } = fixture(t)
  assert.deepEqual(await solanaBlock(), { slot, hash })
  assert.deepEqual(calls.map(c => c.request), [
    { jsonrpc: '2.0', id: 1, method: 'getGenesisHash', params: [] },
    { jsonrpc: '2.0', id: 2, method: 'getAccountInfo', params: [
      'SysvarC1ock11111111111111111111111111111111', { commitment: 'finalized', encoding: 'base64' },
    ] },
    { jsonrpc: '2.0', id: 3, method: 'getBlock', params: [slot, {
      commitment: 'finalized', transactionDetails: 'none', maxSupportedTransactionVersion: 0, rewards: false,
    }] },
  ])
  for (const { url, init } of calls) {
    assert.equal(url, 'https://solana-rpc.publicnode.com')
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(init.headers, { 'content-type': 'application/json' })
    assert.ok(init.signal instanceof AbortSignal)
    assert.equal(init.signal, calls[0].init.signal)
  }
})

test('Solana replay requests the exact recorded slot even when the head advances', async t => {
  const { calls, results } = fixture(t)
  results[1] = clock(slot + 10)
  assert.deepEqual(await solanaBlock(slot), { slot, hash })
  assert.equal(JSON.parse(String(calls[2].init.body)).params[0], slot)
})

test('The Clock account must belong to Sysvar and match the finalized bank exactly', async t => {
  const { calls, results } = fixture(t)
  const { context, value } = clock()
  const invalid = [
    null, { context, value: null }, clock(0), clock(2 ** 53),
    { context, value: clock(slot + 1).value }, { context: { slot: String(slot) }, value },
    ...[
      { owner: '11111111111111111111111111111111' }, { executable: true }, { space: 8 },
      { data: [value.data[0], 'base58'] }, { data: ['!', 'base64'] },
      { data: [value.data[0].slice(0, 12), 'base64'] }, { data: [value.data[0] + ' ', 'base64'] },
    ].map(change => ({ context, value: { ...value, ...change } })),
  ]
  for (const result of invalid) {
    results[1] = result
    await assert.rejects(solanaBlock())
  }
  assert.equal(calls.length, 2 * invalid.length)
  assert.ok(calls.every(call => call.url === 'https://solana-rpc.publicnode.com'))
})

test('Invalid slots make no requests and a future slot never reaches getBlock', async t => {
  const { calls } = fixture(t)
  for (const n of [0, -1, 1.2, 2 ** 53, NaN, Infinity, null, '1', '01', '+1', false]) {
    await assert.rejects(solanaBlock(n as number))
  }
  assert.equal(calls.length, 0)
  await assert.rejects(solanaBlock(slot + 1))
  assert.equal(calls.length, 2)
})

test('Wrong genesis, malformed finalized slot or skipped block never returns a fallback', async t => {
  const { calls, results } = fixture(t)
  results[0] = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
  await assert.rejects(solanaBlock())
  assert.equal(calls.length, 1)
  results[0] = genesis
  for (const n of [-1, 0, null, String(slot), 2 ** 53, 7.2]) {
    results[1] = n
    await assert.rejects(solanaBlock())
  }
  results[1] = clock(slot + 10)
  for (const skipped of [null, [], {}, Response.json({ jsonrpc: '2.0', id: 3, error: { code: -32007 } })]) {
    results[2] = skipped
    await assert.rejects(solanaBlock(slot))
  }
})

test('Blockhash must be a nonzero base58 encoding of 32 bytes', async t => {
  const { results } = fixture(t)
  for (const blockhash of [null, 123, '', '1'.repeat(32), '0' + hash.slice(1), 'z'.repeat(44), '2'.repeat(32)]) {
    results[2] = { blockhash }
    await assert.rejects(solanaBlock())
  }
  const leadingZeros = '1'.repeat(31) + '2'
  results[2] = { blockhash: leadingZeros }
  assert.deepEqual(await solanaBlock(), { slot, hash: leadingZeros })
})

test('HTTP errors, oversized bodies, malformed JSON and mismatched RPC responses are rejected', async t => {
  const { results } = fixture(t)
  const good = { jsonrpc: '2.0', id: 1, result: genesis }
  for (const bad of [
    Response.json(good, { status: 429 }),
    Response.json(good, { headers: { 'content-length': '2049' } }),
    new Response(' '.repeat(2048) + JSON.stringify(good)),
    new Response('not JSON'), new Response(null), Response.json(null),
    Response.json({ ...good, id: '1' }), Response.json({ ...good, id: 2 }),
    Response.json({ ...good, jsonrpc: '1.0' }), Response.json({ ...good, error: {} }),
  ]) {
    results[0] = bad
    await assert.rejects(solanaBlock())
  }
})

test('Transport failure restarts from genesis with the same pinned slot and deadline',async t=>{
  const endpoints:string[]=[]
  let deadline:AbortSignal|undefined
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    const {id,params}=JSON.parse(String(init.body))
    endpoints.push(url+' '+id)
    deadline??=init.signal!
    assert.equal(init.signal,deadline)
    if(endpoints.length===2)return new Response(null,{status:503})
    if(id===3)assert.equal(params[0],slot)
    return Response.json({id,jsonrpc:'2.0',result:[genesis,clock(slot+100),{blockhash:hash}][id-1]})
  })
  assert.deepEqual(await solanaBlock(slot),{slot,hash})
  assert.deepEqual(endpoints,[
    'https://solana-rpc.publicnode.com 1','https://solana-rpc.publicnode.com 2',
    'https://api.mainnet.solana.com 1','https://api.mainnet.solana.com 2','https://api.mainnet.solana.com 3',
  ])
})

test('One expired deadline halts the whole lookup', async t => {
  const { calls } = fixture(t)
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort())
  await assert.rejects(solanaBlock(), { name: 'AbortError' })
  assert.equal(calls.length, 1)
})
