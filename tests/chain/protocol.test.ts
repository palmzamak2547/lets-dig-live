import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nameOf, stats, type DNA } from '../../src/core/dna.ts'
import { packDNA, sigil, unpackDNA } from '../../src/chain/codec.ts'
import { guestFor } from '../../src/chain/guest.ts'
import { intent, isAction } from '../../src/chain/protocol.ts'
import { verifyIntent } from '../../server/chain/hall.ts'
import { compile, compiler } from '../../scripts/chain/compile.ts'
import { explorer } from '../../scripts/chain/verification.ts'
import { memoryStore } from './support.ts'

test('64-bit DNA is canonical across all 969 alloys, every grade and unsigned seed extremes', () => {
  const encodings = new Set<string>()
  for (let a = 0; a <= 16; a++) for (let b = 0; b <= 16 - a; b++) for (let c = 0; c <= 16 - a - b; c++) {
    for (let grade = 1; grade <= 5; grade++) {
      const seed = grade % 2 ? 0xffffffff : 0
      const d: DNA = { version: 1, grade, form: 0, alloy: [a, b, c, 16 - a - b - c], seed }
      const wire = packDNA(d)
      const decoded = unpackDNA(wire)
      assert.deepEqual(d, decoded)
      assert.deepEqual(stats(d), stats(decoded))
      assert.deepEqual(nameOf(d, 7), nameOf(decoded, 7))
      assert.notDeepEqual(nameOf(d), nameOf(d, 1))
      encodings.add(wire)
    }
  }
  assert.equal(encodings.size, 969 * 5)
  const d: DNA = { version: 1, form: 0, grade: 5, seed: 0xffffffff, alloy: [16, 0, 0, 0] }
  assert.equal(packDNA(d), '0x10580000ffffffff')
  assert.notEqual(sigil(d), sigil({ ...d, seed: 0xfffffffe }))
  for (const invalid of ['10580000ffffffff', '0x10580000FFFFFFFF', '0x10080000ffffffff', '0x10180001ffffffff', -1n]) {
    assert.throws(() => unpackDNA(invalid))
  }
})

test('guest signatures bind the deployment, DNA, name counter, guest and eligible floor', async () => {
  const alice = guestFor(memoryStore())
  const bob = guestFor(memoryStore())
  const contract = guestFor(memoryStore()).address
  const action = { kind: 'etch', dna: '0x10580000ffffffff', reroll: 17 } as const
  const proof = await alice.sign(action, contract)
  assert.ok(await verifyIntent(proof, contract))
  assert.equal(await verifyIntent(proof, bob.address), undefined)
  for (const edit of [
    { guest: bob.address }, { signature: '0xff' }, { contract: bob.address }, { test: true },
    { action: { ...action, reroll: 19 } }, { action: { ...action, dna: '0x1058000000000000' } },
    { action: { ...action, name: 'unexpected' } }, { action: { kind: 'dive', floor: 2, assisted: false } },
  ]) assert.equal(await verifyIntent({ ...proof, ...edit }, contract), undefined)
  const dive = { kind: 'dive', floor: 1, assisted: false } as const
  const signedDive = await alice.sign(dive, contract)
  assert.ok(await verifyIntent(signedDive, contract))
  assert.equal(await verifyIntent({ ...signedDive, action: { ...dive, floor: 2 } }, contract), undefined)
  assert.equal(isAction({ ...dive, assisted: true }), false)
  assert.equal(isAction({ ...dive, floor: 0 }), false)
  assert.equal(isAction({ ...dive, floor: 1_000_000 }), false)
  assert.equal(isAction({ ...action, reroll: -1 }), false)
  assert.match(intent(dive, contract, alice.address), /25925.*unassisted$/)
})

test('verification sends the exact Paris Standard JSON and treats only an explorer readback as verified', async () => {
  const artifact = compile('Probe')
  const address = guestFor(memoryStore()).address
  let calls = 0
  const request: typeof fetch = async (url, init) => {
    calls++
    assert.ok(String(url).startsWith('https://testnet.kubscan.com/api/v2/smart-contracts/' + address))
    if (init?.method === 'POST') {
      assert.match(String(url), /\/verification\/via\/standard-input$/)
      const form = init.body as FormData
      assert.equal(form.get('compiler_version'), compiler)
      assert.equal(form.get('contract_name'), 'Probe')
      const source = form.get('files[0]') as Blob
      assert.equal(source.type, 'application/json')
      assert.equal(await source.text(), artifact.input)
      assert.equal(JSON.parse(artifact.input).settings.evmVersion, 'paris')
      return Response.json({ message: 'started' })
    }
    return Response.json({ is_verified: calls >= 3, compiler_version: compiler, name: 'Probe' })
  }
  assert.equal(await explorer(request, async () => {})(address, artifact), true)
  assert.equal(calls, 3)
  const partial: typeof fetch = async () => Response.json({
    is_verified: true, is_partially_verified: true, compiler_version: compiler, name: 'Probe',
  })
  assert.equal(await explorer(partial, async () => {})(address, artifact), false)
  assert.equal(await explorer(async () => { throw new Error('offline') })(address, artifact), false)
})
