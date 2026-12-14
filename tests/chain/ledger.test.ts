import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { test } from 'node:test'
import { encodeFunctionData, parseAbi, zeroAddress, type Hex } from 'viem'
import { compile } from '../../scripts/chain/compile.ts'
import { estimate } from '../../scripts/chain/estimate.ts'
import { verifyEtch } from '../../scripts/chain/smoke.ts'
import { abi, Hall } from '../../server/chain/hall.ts'
import { Kub } from '../../server/chain/kub.ts'
import { guestFor } from '../../src/chain/guest.ts'
import {
  ChainClient, alloyKey, packDNA, DAILY_CAP, PAGE_SIZE, validDestination,
  type Confirmation, type Landing,
} from '../../src/chain/index.ts'
import { isAction, type Action } from '../../src/chain/protocol.ts'
import type { DNA } from '../../src/core/dna.ts'
import { localTestChain } from './harness.ts'
import { checkMetadata, gateway, memoryStore } from './support.ts'

const classic: DNA = { version: 1, grade: 1, form: 0, seed: 9, alloy: [0, 5, 5, 6] }
const hammer: DNA = {
  version: 2, grade: 5, form: 2, seed: 44, alloy: [...classic.alloy, 0, 0, 0, 0, 0, 0, 0, 0],
}
const discover = (dna: DNA): Action => ({ kind: 'discover', dna: packDNA(dna), assisted: false })
const landing = (id: number, overrides: Partial<Landing> = {}): Landing => ({
  id: id.toString(16).padStart(32, '0'), x: -5, y: 190, floor: 32, lost: false, rare: 0, assisted: false, ...overrides,
})
const land = (id: number, options: Partial<Landing> = {}): Action => ({ ...landing(id, options), kind: 'land' })

test('CLI sample cost scales with the node gas price and excludes alternative dive outcomes', () => {
  const result = estimate(30_000_000_000n)
  assert.equal(result.gwei, '30')
  assert.equal(result.typical.length, 7)
  assert.equal(result.variants.length, 3)
  assert.deepEqual(result.total, { action: 'Sample total', gas: 5_197_513, tKUB: '0.15592539' })
  assert.equal(estimate(60_000_000_000n).total.tKUB, '0.31185078')
})

