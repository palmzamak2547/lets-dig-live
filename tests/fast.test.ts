import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dependencyKey, matches } from '../scripts/fast/dependencies.ts'
import { affected, dependencies, digest, signatures } from '../scripts/fast/selection.ts'

test('the fast loop follows imports, re-exports, cycles, lazy modules and deletions', () => {
  const sources: Record<string, string> = {
    'tests/run.test.ts': "import {start} from '../src/game.ts'",
    'src/game.ts': "export * from './play.ts';import './game.css'; void import('./hidden.ts')",
    'src/play.ts': "import * as app from './game.ts'; import './gone.ts'; import 'external'",
  }
  const get = dependencies(name => sources[name])
  const inputs = get('tests/run.test.ts')
  assert.deepEqual([...inputs].sort(), ['src/game.css', 'src/game.ts', 'src/gone.ts', 'src/hidden.ts', 'src/play.ts', 'tests/run.test.ts'])
  assert.ok(affected(new Set(['src/gone.ts']), inputs))
  assert.ok(!affected(new Set(['src/other.ts']), inputs))
  assert.ok(affected(new Set(['contracts/Removed.sol']), new Set(['tests/chain/protocol.test.ts'])))
  assert.ok(affected(new Set(['public/audio/removed.ogg']), new Set(['tests/bake/manifest.test.ts'])))
})

test('the fast loop requires the same filenames and content independent of import order', () => {
  const key = signatures()
  assert.equal(key(['tsconfig.json', 'package.json']), key(['package.json', 'tsconfig.json']))
  assert.notEqual(key(['tsconfig.json']), key(['tsconfig.json', 'package.json']))
  assert.notEqual(digest('a'), digest('A'))
})

test('the install check rejects partial, unexpected, incompatible or mismatched packages', () => {
  const pkg = { version: '1', integrity: 'sum' }
  const lock = { a: pkg }
  const exists = () => true
  assert.equal(matches(lock, lock, exists), true)
  assert.equal(matches(lock, lock, () => false), false)
  assert.equal(matches(lock, {}, exists), false)
  assert.equal(matches(lock, { ...lock, extra: pkg }, exists), false)
  assert.equal(matches(lock, { a: { ...pkg, version: '2' } }, exists), false)
  assert.equal(matches(lock, { a: { ...pkg, integrity: 'different' } }, exists), false)
  const local = { ...pkg, optional: true, cpu: [process.arch], os: [process.platform] }
  const name = 'node_modules/@foundry-rs/anvil'
  assert.equal(matches({ [name]: local }, {}, exists), false)
  assert.equal(matches({ [name]: { ...local, os: ['other'] } }, {}, exists), true)
  assert.notEqual(dependencyKey({}, lock), dependencyKey({ overrides: { a: '2' } }, lock))
  assert.notEqual(dependencyKey({}, lock), dependencyKey({}, { a: { ...pkg, version: '2' } }))
})
