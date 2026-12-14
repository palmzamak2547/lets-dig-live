import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { test } from 'node:test'
import { parseAbi, parseEther, encodeFunctionData, type Address, type Hex } from 'viem'
import { ChainClient, packDNA } from '../../src/chain/index.ts'
import { guestFor } from '../../src/chain/guest.ts'
import { PAGE_SIZE } from '../../src/chain/protocol.ts'
import { nameOf, type DNA } from '../../src/core/dna.ts'
import { publish } from '../../scripts/chain/publish.ts'
import { Kub } from '../../server/chain/kub.ts'
import { abi, Hall } from '../../server/chain/hall.ts'
import { localChain } from './anvil.ts'
import { checkMetadata, gateway, memoryStore } from './support.ts'

const pick: DNA = { version: 1, form: 0, grade: 4, seed: 0xabcdf012, alloy: [9, 1, 4, 2] }
const action = (dna: DNA, reroll = 0) => ({ kind: 'etch' as const, dna: packDNA(dna), reroll })
const dive = (floor: number) => ({ kind: 'dive' as const, floor, assisted: false as const })
const guest = () => guestFor(memoryStore())

test('Paris EVM contract, guest relay, Hall and cache', async t => {
  mkdirSync('work/chain', { recursive: true })
  const dir = mkdtempSync('work/chain/anvil-')
  const local = await localChain()
  t.after(local.stop)
  const { account, url: endpoint, client: rpc } = local
  const signer = account.address
  const kub = new Kub({ account, endpoint, directory: dir })
  const nonce = () => rpc.getTransactionCount({ address: signer })

  await t.test('public destinations cannot be overridden and a changed chain ID prevents signing', async () => {
    assert.throws(() => new Kub({ endpoint: 'https://invalid.example' }), /unsupported-rpc/)
    await local.changeChainId(31337)
    try { await assert.rejects(kub.submit({ data: '0x00' }), /wrong-network/) }
    finally { await local.changeChainId(25925) }
    assert.equal(await nonce(), 0)
  })

  const sequence: string[] = []
  const deployed = await publish(kub, {
    verify: async (_, artifact) => { sequence.push(artifact.name); return false },
    checkpoint: d => { assert.equal(d.chainId, 25925); sequence.push('save') },
  })
  const address = deployed.hall.address
  const hall = new Hall(kub, address)
  const metadata = checkMetadata.bind(null, hall)

  await t.test('the low-cost probe precedes the Hall, both are legacy, and the initial leaderboard is empty', async () => {
    assert.deepEqual(sequence, ['Probe', 'save', 'HallOfEchoes', 'save'])
    assert.equal(deployed.probe.verified, false)
    assert.equal(deployed.hall.verified, false)
    assert.equal(deployed.reserveWei, parseEther('2.5').toString())
    for (const item of [deployed.probe, deployed.hall]) {
      const transaction = await rpc.getTransaction({ hash: item.hash as Hex })
      assert.equal(transaction.type, 'legacy')
      assert.equal(transaction.chainId, 25925)
      assert.equal(transaction.gasPrice.toString(), item.gasPriceWei)
    }
    const result = await hall.read(0)
    assert.equal(result.status, 'online')
    assert.deepEqual(result.hall?.dives, [])
    assert.deepEqual(result.hall?.picks, [])
    assert.equal(result.hall?.pages, 1)
    t.diagnostic('Local gas for Probe ' + deployed.probe.gas + ', Hall ' + deployed.hall.gas)
  })

  await t.test('ERC-721 and metadata interfaces, signer-only writes, duplicate and input guards', async () => {
    const token = parseAbi(['function supportsInterface(bytes4 interfaceId) view returns (bool)'])
    for (const id of ['0x80ac58cd', '0x5b5e139f'] as const) {
      assert.equal(await rpc.readContract({ address, abi: token, functionName: 'supportsInterface', args: [id] }), true)
    }
    const owner = guest().address
    const write = (user: Address, dna: bigint, en = 'A') => rpc.simulateContract({
      abi, address, account: user, functionName: 'etch', args: [owner, dna, en, 'ชื่อ', false],
    })
    await assert.rejects(write(owner, BigInt(packDNA(pick))))
    await assert.rejects(write(signer, 0n))
    await assert.rejects(write(signer, BigInt(packDNA(pick)), 'bad"name'))
    await assert.rejects(rpc.simulateContract({ address, abi, functionName: 'record', args: [owner, 6], account: owner }))
    await assert.rejects(rpc.readContract({ address, abi, functionName: 'page', args: [0n, 33n] }))
    const hidden = await hall.smoke(pick)
    assert.equal(hidden.tokenId, 1)
    t.diagnostic('Local gas for hidden smoke ' + (await rpc.getTransactionReceipt({ hash: hidden.hash as Hex })).gasUsed)
    await assert.rejects(write(signer, BigInt(packDNA(pick))))
    await metadata(1, pick)
    assert.equal((await hall.smoke(pick)).hash, hidden.hash)
    assert.equal((await hall.read(0)).hall?.totalPicks, 0)
    assert.equal(await nonce(), 3)
    const transfer = parseAbi(['function transferFrom(address from, address to, uint256 tokenId)'])
    await kub.submit({ to: address, data: encodeFunctionData({
      abi: transfer, functionName: 'transferFrom', args: [signer, owner, 1n],
    }) })
    assert.equal(await rpc.readContract({ address, abi, functionName: 'ownerOf', args: [1n] }), owner)
    await metadata(1, pick)
    assert.equal((await hall.read(0)).hall?.totalPicks, 0)
  })

  const vector: DNA = { version: 1, grade: 5, form: 0, seed: 0xffffffff, alloy: [0, 7, 8, 1] }
  const store = memoryStore()
  const player = guestFor(store)
  const proof = await player.sign(action(vector, 11), address)
  const before = await local.test.snapshot()
  const web = await gateway(hall)
  t.after(web.stop)
  const current = () => new ChainClient(undefined, store, web.request)
  const offline = async () => { throw new Error('Unavailable') }

  await t.test('a failed cache write identifies the queue as temporary until the same job can be saved', async () => {
    const memory = memoryStore()
    let full = true
    const client = new ChainClient(undefined, {
      getItem: memory.getItem,
      setItem(key, value) {
        if (full && key === 'letsdig.hall.v1') throw new Error('No room')
        memory.setItem(key, value)
      },
    }, offline)
    await client.refresh()
    assert.equal(client.queueInMemoryOnly, true)
    assert.equal(client.etch(vector, 11), true)
    await client.refresh()
    assert.equal(client.queueInMemoryOnly, true)
    assert.equal(client.getEtch(vector)?.status, 'retry')
    assert.equal(memory.getItem('letsdig.hall.v1'), null)
    full = false
    await client.refresh()
    assert.equal(client.queueInMemoryOnly, false)
    client.stop()
    const restored = new ChainClient(undefined, memory, offline)
    assert.equal(restored.state.pending, 1)
    assert.equal(restored.getEtch(vector)?.status, 'retry')
    assert.equal(restored.etch(vector, 11), false)
    assert.equal(restored.state.lastEtch, undefined)
    restored.stop()
  })

  await t.test('offline jobs survive a reload and lost acknowledgement, assisted dives never enter the relay', async () => {
    const waiting = new ChainClient(undefined, store, offline)
    assert.equal(waiting.record(3, true), false)
    assert.equal(waiting.record(0, false), false)
    assert.equal(waiting.etch(vector, 11), true)
    assert.equal(waiting.etch(vector, 24), false)
    assert.equal(waiting.record(3, false), true)
    await waiting.refresh()
    assert.equal(waiting.state.status, 'offline')
    assert.equal(waiting.state.pending, 2)
    assert.equal(waiting.getEtch(vector)?.status, 'retry')
    assert.equal(waiting.state.lastEtch, undefined)
    waiting.stop()
    const n = await nonce()
    const dropped = new ChainClient(undefined, store, async (url, options) => {
      if (!options?.body) return web.request(url, options)
      assert.ok(!String(options.body).includes(store.getItem('letsdig.guest.v1')!))
      const res = await web.request(url, options)
      assert.equal((await res.json()).status, 'confirmed')
      throw new Error('Response lost')
    })
    await dropped.refresh()
    assert.equal(dropped.state.lastEtch, undefined)
    assert.equal(dropped.state.pending, 2)
    assert.equal(await nonce(), n + 1)
    dropped.stop()

    const live = current()
    await live.refresh()
    assert.equal(live.state.status, 'online')
    assert.equal(live.state.address, player.address)
    assert.equal(live.state.pending, 0)
    assert.equal(live.state.lastEtch?.tokenId, 2)
    assert.equal(live.state.lastDive?.floor, 3)
    assert.equal(live.getEtch(vector)?.status, 'confirmed')
    assert.equal(live.state.lastEtch?.cached, false)
    assert.equal(live.state.hall?.totalPicks, 1)
    assert.equal(live.state.hall?.totalDives, 1)
    assert.equal(live.state.hall?.picks[0].tokenId, 2)
    assert.equal(live.state.hall?.picks[0].owner, player.address)
    assert.deepEqual(live.state.hall?.picks[0].dna, vector)
    assert.deepEqual(live.state.hall?.picks[0].name, nameOf(vector, 11))
    assert.equal(await nonce(), n + 2)
    assert.equal(live.record(3, false), false)
    assert.equal(live.record(1, false), false)
    assert.equal(live.state.hall?.dives[0].floor, 3)
    assert.match(live.state.lastEtch!.url, /^https:\/\/testnet\.kubscan\.com\/tx\/0x[0-9a-f]{64}$/)
    const receipt = await rpc.getTransactionReceipt({ hash: live.state.lastEtch!.hash as Hex })
    assert.equal(Number(receipt.blockNumber), live.state.lastEtch?.block)
    assert.equal(receipt.blockHash, live.state.lastEtch?.blockHash)
    const firstDive = await rpc.getTransactionReceipt({ hash: live.state.lastDive!.hash as Hex })
    t.diagnostic('Local gas for first public etch ' + receipt.gasUsed + ', first dive ' + firstDive.gasUsed)
    await metadata(2, vector, 11)
    live.stop()
    const cached = new ChainClient(undefined, store, offline)
    await cached.refresh()
    assert.equal(cached.state.hall?.cached, true)
    assert.equal(cached.state.lastEtch?.cached, true)
    assert.equal(cached.state.lastEtch?.hash, receipt.transactionHash)
    assert.equal(cached.state.lastDive?.cached, true)
    cached.stop()
  })

  await t.test('out-of-band replay consults contract provenance and the stored birth block, even without the journal', async () => {
    const n = await nonce()
    const recovered = new Hall(new Kub({ account, endpoint, directory: dir + '/independent' }), address)
    const first = await recovered.relay(proof)
    assert.equal(first.status, 'confirmed')
    assert.equal(first.receipt?.tokenId, 2)
    assert.equal((await recovered.relay(await player.sign(action(vector, 29), address))).receipt?.hash, first.receipt?.hash)
    assert.equal((await recovered.relay(await player.sign(dive(3), address))).receipt?.floor, 3)
    assert.equal((await recovered.relay(await player.sign(dive(2), address))).reason, 'not-deeper')
    assert.equal((await recovered.relay(await guest().sign(action(vector), address))).reason, 'already-etched')
    assert.equal((await recovered.relay({ ...proof, test: true })).status, 'rejected')
    assert.equal((await recovered.relay({ ...proof, guest: signer })).status, 'rejected')
    assert.equal(await nonce(), n)
    await metadata(2, vector, 11)
  })

  await t.test('a real local reorg invalidates old confirmations and remints once on the new history', async () => {
    const client = current()
    const old = client.state.lastEtch!.blockHash
    await local.test.revert({ id: before })
    await local.test.mine({ blocks: 3 })
    assert.equal((await hall.read(0)).hall?.totalPicks, 0)
    await client.refresh()
    assert.equal(client.state.pending, 0)
    assert.ok(client.state.lastEtch?.hash)
    assert.notEqual(client.state.lastEtch.blockHash, old)
    assert.equal(client.state.lastDive?.floor, 3)
    assert.equal(client.state.hall?.totalPicks, 1)
    assert.equal(client.state.hall?.totalDives, 1)
    await metadata(2, vector, 11)
    client.stop()
  })

  await t.test('overlapping requests and interrupted raw transmission preserve the nonce and etch once', async t => {
    const n = await nonce()
    const request = await player.sign(action({ ...pick, seed: 4242 }), address)
    const fail = t.mock.method(kub.rpc, 'sendRawTransaction', async () => { throw new Error('Disconnected') })
    assert.equal((await hall.relay(request)).status, 'retry')
    assert.equal(await nonce(), n)
    fail.mock.restore()
    const reboot = new Hall(new Kub({ account, endpoint, directory: dir }), address)
    const replies = await Promise.all([hall.relay(request), reboot.relay(request)])
    assert.ok(replies.some(r => r.status === 'confirmed'))
    assert.equal((await reboot.relay(request)).status, 'confirmed')
    assert.equal(await nonce(), n + 1)
  })

  await t.test('a disabled relay or missing receipt leaves a retryable queue and never produces a confirmation', async () => {
    const n = await nonce()
    let disabled = true
    const unconfirmed = new ChainClient(undefined, memoryStore(), async (path, init) => {
      if (disabled) return Response.json({ status: 'disabled', reason: 'not-deployed' })
      if (init?.body) return Response.json({ status: 'confirmed' })
      return web.request(path, init)
    })
    const draft = { ...pick, seed: 8585 }
    unconfirmed.etch(draft)
    await unconfirmed.refresh()
    assert.equal(unconfirmed.state.status, 'disabled')
    assert.equal(unconfirmed.state.pending, 1)
    assert.equal(unconfirmed.state.lastEtch, undefined)
    disabled = false
    await unconfirmed.refresh()
    assert.equal(unconfirmed.getEtch(draft)?.status, 'retry')
    assert.equal(unconfirmed.state.lastEtch, undefined)
    assert.equal(await nonce(), n)
    unconfirmed.stop()
  })

  await t.test('pagination preserves a snapshot and byte-for-byte waveform metadata for all four dominant ores', async () => {
    for (let i = 0; i < PAGE_SIZE; i++) {
      const dna: DNA = { ...pick, alloy: [0, 1, 2, 3].map(index => index === i % 4 ? 16 : 0), grade: i % 5 + 1, seed: i }
      const result = await hall.relay(await player.sign(action(dna, i), address))
      assert.equal(result.status, 'confirmed')
      await metadata(result.receipt!.tokenId!, dna, i)
    }
    const head = (await hall.read(0)).hall!
    assert.equal(head.pages, 2)
    assert.equal(head.picks.length, PAGE_SIZE)
    const extra = { ...pick, seed: 0x44444444 }
    assert.equal((await hall.relay(await player.sign(action(extra), address))).status, 'confirmed')
    const next = (await hall.read(1, [], head.block)).hall!
    assert.equal(next.block, head.block)
    assert.equal(new Set([...head.picks, ...next.picks].map(p => p.tokenId)).size, head.totalPicks)
    assert.equal(next.picks.at(-1)?.tokenId, 2)
    assert.equal((await hall.read(0)).hall!.totalPicks, head.totalPicks + 1)
    assert.equal((await hall.read(1_000)).hall!.page, 1)
  })

  await t.test('bounded descending leaderboard retains every personal best without duplicate guests', async () => {
    const entrants = Array.from({ length: 33 }, () => guest())
    for (let i = 0; i < entrants.length; i++) {
      const response = await hall.relay(await entrants[i].sign(dive(i % 5 + 1), address))
      assert.equal(response.status, 'confirmed')
    }
    for (const miner of [entrants[0], entrants[32], player]) {
      assert.equal((await hall.relay(await miner.sign(dive(6), address))).status, 'confirmed')
    }
    const pages = await Promise.all([0, 1, 2, 3].map(n => hall.read(n)))
    const rows = pages.flatMap(page => page.hall!.dives)
    assert.equal(rows.length, 32)
    assert.equal(new Set(rows.map(entry => entry.owner)).size, 32)
    assert.ok(rows.every((row, i) => !i || row.floor <= rows[i - 1].floor))
    assert.deepEqual(rows.slice(0, 3).map(row => row.owner), [entrants[0].address, entrants[32].address, player.address])
    assert.equal((await rpc.readContract({ address, abi, functionName: 'bestDive', args: [entrants[30].address] }))[1], 1)
    assert.equal((await hall.relay(await player.sign(dive(5), address))).reason, 'not-deeper')
  })

  await t.test('rechecking verification is gas-free and a deliberate fresh deployment rejects old guest signatures', async t => {
    const n = await nonce()
    const options = { prior: deployed, verify: async () => false, checkpoint: () => {} }
    const repeated = await publish(kub, options)
    assert.equal(repeated.hall.address, address)
    assert.equal(await nonce(), n)
    const fresh = await publish(kub, { ...options, fresh: true })
    assert.notEqual(fresh.hall.address, address)
    assert.equal(fresh.probe.address, deployed.probe.address)
    assert.equal(await nonce(), n + 1)
    const clean = new Hall(kub, fresh.hall.address)
    assert.equal((await clean.relay(proof)).status, 'rejected')
    const blank = (await clean.read(0)).hall!
    assert.equal(blank.totalPicks + blank.totalDives, 0)
    const freshWeb = await gateway(clean)
    t.after(freshWeb.stop)
    const visitor = new ChainClient(undefined, store, freshWeb.request)
    await visitor.refresh()
    assert.equal(visitor.state.contract, fresh.hall.address)
    assert.equal(visitor.state.lastEtch, undefined)
    assert.equal(visitor.state.lastDive, undefined)
    assert.equal(visitor.state.pending, 0)
    assert.equal(await nonce(), n + 1)
    visitor.stop()
  })

  await t.test('read-only Hall, origin checks, relay rate limit and reserved gas', async () => {
    const readOnly = await new Hall(new Kub({ endpoint }), address).read(0)
    assert.equal(readOnly.status, 'disabled')
    assert.ok(readOnly.hall?.picks.length)
    const endpointPath = '/api/chain/relay'
    const form = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proof) }
    const unauthorised = await web.request(endpointPath, { ...form, headers: { ...form.headers, Origin: 'https://untrusted.example' } })
    assert.equal(unauthorised.status, 403)
    assert.equal((await web.request('/api/chain/hall?page=-1')).status, 400)
    assert.equal((await web.request(endpointPath, { ...form, body: '{' })).status, 400)
    const n = await nonce()
    const bad = { ...form, body: JSON.stringify({ ...proof, action: { ...proof.action, name: 'disallowed' } }) }
    let rate = false
    for (let i = 0; i < 11; i++) rate ||= (await (await web.request(endpointPath, bad)).json()).reason === 'rate'
    assert.ok(rate)
    assert.equal(await nonce(), n)
    const budget = parseEther('2.50001')
    await local.test.setBalance({ address: signer, value: budget })
    const again = new Kub({ account, endpoint, directory: dir })
    assert.equal(again.reserve(), parseEther('2.5'))
    const request = await player.sign(action({ ...pick, seed: 6868 }), address)
    const blocked = await new Hall(again, address).relay(request)
    assert.equal(blocked.reason, 'reserve')
    assert.equal(blocked.status, 'retry')
    assert.equal(await rpc.getBalance({ address: signer }), budget)
    assert.equal(await nonce(), n)
    await local.test.setBalance({ address: signer, value: parseEther('2.5') })
    assert.equal((await hall.read(0)).reason, 'reserve')
  })
})
