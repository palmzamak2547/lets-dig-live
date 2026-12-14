import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Hex } from 'viem'
import { compile } from '../../scripts/chain/compile.ts'
import { verifyEtch } from '../../scripts/chain/smoke.ts'
import { abi } from '../../server/chain/hall.ts'
import { ChainClient, packDNA, sigil, type Confirmation } from '../../src/chain/index.ts'
import { guestFor } from '../../src/chain/guest.ts'
import { FORMS, ORES, nameOf, type DNA } from '../../src/core/dna.ts'
import { localTestChain } from './harness.ts'
import { checkMetadata, gateway, memoryStore } from './support.ts'

test('both DNA versions share one local Hall across three strata', async t => {
  const local = await localTestChain()
  t.after(local.close)
  const { hall } = local
  const { rpc, account } = hall.kub
  const address = hall.contract
  const signer = account!.address
  const nonce = () => rpc.getTransactionCount({ address: signer })
  const gas = async (receipt: Confirmation) => Number((await rpc.getTransactionReceipt({ hash: receipt.hash as Hex })).gasUsed)
  const store = memoryStore()
  const guest = guestFor(store)
  const server = await gateway(local.chainApi)
  t.after(server.stop)
  const client = () => new ChainClient(undefined, store, server.request)
  const v1: DNA = { version: 1, grade: 5, form: 0, seed: 0xffffffff, alloy: [5, 2, 5, 4] }
  const v2: DNA = { ...v1, version: 2, alloy: [...v1.alloy, 0, 0, 0, 0, 0, 0, 0, 0] }

  await t.test('the exact live smoke path validates a hidden twelve-ore hammer, then reuses its receipt', async () => {
    const n = await nonce()
    const one = await verifyEtch(hall, signer)
    const two = await verifyEtch(hall, signer)
    assert.equal(one.tokenId, 1)
    assert.equal(one.hash, two.hash)
    assert.equal(await nonce(), n + 1)
    assert.deepEqual((await hall.read(0)).hall!.picks, [])
    t.diagnostic('Local gas for v2 twelve-ore hidden etch ' + one.gas)
  })

  await t.test('the Paris contract independently rejects malformed data in v1 and v2 and floors beyond the Hush', async () => {
    const artifact = compile('HallOfEchoes')
    const params = { abi: artifact.abi, address, account: signer }
    const etch = (bits: bigint) => rpc.simulateContract({
      ...params, functionName: 'etch', args: [guest.address, bits, 'Stillheart', 'หัวใจแห่งความสงัด', false],
    })
    await etch(BigInt(packDNA(v1)))
    await etch(BigInt(packDNA(v2)))
    for (const bits of [
      0x11580000ffffffffn, 0x20580000ffffffffn, 0x125800000000000000ffffffffn, 0x235800000000000000ffffffffn,
      0x220800000000000000ffffffffn, 0x226800000000000000ffffffffn, 0x22500000000000001100000000n,
      0x22500000000000000f00000000n, 0x225800000000000001ffffffffn, 0x325800000000000000ffffffffn,
    ]) await assert.rejects(etch(bits), /BadPick/)
    const record = (floor: number) => rpc.simulateContract({ ...params, functionName: 'record', args: [guest.address, floor] })
    await record(36)
    await assert.rejects(record(37), /BadDive/)
    await assert.rejects(record(0xffffffff), /BadDive/)
  })

  await t.test('mixed pending jobs, the last floor, names and cached receipts survive reconnect and reload', async () => {
    const n = await nonce()
    const v1Proof = await guest.sign({ kind: 'etch', dna: packDNA(v1), reroll: 3 }, address)
    const upgraded = { ...v1Proof, action: { ...v1Proof.action, dna: packDNA(v2) } }
    assert.equal((await hall.relay(upgraded)).status, 'rejected')
    const waiting = client()
    await waiting.refresh()
    local.setOffline(true)
    await waiting.refresh()
    assert.equal(waiting.state.status, 'offline')
    assert.equal(waiting.etch(v2, 23), true)
    assert.equal(waiting.etch(v2, 24), false)
    assert.equal(waiting.etch(v1, 3), true)
    assert.equal(waiting.record(36, true), false)
    assert.equal(waiting.record(37, false), false)
    assert.equal(waiting.record(36, false), true)
    await waiting.refresh()
    assert.equal(waiting.state.pending, 3)
    assert.equal(waiting.getEtch(v2)?.status, 'retry')
    assert.equal(waiting.getEtch(v1)?.status, 'retry')
    assert.equal(waiting.state.lastEtch, undefined)
    assert.equal(await nonce(), n)
    waiting.stop()
    local.setOffline(false)
    const online = client()
    await online.refresh()
    assert.equal(online.state.pending, 0)
    assert.equal(online.state.lastDive?.floor, 36)
    assert.equal(online.state.hall!.dives[0].floor, 36)
    assert.deepEqual(online.state.hall!.picks.map(p => p.dna), [v1, v2])
    assert.deepEqual(online.state.hall!.picks.map(p => p.name), [nameOf(v1, 3), nameOf(v2, 23)])
    const current = online.getEtch(v2)!.receipt!
    const legacy = online.getEtch(v1)!.receipt!
    assert.equal(current.tokenId, 2)
    assert.equal(legacy.tokenId, 3)
    assert.notEqual(current.hash, legacy.hash)
    await checkMetadata(hall, 2, v2, 23)
    await checkMetadata(hall, 3, v1, 3)
    t.diagnostic('Local gas for first public v2 etch ' + await gas(current) + ', floor 36 ' + await gas(online.state.lastDive!))
    assert.equal(await nonce(), n + 3)
    online.stop()

    local.setOffline(true)
    const restored = client()
    await restored.refresh()
    assert.equal(restored.state.address, guest.address)
    assert.equal(restored.state.hall?.cached, true)
    assert.equal(restored.state.lastDive?.cached, true)
    assert.equal(restored.getEtch(v2)?.receipt?.cached, true)
    assert.equal(restored.getEtch(v1)?.receipt?.cached, true)
    assert.equal(restored.getEtch(v2)?.receipt?.hash, current.hash)
    assert.equal(restored.getEtch(v1)?.receipt?.hash, legacy.hash)
    assert.equal(restored.etch(v2), false)
    assert.equal(restored.record(36, false), false)
    local.setOffline(false)
    await restored.refresh()
    assert.equal(restored.state.hall?.cached, false)
    assert.equal(restored.state.lastDive?.cached, false)
    assert.equal(await nonce(), n + 3)
    restored.stop()
  })

  await t.test('all twelve tints and all forms match on-chain SVG, JSON, owner and paginated Hall data', async () => {
    const dataset: DNA[] = [
      ...ORES.map((_, slot): DNA => ({
        version: 2, grade: slot % 5 + 1, form: slot % 3, seed: slot === 0 ? 0 : 0x85703028,
        alloy: ORES.map((_, i) => i === slot ? 16 : 0),
      })),
      ...FORMS.map((_, form): DNA => ({
        version: 2, grade: 5, form, seed: 0xabcdf012, alloy: [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 3, 2],
      })),
    ]
    const expected = new Map<number, DNA>()
    const images = new Set<string>()
    for (const [i, dna] of dataset.entries()) {
      const proof = await guest.sign({ kind: 'etch', dna: packDNA(dna), reroll: i }, address)
      const result = await hall.relay(proof)
      assert.equal(result.status, 'confirmed')
      const id = result.receipt!.tokenId!
      const [owner, token, block] = await rpc.readContract({
        abi, address, functionName: 'birthOf', args: [BigInt(packDNA(dna))],
      })
      assert.equal(owner, guest.address)
      assert.equal(token, id)
      assert.equal(block, result.receipt!.block)
      await checkMetadata(hall, id, dna, i)
      images.add(sigil(dna))
      expected.set(id, dna)
    }
    assert.equal(images.size, dataset.length)
    const first = (await hall.read(0)).hall!
    assert.equal(first.totalPicks, dataset.length + 2)
    assert.equal(first.pages, 3)
    const browser = client()
    for (let page = 0; page < first.pages; page++) {
      const rows = (await hall.read(page, [], first.block)).hall!.picks
      await browser.refresh(page)
      assert.equal(browser.state.status, 'online')
      assert.deepEqual(browser.state.hall!.picks, rows)
      for (const row of rows) {
        assert.equal(row.owner, guest.address)
        if (row.tokenId === 2 || row.tokenId === 3) continue
        assert.deepEqual(row.dna, expected.get(row.tokenId))
        expected.delete(row.tokenId)
      }
    }
    assert.equal(expected.size, 0)
    await browser.refresh(0)
    browser.stop()
    local.setOffline(true)
    const restored = client()
    await restored.refresh()
    assert.equal(restored.state.hall?.cached, true)
    assert.deepEqual(restored.state.hall?.picks, first.picks)
    restored.stop()
  })
})