test('World Firsts, dive sites, Last Light and releases on a real Paris EVM', async t => {
  const local = await localTestChain()
  t.after(local.close)
  const { hall, endpoint, test: evm } = local
  const { rpc, account } = hall.kub
  const signer = account!.address
  const contract = hall.contract
  const artifact = compile('HallOfEchoes')
  const params = { address: contract, account: signer, abi: artifact.abi }
  const fresh = () => new Hall(new Kub({
    account, endpoint, directory: mkdtempSync('work/chain/recovery-'),
  }), contract)
  const gas = async (r: Confirmation) => Number((await rpc.getTransactionReceipt({ hash: r.hash as Hex })).gasUsed)
  const nonce = () => rpc.getTransactionCount({ address: signer })
  const guest = guestFor(memoryStore())
  const rival = guestFor(memoryStore())
  const relay = async (a: Action, who = guest) => hall.relay(await who.sign(a, contract))
  const page = async () => (await hall.read(0)).hall!

  await t.test('a first is independent of mint, seed, grade, version, name and form', async () => {
    const code = await rpc.getCode({ address: contract })
    const size = (code!.length - 2) / 2
    assert.ok(size > 0 && size < 24_576)
    t.diagnostic('Paris contract size, init bytes ' + (artifact.bytecode.length - 2) / 2 + ', runtime bytes ' + size)
    await verifyEtch(hall, signer)
    const etch = await relay({ kind: 'etch', dna: packDNA(hammer), reroll: 4 }, rival)
    assert.equal(etch.status, 'confirmed')
    assert.equal((await page()).totalFirsts, 0)
    assert.equal(alloyKey(classic), alloyKey(hammer))
    assert.notEqual(packDNA(classic), packDNA(hammer))
    const proof = await guest.sign(discover(classic), contract)
    const n = await nonce()
    const first = await hall.relay(proof)
    assert.equal(first.status, 'confirmed')
    assert.equal(first.receipt?.alloy, alloyKey(classic))
    assert.equal(await nonce(), n + 1)
    t.diagnostic('Local gas for World First ' + await gas(first.receipt!))
    const same = await fresh().relay(await guest.sign(discover(hammer), contract))
    assert.equal(same.receipt?.hash, first.receipt!.hash)
    assert.equal((await relay(discover(hammer), rival)).reason, 'already-discovered')
    assert.equal((await relay(discover({ ...hammer, form: 1 }), rival)).reason, 'already-discovered')
    const wrong = { ...proof, action: { ...proof.action, assisted: true } }
    assert.equal((await hall.relay(wrong)).reason, 'invalid')
    assert.equal((await hall.relay({ ...proof, action: discover(hammer) })).reason, 'invalid')
    assert.equal((await hall.relay({ ...proof, action: { ...proof.action, name: 'unauthorised' } })).reason, 'invalid')
    assert.equal(await nonce(), n + 1)
    const book = await page()
    assert.equal(book.totalFirsts, 1)
    assert.equal(book.totalPicks, 1)
    assert.equal(book.firsts[0].owner, guest.address)
    assert.deepEqual(book.firsts[0].dna, classic)
    assert.equal(book.firsts[0].block, first.receipt!.block)
    const duplicate = { ...params, functionName: 'discover', args: [rival.address, BigInt(packDNA(hammer))] }
    await assert.rejects(rpc.simulateContract(duplicate), /KnownAlloy/)
    await assert.rejects(rpc.simulateContract({ ...duplicate, account: guest.address }), /Unauthorized/)
    await assert.rejects(rpc.simulateContract({ ...duplicate, args: [rival.address, 1n] }), /BadPick/)
    await assert.rejects(rpc.readContract({ abi, address: contract, functionName: 'trail', args: [0n, 33n] }))
  })

  await t.test('only unassisted, bounded, guest-signed endings can request Last Light', async () => {
    const n = await nonce()
    const good = await guest.sign(land(1, { rare: 2 }), contract)
    const invalid = [
      { x: -6 }, { x: 6 }, { x: -1.2 }, { y: -1 }, { y: 216 }, { y: 192, floor: 32 },
      { floor: 0 }, { floor: 37 }, { floor: 31, y: 185, rare: 1 }, { floor: 1.5 },
      { lost: 0 }, { assisted: true }, { assisted: undefined }, { id: '0'.repeat(32) },
      { id: 'F'.repeat(32) }, { id: '0x' + '1'.repeat(32) }, { id: 112 },
      { rare: 65_536 }, { rare: -1 }, { rare: 1.1 }, { extra: true },
    ]
    for (const fields of invalid) {
      const action = { ...good.action, ...fields }
      assert.equal(isAction(action), false)
      assert.equal((await hall.relay({ ...good, action })).reason, 'invalid')
    }
    for (const fields of [{ x: 0 }, { y: 0 }, { rare: 1 }, { lost: true }, { floor: 33 }]) {
      const action = { ...good.action, ...fields }
      assert.equal(isAction(action), true)
      assert.equal((await hall.relay({ ...good, action })).reason, 'invalid')
    }
    const direct = (x: number, y: number, floor: number, rare: number, id = landing(1).id) =>
      rpc.simulateContract({ ...params, functionName: 'land', args: [guest.address, '0x' + id, x, y, floor, false, rare] })
    await direct(5, 215, 36, 65535)
    await direct(-5, 0, 36, 1)
    await direct(0, 0, 1, 0)
    await assert.rejects(direct(-6, 0, 1, 0), /BadDive/)
    await assert.rejects(direct(0, 216, 36, 0), /BadDive/)
    await assert.rejects(direct(0, 0, 37, 0), /BadDive/)
    await assert.rejects(direct(0, 6, 1, 0), /BadDive/)
    await assert.rejects(direct(0, 0, 31, 1), /BadDive/)
    await assert.rejects(direct(0, 0, 1, 0, '0'.repeat(32)), /BadDive/)
    assert.equal(await nonce(), n)
    const book = await page()
    assert.equal(book.totalMarkers, 0)
    assert.equal(book.supply?.remaining, DAILY_CAP)
  })

  await t.test('global UTC pool grants partial and zero without dropping a marker or safe record', async () => {
    const latest = await rpc.getBlock()
    const day = latest.timestamp / 86400n + 1n
    await evm.setNextBlockTimestamp({ timestamp: day * 86400n + 100n })
    const first = await relay(land(1, { rare: 120 }))
    assert.equal(first.status, 'confirmed')
    assert.equal(first.receipt?.granted, 120)
    assert.equal(first.receipt?.best, true)
    const sameIdOtherMiner = land(1, { x: 5, y: 215, floor: 36, lost: true, rare: 40 })
    const partial = await relay(sameIdOtherMiner, rival)
    assert.equal(partial.receipt?.granted, 24)
    assert.equal(partial.receipt?.best, false)
    const depleted = await relay(land(2, { floor: 36, y: 215, rare: 65_535 }))
    assert.equal(depleted.receipt?.granted, 0)
    assert.equal(depleted.receipt?.best, true)
    const ordinary = await relay(land(3, { floor: 33, y: 0, x: 0, rare: 2 }))
    assert.equal(ordinary.receipt?.granted, 0)
    assert.equal(ordinary.receipt?.best, false)
    t.diagnostic('Local gas for safe best and allocation ' + await gas(first.receipt!) +
      ', partial lost ' + await gas(partial.receipt!) + ', subsequent ordinary ' + await gas(ordinary.receipt!))
    const book = await page()
    assert.deepEqual(book.supply, { day: Number(day), cap: DAILY_CAP, remaining: 0 })
    assert.equal(book.totalDives, 1)
    assert.equal(book.totalMarkers, 4)
    assert.equal(book.dives[0].owner, guest.address)
    assert.equal(book.dives[0].floor, 36)
    assert.deepEqual(book.markers.map(row => row.floor), [33, 36, 36, 32])
    assert.deepEqual(book.markers.map(row => row.granted), [0, 0, 24, 120])
    assert.equal(book.markers[3].x, -5)
    assert.equal(book.markers[2].lost, true)
    assert.equal(book.markers[2].y, 215)
    assert.equal(book.markers[2].owner, rival.address)
    assert.equal(book.markers[2].x, 5)
    const n = await nonce()
    const original = await rival.sign(sameIdOtherMiner, contract)
    assert.equal((await fresh().relay(original)).receipt?.hash, partial.receipt?.hash)
    assert.equal((await relay({ ...sameIdOtherMiner, rare: 45 } as Action, rival)).reason, 'ending-conflict')
    assert.equal((await relay(land(1, { rare: 119 }))).reason, 'ending-conflict')
    await assert.rejects(rpc.simulateContract({
      ...params, functionName: 'land', args: [guest.address, '0x' + landing(1).id, -5, 190, 32, false, 120],
    }), /KnownEnding/)
    await evm.setNextBlockTimestamp({ timestamp: (day + 1n) * 86400n })
    await evm.mine({ blocks: 1 })
    assert.deepEqual((await page()).supply, { day: Number(day + 1n), cap: DAILY_CAP, remaining: DAILY_CAP })
    assert.equal((await hall.relay(original)).receipt?.granted, 24)
    assert.equal((await page()).supply?.remaining, DAILY_CAP)
    assert.equal(await nonce(), n)
    const freshDay = await relay(land(5, { rare: 1 }), rival)
    assert.equal(freshDay.receipt?.granted, 1)
    assert.equal(freshDay.receipt?.best, true)
    assert.equal((await page()).totalDives, 2)
    assert.equal((await page()).supply?.remaining, DAILY_CAP - 1)
  })

  await t.test('pages stay pinned across new firsts and markers while the cap follows the live head', async () => {
    const recipes = Array.from({ length: PAGE_SIZE + 1 }, (_, i): DNA => ({
      ...hammer, alloy: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, i, 16 - i],
    }))
    for (const [i, dna] of recipes.entries()) {
      assert.equal((await relay(discover(dna))).status, 'confirmed')
      assert.equal((await relay(land(i + 11, { x: i - 4 }))).status, 'confirmed')
    }
    const pinned = await page()
    const first = pinned.firsts[0]
    assert.equal(first.owner, guest.address)
    assert.equal(pinned.firsts.length, PAGE_SIZE)
    assert.equal(pinned.markers.length, PAGE_SIZE)
    assert.equal(pinned.pages, 2)
    await relay(land(24, { rare: 5 }))
    await relay(discover({ ...hammer, alloy: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 16, 0] }))
    const next = (await hall.read(1, [], pinned.block)).hall!
    assert.equal(next.block, pinned.block)
    assert.equal(next.supply?.remaining, DAILY_CAP - 6)
    assert.equal(next.totalFirsts, pinned.totalFirsts)
    assert.equal(next.totalMarkers, pinned.totalMarkers)
    assert.equal(new Set([...pinned.firsts, ...next.firsts].map(row => alloyKey(row.dna))).size, pinned.totalFirsts)
    assert.equal(new Set([...pinned.markers, ...next.markers].map(row => row.block)).size, pinned.totalMarkers)
    assert.equal((await page()).totalFirsts, pinned.totalFirsts + 1)
    assert.equal((await page()).totalMarkers, pinned.totalMarkers + 1)
    assert.equal((await hall.read(99)).hall?.page, 1)
  })

  await t.test('only an owned, specifically signed token and DNA can be released once to that destination', async t => {
    const server = await gateway(local.chainApi)
    t.after(server.stop)
    const store = memoryStore()
    const player = guestFor(store)
    let game = new ChainClient(undefined, store, server.request)
    assert.equal(game.move(1, signer), false)
    await game.refresh()
    assert.equal(game.move(1, signer), false)
    const dna = { ...hammer, seed: 123 }
    assert.ok(game.etch(dna))
    await game.refresh()
    const tokenId = game.getEtch(dna)!.receipt!.tokenId!
    assert.ok(tokenId > 0)
    const move = { kind: 'move', dna: packDNA(dna), tokenId, to: signer } as const
    const proof = await player.sign(move, contract)
    const n = await nonce()
    const badChecksum = '0xAAaAaAaaAaAaaAaAaAAaAAAAaaAAaAAAaAaAaAaa'
    for (const bad of ['', 'KUB', zeroAddress, '0x1234', player.address, badChecksum]) {
      assert.equal(validDestination(bad, player.address), false)
      assert.equal(game.move(tokenId, bad), false)
    }
    assert.equal(game.move(tokenId, contract), false)
    assert.equal(validDestination(signer, player.address), true)
    assert.equal(validDestination(signer.toLowerCase(), player.address), true)
    const simulate = (to: Hex, signature: Hex, minter = signer) => rpc.simulateContract({
      ...params, account: minter, functionName: 'release', args: [player.address, BigInt(tokenId), to, signature],
    })
    await simulate(signer, proof.signature)
    await assert.rejects(simulate(rival.address, proof.signature), /Unauthorized/)
    await assert.rejects(simulate(signer, proof.signature, guest.address), /Unauthorized/)
    await assert.rejects(simulate(player.address, proof.signature), /BadRelease/)
    await assert.rejects(simulate(zeroAddress, proof.signature), /BadRelease/)
    await assert.rejects(simulate(contract, proof.signature), /BadRelease/)
    const wrong = await player.sign({ ...move, dna: packDNA(classic) }, contract)
    await assert.rejects(simulate(signer, wrong.signature), /Unauthorized/)
    assert.equal((await hall.relay(wrong)).reason, 'not-owner')
    assert.equal((await relay(move, rival)).reason, 'not-owner')
    assert.equal((await hall.relay({ ...proof, action: { ...move, to: rival.address } })).reason, 'invalid')
    const lower = await player.sign({ ...move, to: badChecksum.toLowerCase() as Hex }, contract)
    assert.equal((await hall.relay({ ...lower, action: { ...move, to: badChecksum } })).reason, 'invalid')
    const timeout = t.mock.method(rpc, 'simulateContract', async () => { throw new Error('Timeout') })
    assert.equal((await hall.relay(proof)).status, 'retry')
    timeout.mock.restore()
    assert.equal(await nonce(), n)
    assert.equal(game.move(tokenId, local.probe), true)
    await game.refresh()
    assert.equal(game.getMove(tokenId)?.status, 'rejected')
    assert.equal(game.getMove(tokenId)?.reason, 'recipient-rejected')
    assert.equal(await nonce(), n)
    assert.equal(game.state.hall?.picks[0].owner, player.address)
    game.stop()
    game = new ChainClient(undefined, store, server.request)
    await game.refresh()
    assert.equal(game.getMove(tokenId)?.status, 'rejected')
    assert.equal(game.move(tokenId, signer), true)
    assert.equal(game.move(tokenId, signer), false)
    await game.refresh()
    const released = game.getMove(tokenId)
    assert.equal(released?.status, 'confirmed')
    assert.equal(released.receipt?.tokenId, tokenId)
    assert.equal(released.receipt?.to, signer)
    assert.equal('signature' in released, false)
    assert.equal(await nonce(), n + 1)
    const owner = () => rpc.readContract({ abi, address: contract, functionName: 'ownerOf', args: [BigInt(tokenId)] })
    assert.equal(await owner(), signer)
    assert.equal(game.state.hall?.picks[0].owner, signer)
    await checkMetadata(hall, tokenId, dna)
    t.diagnostic('Local gas for signed wallet release ' + await gas(released.receipt!))
    assert.equal((await fresh().relay(proof)).receipt?.hash, released.receipt?.hash)
    assert.equal((await relay({ ...move, to: rival.address }, player)).reason, 'already-moved')
    assert.equal(await nonce(), n + 1)
    // Exercise ordinary ERC-721 control by the new owner and a replay after a transfer back.
    const transfer = parseAbi(['function transferFrom(address from, address to, uint256 tokenId)'])
    await hall.kub.submit({ to: contract, data: encodeFunctionData({
      abi: transfer, functionName: 'transferFrom', args: [signer, player.address, BigInt(tokenId)],
    }) })
    assert.equal(await owner(), player.address)
    await assert.rejects(simulate(signer, proof.signature), /BadRelease/)
    assert.equal((await fresh().relay(proof)).receipt?.hash, released.receipt?.hash)
    assert.equal(await nonce(), n + 2)
    assert.equal(await owner(), player.address)
    game.stop()
  })
})

