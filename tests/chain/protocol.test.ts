import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { FORMS, ORES, nameOf, stats, type DNA } from '../../src/core/dna.ts'
import { packDNA, sigil, sigilWave, unpackDNA } from '../../src/chain/codec.ts'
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
  // Captured from the v1 release. Keep the original SVG, name and queue key byte-for-byte.
  assert.equal(createHash('sha256').update(sigil(d)).digest('hex'), 'dbe88191dfd29140ee052e09d9359ca9bd09a515287a17f8822a70dd49722a16')
  assert.deepEqual(nameOf(d), { en: 'Dewwake', th: 'รอยตื่นแห่งหยาดน้ำ' })
  assert.notEqual(sigil(d), sigil({ ...d, seed: 0xfffffffe }))
  for (const invalid of ['10580000ffffffff', '0x10580000FFFFFFFF', '0x10080000ffffffff', '0x10180001ffffffff', -1n]) {
    assert.throws(() => unpackDNA(invalid))
  }
})

test('104-bit DNA preserves every v2 pure and two-ore mix across all five grades and three forms', () => {
  assert.equal(ORES.length, 12)
  assert.equal(FORMS.length, 3)
  const encodings = new Set<string>()
  const check = (alloy: number[]) => {
    for (let form = 0; form < 3; form++) for (let grade = 1; grade <= 5; grade++) {
      const dna: DNA = { version: 2, grade, form, seed: grade % 2 ? 0xffffffff : 0, alloy }
      const key = packDNA(dna)
      assert.match(key, /^0x2[0-9a-f]{25}$/)
      assert.deepEqual(unpackDNA(key), dna)
      const stored = unpackDNA(BigInt(key))
      assert.deepEqual(stored, dna)
      assert.deepEqual(stats(stored), stats(dna))
      assert.deepEqual(nameOf(stored, 31), nameOf(dna, 31))
      encodings.add(key)
    }
  }
  for (let first = 0; first < 12; first++) {
    check(ORES.map((_, id) => id === first ? 16 : 0))
    for (let second = first + 1; second < 12; second++) {
      for (let w = 1; w < 16; w++) check(ORES.map((_, id) => id === first ? w : id === second ? 16 - w : 0))
    }
  }
  assert.equal(encodings.size, (12 + 66 * 15) * 3 * 5)
  assert.ok(encodings.has('0x225800000000000000ffffffff'))
  assert.ok(encodings.has('0x225000000000000010ffffffff'))
})

test('the full v2 header and high ore slots contribute to the actual birth waveform', () => {
  const waves = new Set<string>()
  for (let form = 0; form < 3; form++) for (let grade = 1; grade <= 5; grade++) {
    for (let first = 0; first < 5; first++) {
      const alloy = ORES.map((_, id) => id === first ? 16 : 0)
      const dna: DNA = { version: 2, form, grade, seed: 0xdeadbeef, alloy }
      assert.equal(BigInt.asUintN(64, BigInt(packDNA(dna))), 0xdeadbeefn)
      const wave = sigilWave(dna)
      assert.equal(wave.length, 21)
      assert.ok(sigil(dna).includes(wave.map((h, i) => 'M' + (38 + 9 * i) + ' ' + (128 - h) + 'v' + h * 2).join('')))
      waves.add(wave.join(','))
    }
  }
  assert.equal(waves.size, 75)
})

test('DNA keys have a single spelling and reject bad versions, lengths, weights, grades and forms', () => {
  for (const malformed of [
    '0x000000000010580000ffffffff', '0x225800000000000000FFFFFFff', '0x225800000000000000ffffffff0',
    '0x225800000000000000fffffff', '0x20580000ffffffff', '0x235800000000000000ffffffff',
    '0x226800000000000000ffffffff', '0x220800000000000000ffffffff', '0x325800000000000000ffffffff',
    '0x125800000000000000ffffffff', '0x22500000000000000f00000000', '0x22500000000000001100000000',
  ]) {
    assert.throws(() => unpackDNA(malformed), RangeError)
    assert.equal(isAction({ kind: 'etch', dna: malformed, reroll: 0 }), false)
  }
  for (const value of [0n, -1n, 1n << 64n, 1n << 104n, (1n << 104n) - 1n]) {
    assert.throws(() => unpackDNA(value), RangeError)
  }
  const valid: DNA = { version: 2, grade: 1, form: 0, seed: 1, alloy: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 5] }
  assert.deepEqual(unpackDNA(packDNA(valid)), valid)
  for (const bad of [{ form: 3 }, { grade: 6 }, { seed: 2 ** 32 }, { version: 1 as const }, { alloy: [16, 0, 0, 0] }]) {
    assert.throws(() => packDNA({ ...valid, ...bad }), RangeError)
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
  assert.equal(isAction({ ...dive, floor: 36 }), true)
  assert.equal(isAction({ ...dive, floor: 37 }), false)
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
