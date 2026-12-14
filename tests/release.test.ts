import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { publicObject, releaseTable, staticClient } from '../server/static.ts'
import { runtimeBank } from '../scripts/release/assets.ts'
import { compressed, totals } from '../scripts/release/compression.ts'
import { inventory, readBuild, reachable } from '../scripts/release/graph.ts'
import { releaseInput } from '../scripts/release/vite.ts'

async function fixture(t: TestContext) {
  const base = resolve('work/pass2/release')
  await mkdir(base, { recursive: true })
  const dir = await mkdtemp(join(base, 'fixture-'))
  t.after(async () => {
    assert.equal(dirname(resolve(dir)), base)
    await rm(dir, { recursive: true, force: true })
  })
  return dir
}

const scripts = {
  'index.html': { file: 'assets/index-B7CDEF12.js', isEntry: true,
    css: ['assets/index-AECBD858.css'], dynamicImports: ['core'] },
  core: { file: 'assets/core-12345678.js', imports: ['index.html'], dynamicImports: ['radio'] },
  radio: { file: 'assets/wire-EEE12345.js' },
}
const table: Record<string, string> = {
  '/audio/manifest.json': '/audio/manifest.0123456789abcdef.json',
  '/audio/aac.json': '/audio/aac.1234567890abcdef.json',
  '/models/kubit.glb': '/models/kubit.0123456789abcdef.glb',
  '/models/echo-motion.glb': '/models/echo-motion.0123456789abcdef.glb',
  '/lap.mp4': '/lap.0123456789abcdef.mp4',
}

test('the graph retains cyclic and lazy imports while trimming a dynamic chunk removed by the public build', async t => {
  const root = await fixture(t)
  await mkdir(join(root, 'assets'))
  assert.equal(reachable(scripts, true).size, 4)
  assert.equal(reachable(scripts, false).size, 2)
  assert.throws(() => reachable({ ...scripts, core: { ...scripts.core, imports: ['missing'] } }, true))
  assert.throws(() => reachable({ ...scripts, radio: { ...scripts.radio, isEntry: true } }, true))
  assert.throws(() => reachable({ ...scripts, core: { file: 'assets/unhashed.js' } }, true))

  const html = '<html lang="th"><script type="module" src="/' + scripts['index.html'].file +
    '"></script><link rel="stylesheet" href="/assets/index-AECBD858.css"></html>'
  const js = 'const names = ' + JSON.stringify(Object.keys(table)) + ';document.documentElement.dataset.assets;'
  await writeFile(join(root, releaseInput), JSON.stringify(scripts))
  await writeFile(join(root, 'index.html'), html)
  await writeFile(join(root, scripts['index.html'].file), 'import("./core-12345678.js")')
  await writeFile(join(root, scripts['index.html'].css[0]), 'body{color:red}')
  await writeFile(join(root, scripts.core.file), js)
  await writeFile(join(root, scripts.radio.file), 'const unused = true')
  const result = await readBuild(root)
  assert.equal(result.files.has(scripts.radio.file), false)
  assert.ok(result.files.has(scripts.core.file))
  for (const text of ['__dig', '//# sourceMappingURL=debug.map', 'KUB_DEPLOYER_PRIVATE_KEY']) {
    await writeFile(join(root, scripts.core.file), js + text)
    await assert.rejects(readBuild(root))
  }
  await writeFile(join(root, scripts.core.file), js)
  await writeFile(join(root, 'extra.txt'), 'unused')
  await assert.rejects(readBuild(root), /Unexpected or unreferenced/)
})

test('the runtime index preserves playback metadata for every mastered clip and strips the authoring payload', async () => {
  const source = await readFile('public/audio/manifest.json', 'utf8')
  const bank = JSON.parse(source) as Parameters<typeof runtimeBank>[0]
  const files = Object.fromEntries(Object.values(bank.assets).map(row => [row.url, row.url.replace(/\.[^.]+$/, '.m4a')]))
  const aac = { version: 1, guard: 2048, gain: .6875, files }
  const text = runtimeBank(bank, aac)
  assert.ok(Buffer.byteLength(text) < Buffer.byteLength(source) / 2)
  assert.doesNotMatch(text, /"(?:prompt|model|requests|credits|key|transcriptionModel|designs)"\s*:/)
  const publicBank = JSON.parse(text)
  assert.equal(Object.keys(publicBank.assets).length, Object.keys(bank.assets).length)
  for (const { id, loopFrames, url, alignment } of Object.values(bank.assets)) {
    assert.equal(publicBank.assets[id].loopFrames, loopFrames)
    assert.equal(publicBank.assets[id].url, url)
    assert.deepEqual(publicBank.assets[id].alignment, alignment)
    assert.ok(publicObject(url))
  }
  const original = Object.values(bank.assets)[0]
  const url = original.url
  files[url] = '/audio/not-a-hashed-object.m4a'
  assert.throws(() => runtimeBank(bank, aac))
  files[url] = url.replace(/\.[^.]+$/, '.m4a')
  original.fallback = true
  assert.throws(() => runtimeBank(bank, aac))
})

test('Brotli and gzip round-trip, reuse unchanged content and repair one broken cached representation', async t => {
  const dir = await fixture(t), cache = join(dir, 'compressed')
  const emit = async (n: number, body = '<html>Foundry</html>') => {
    const root = join(dir, 'build' + n)
    await mkdir(root)
    await writeFile(join(root, 'index.html'), body)
    await writeFile(join(root, 'mesh.glb'), 'glTF geometry sample'.repeat(50))
    await writeFile(join(root, 'clip.ogg'), 'OggS')
    const result = await compressed(root, cache, new Set(['index.html', 'mesh.glb', 'clip.ogg']))
    await inventory(root, result.inventory)
    assert.equal(result.inventory.size, 7)
    assert.equal(brotliDecompressSync(await readFile(join(root, 'index.html.br'))).toString(), body)
    assert.equal(gunzipSync(await readFile(join(root, 'index.html.gz'))).toString(), body)
    assert.equal(totals(Object.values(result.objects)).objects, 3)
    return result
  }
  const a = await emit(1)
  assert.equal(a.generated, 4)
  const b = await emit(2)
  assert.equal(b.reused, 4)
  assert.deepEqual(a.objects, b.objects)
  await writeFile(join(dir, 'replacement'), 'invalid')
  const damaged = (await readdir(cache)).find(n => n.endsWith('.br'))!
  await rename(join(dir, 'replacement'), join(cache, damaged))
  const c = await emit(3)
  assert.equal(c.generated, 1)
  assert.equal(c.reused, 3)
  const d = await emit(4, '<html>Another shell</html>')
  assert.equal(d.reused, 2)
  assert.equal(d.generated, 2)
})

test('public startup checks the packaged shell, same-origin asset table and required files', async t => {
  const root = await fixture(t)
  const html = (paths: object) => "<html data-assets='" + JSON.stringify(paths) + "'></html>"
  assert.throws(() => releaseTable('<html></html>'))
  assert.throws(() => releaseTable(html({ ...table, '/lap.mp4': '//external.example/lap.mp4' })))
  assert.throws(() => releaseTable(html({ ...table, '/lap.mp4': '/lap.mp4' })))
  assert.throws(() => releaseTable(html(table).replace('<html', '<html data-stage="1"')))
  assert.deepEqual(releaseTable(html(table)), table)
  await writeFile(join(root, 'index.html'), html(table))
  await assert.rejects(staticClient(root, false, true))
  for (const path of Object.values(table)) {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, 'test')
  }
  assert.ok(await staticClient(root, false, true))
})