test('Story queue, reload, unacknowledged relay and canonical recovery', async t => {
  const local = await localTestChain()
  t.after(local.close)
  const { hall } = local
  const { rpc, account } = hall.kub
  const signer = account!.address
  const nonce = () => rpc.getTransactionCount({ address: signer })
  const cacheKey = 'letsdig.hall.v1'
  const head = await rpc.getBlock()
  await local.test.setNextBlockTimestamp({ timestamp: (head.timestamp / 86400n + 1n) * 86400n + 100n })
  const store = memoryStore()
  const guest = guestFor(store)
  const server = await gateway(local.chainApi)
  t.after(server.stop)
  const game = (request = server.request) => new ChainClient(undefined, store, request)
  const looseResponses: typeof fetch = async (path, init) => {
    const response = await server.request(path, init)
    if (init?.body && JSON.parse(String(init.body)).action.kind !== 'etch') {
      await response.text()
      throw new Error('Lost after the node replied')
    }
    return response
  }
  let token = 0

  await t.test('offline discovery and marker retries do not block an etch or create false grants', async () => {
    const n = await nonce()
    local.setOffline(true)
    const waiting = game()
    await waiting.refresh()
    assert.equal(waiting.state.status, 'offline')
    assert.equal(waiting.discover(hammer), true)
    assert.equal(waiting.discover(classic), false)
    assert.equal(waiting.land(landing(1, { rare: 7 })), true)
    assert.equal(waiting.land(landing(1, { rare: 2 })), false)
    assert.equal(waiting.land(landing(2, { floor: 36, lost: true, rare: 4 })), true)
    assert.equal(waiting.land(landing(3, { floor: 31, y: 100, rare: 1 })), false)
    assert.equal(waiting.land({ ...landing(3), assisted: true } as unknown as Landing), false)
    assert.equal(waiting.etch(hammer), true)
    await waiting.refresh()
    assert.equal(waiting.state.pending, 4)
    assert.equal(waiting.getLanding(landing(1).id)?.receipt, undefined)
    waiting.stop()
    assert.equal(await nonce(), n)
    local.setOffline(false)
    const dropped = game(looseResponses)
    await dropped.refresh()
    assert.equal(dropped.getEtch(hammer)?.status, 'confirmed')
    token = dropped.getEtch(hammer)!.receipt!.tokenId!
    assert.equal(dropped.getDiscovery(classic)?.status, 'retry')
    assert.equal(dropped.getLanding(landing(1).id)?.status, 'retry')
    assert.equal(dropped.getLanding(landing(2).id)?.receipt, undefined)
    assert.equal(dropped.state.lastDive, undefined)
    assert.equal(dropped.state.pending, 3)
    assert.equal(dropped.state.hall?.totalFirsts, 1)
    assert.equal(dropped.state.hall?.totalMarkers, 2)
    assert.equal(dropped.state.hall?.supply?.remaining, DAILY_CAP - 11)
    assert.equal(await nonce(), n + 4)
    dropped.stop()
    const live = game()
    await live.refresh()
    assert.equal(live.state.pending, 0)
    assert.equal(live.getDiscovery(classic)?.receipt?.alloy, alloyKey(hammer))
    assert.equal(live.getLanding(landing(1).id)?.receipt?.best, true)
    assert.equal(live.getLanding(landing(1).id)?.receipt?.granted, 7)
    assert.equal(live.getLanding(landing(2).id)?.receipt?.best, false)
    assert.equal(live.getLanding(landing(2).id)?.receipt?.granted, 4)
    assert.equal(live.state.lastDive?.floor, 32)
    assert.equal(live.state.lastDive?.id, landing(1).id)
    assert.equal(await nonce(), n + 4)
    live.stop()
  })

  await t.test('only explicit releases are signed and a lost acknowledgement recovers without another transfer', async () => {
    const n = await nonce()
    const raw = JSON.parse(store.getItem(cacheKey)!)
    raw.jobs.push({
      action: { kind: 'move', tokenId: token, to: signer, dna: packDNA(hammer) }, contract: hall.contract, status: 'pending',
    })
    store.setItem(cacheKey, JSON.stringify(raw))
    const live = game(looseResponses)
    await live.refresh()
    assert.equal(live.getMove(token), undefined)
    assert.equal(await nonce(), n)
    assert.equal(live.move(token, signer), true)
    await live.refresh()
    assert.equal(live.getMove(token)?.status, 'retry')
    assert.equal(live.getMove(token)?.receipt, undefined)
    assert.equal(live.state.pending, 1)
    assert.equal(live.state.hall?.picks[0].owner, signer)
    assert.equal(await nonce(), n + 1)
    live.stop()
    local.setOffline(true)
    const waiting = game()
    await waiting.refresh()
    assert.equal(waiting.state.pending, 1)
    assert.equal(waiting.move(token, signer), false)
    waiting.stop()
    local.setOffline(false)
    const restored = game()
    await restored.refresh()
    assert.equal(restored.state.pending, 0)
    assert.equal(restored.getMove(token)?.status, 'confirmed')
    assert.equal(restored.getMove(token)?.receipt?.to, signer)
    assert.equal(restored.getMove(token)?.receipt?.cached, false)
    assert.equal(restored.move(token, guest.address), false)
    assert.equal(await nonce(), n + 1)
    restored.stop()
  })

  const extra: DNA = { ...hammer, alloy: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 16] }
  await t.test('all historical jobs revalidate in bounded batches, including non-bests, firsts and wallet moves', async t => {
    const second = await gateway(hall)
    t.after(second.stop)
    const n = await nonce()
    local.setOffline(true)
    const offline = game()
    await offline.refresh()
    assert.equal(offline.discover(extra), true)
    for (let i = 3; i <= 10; i++) {
      assert.equal(offline.land(landing(i, { x: i - 5, lost: i % 2 === 0, rare: 1 })), true)
    }
    await offline.refresh()
    assert.equal(offline.state.pending, 9)
    offline.stop()
    local.setOffline(false)
    const live = game(second.request)
    await live.refresh()
    assert.equal(live.state.pending, 0)
    assert.equal(live.state.hall?.totalMarkers, 10)
    assert.equal(live.state.hall?.totalFirsts, 2)
    assert.equal(live.state.hall?.totalDives, 1)
    await live.refresh(1)
    assert.equal(live.state.hall?.page, 1)
    assert.equal(live.state.hall?.markers.length, 2)
    live.stop()
    assert.equal(await nonce(), n + 9)
    local.setOffline(true)
    const runs: number[] = []
    let disabled = false
    const restored = game(async (path, init) => {
      const url = new URL(String(path), 'http://127.0.0.1')
      const inspect = url.searchParams.get('inspect')?.split(',').filter(Boolean)
      if (inspect?.length) runs.push(inspect.length)
      if (disabled) return Response.json({ status: 'disabled', reason: 'not-deployed' })
      return server.request(path, init)
    })
    await restored.refresh()
    assert.equal(restored.state.hall?.cached, true)
    assert.equal(restored.state.hall?.page, 1)
    assert.equal(restored.state.lastDive?.cached, true)
    assert.equal(restored.state.lastEtch?.cached, true)
    for (let i = 1; i <= 10; i++) assert.equal(restored.getLanding(landing(i).id)?.receipt?.cached, true)
    assert.equal(restored.getDiscovery(classic)?.receipt?.cached, true)
    assert.equal(restored.getDiscovery(extra)?.receipt?.cached, true)
    assert.equal(restored.getMove(token)?.receipt?.cached, true)
    local.setOffline(false)
    disabled = true
    await restored.refresh()
    assert.equal(restored.state.status, 'disabled')
    assert.equal(restored.getMove(token)?.receipt?.cached, true)
    assert.equal(restored.getLanding(landing(2).id)?.receipt?.cached, true)
    disabled = false
    runs.length = 0
    await restored.refresh()
    assert.deepEqual(runs, [8, 6])
    for (let i = 1; i <= 10; i++) assert.equal(restored.getLanding(landing(i).id)?.receipt?.cached, false)
    assert.equal(restored.getDiscovery(classic)?.receipt?.cached, false)
    assert.equal(restored.getDiscovery(extra)?.receipt?.cached, false)
    assert.equal(restored.getMove(token)?.receipt?.cached, false)
    assert.equal(restored.getEtch(hammer)?.receipt?.cached, false)
    assert.equal(restored.state.lastDive?.cached, false)
    assert.equal(restored.state.lastEtch?.cached, false)
    assert.equal(restored.state.lastDive?.floor, 32)
    assert.equal(restored.state.hall?.supply?.remaining, DAILY_CAP - 19)
    await restored.refresh()
    assert.deepEqual(runs, [8, 6])
    assert.equal(await nonce(), n + 9)
    restored.stop()
  })

  await t.test('canonical grant replaces corrupt local amounts, links are rebuilt and v1 caches remain safe', async () => {
    const n = await nonce()
    const saved = store.getItem(cacheKey)!
    const raw = JSON.parse(saved)
    const grant = raw.jobs.find((job: {action: Action}) => job.action.kind === 'land' && job.action.id === landing(1).id)
    grant.receipt.granted = 0
    grant.receipt.url = 'javascript:bad()'
    raw.hall.picks[0].url = 'javascript:bad()'
    raw.hall.firsts[0].url = 'javascript:bad()'
    raw.hall.markers[0].url = 'javascript:bad()'
    store.setItem(cacheKey, JSON.stringify(raw))
    const live = game()
    assert.equal(live.getLanding(landing(1).id)?.receipt?.cached, true)
    assert.equal(live.getLanding(landing(1).id)?.receipt?.granted, 0)
    assert.match(live.getLanding(landing(1).id)!.receipt!.url, /^https:\/\/testnet\.kubscan\.com\/tx\//)
    const book = live.state.hall!
    for (const row of [book.picks[0], book.firsts[0], book.markers[0]]) assert.match(row.url, /^https:\/\/testnet\.kubscan\.com\//)
    await live.refresh()
    assert.equal(live.getLanding(landing(1).id)?.receipt?.cached, false)
    assert.equal(live.getLanding(landing(1).id)?.receipt?.granted, 7)
    live.stop()
    raw.hall.markers[0].x = 275
    store.setItem(cacheKey, JSON.stringify(raw))
    const damaged = game()
    assert.equal(damaged.state.hall, undefined)
    damaged.stop()
    for (const key of ['firsts', 'totalFirsts', 'markers', 'totalMarkers', 'supply']) delete raw.hall[key]
    raw.hall.pages = 1
    store.setItem(cacheKey, JSON.stringify(raw))
    const legacy = game()
    assert.equal(legacy.state.hall?.cached, true)
    assert.equal(legacy.state.hall?.supply, undefined)
    assert.deepEqual(legacy.state.hall?.firsts, [])
    assert.deepEqual(legacy.state.hall?.markers, [])
    assert.equal(legacy.state.hall?.picks.length, 1)
    legacy.stop()
    store.setItem(cacheKey, saved)
    const malformed = await server.request('/api/chain/hall?inspect=not-a-hash')
    assert.equal(malformed.status, 400)
    assert.equal((await server.request('/api/chain/hall?check=1,2,3,4,5,6,7,8,9')).status, 400)
    assert.equal(await nonce(), n)
  })

  await t.test('reorg drops the old allowance and resolves the new winner before signed retries', async t => {
    const other = await gateway(hall)
    t.after(other.stop)
    const starting = await local.test.snapshot()
    const next = { ...hammer, alloy: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 16, 0] }
    const live = game(other.request)
    await live.refresh()
    assert.equal(live.discover(next), true)
    assert.equal(live.land(landing(11, { x: -3, floor: 35, rare: 50 })), true)
    await live.refresh()
    assert.equal(live.state.hall?.totalMarkers, 11)
    const original = live.getLanding(landing(11).id)!.receipt!
    assert.equal(original.best, true)
    assert.equal(original.granted, 50)
    live.stop()
    await local.test.revert({ id: starting })
    const otherMiner = guestFor(memoryStore())
    assert.equal((await hall.relay(await otherMiner.sign(discover(next), hall.contract))).status, 'confirmed')
    assert.equal((await hall.relay(await otherMiner.sign(land(99, { rare: 123 }), hall.contract))).status, 'confirmed')
    await local.test.mine({ blocks: 2 })
    const now = game(other.request)
    await now.refresh()
    assert.equal(now.state.pending, 0)
    assert.equal(now.getDiscovery(next)?.status, 'rejected')
    assert.equal(now.getDiscovery(next)?.reason, 'already-discovered')
    const current = now.getLanding(landing(11).id)!.receipt!
    assert.notEqual(current.blockHash, original.blockHash)
    assert.equal(current.cached, false)
    assert.equal(current.granted, 2)
    assert.equal(now.state.lastDive?.floor, 35)
    assert.equal(now.state.hall?.supply?.remaining, 0)
    assert.equal(now.state.hall?.totalMarkers, 12)
    assert.equal(now.state.hall?.totalFirsts, 3)
    assert.equal(now.state.hall?.firsts[0].owner, otherMiner.address)
    now.stop()
  })

  await t.test('missing browser storage leaves live reads available and prevents release', async () => {
    const n = await nonce()
    const broken = new ChainClient(undefined, {
      getItem: () => null, setItem: () => { throw new Error('No persistent storage') },
    }, server.request)
    await broken.refresh()
    assert.equal(broken.state.status, 'disabled')
    assert.equal(broken.state.hall?.totalMarkers, 12)
    assert.equal(broken.state.address, undefined)
    assert.equal(broken.move(token, signer), false)
    assert.equal(await nonce(), n)
    broken.stop()
  })
})
