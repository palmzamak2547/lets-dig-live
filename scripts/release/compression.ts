import { constants as fs } from 'node:fs'
import { copyFile, link, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompressSync, brotliDecompressSync, constants, gunzipSync, gzipSync } from 'node:zlib'
import { digest, requireBuild } from './graph.ts'

const eligible = /\.(?:m?js|css|json|txt|svg|html|glb|wasm)$/
const binary = /\.(?:glb|wasm)$/
const cacheVersion = ['brotli9', process.versions.brotli, 'gzip9', process.versions.zlib].join('-')
export type Size = { sha256: string; raw: number; br: number; gzip: number }

function compress(input: Buffer, text: boolean, br: boolean) {
  if (!br) return gzipSync(input, { level: 9 })
  return brotliCompressSync(input, { params: {
    [constants.BROTLI_PARAM_QUALITY]: 9,
    [constants.BROTLI_PARAM_MODE]: text ? constants.BROTLI_MODE_TEXT : constants.BROTLI_MODE_GENERIC,
    [constants.BROTLI_PARAM_SIZE_HINT]: input.length,
  } })
}
function correct(bytes: Buffer, source: Buffer, br: boolean) {
  try {
    const decode = br ? brotliDecompressSync : gunzipSync
    return decode(bytes, { maxOutputLength: source.length }).equals(source)
  } catch { return false }
}

/** Verify each reused representation against the uncompressed bytes. A cache
 * repair swaps in a new file, leaving earlier hard-linked releases untouched. */
async function sidecar(source: Buffer, text: boolean, br: boolean, cache: string, path: string) {
  let bytes = await readFile(cache).catch(() => undefined)
  const reused = !!bytes && correct(bytes, source, br)
  if (!bytes || !reused) {
    bytes = compress(source, text, br)
    requireBuild(correct(bytes, source, br), 'Compression verification failed')
    const stage = cache + '.' + process.pid
    try {
      await writeFile(stage, bytes, { flag: 'wx' })
      await rename(stage, cache)
    } finally { await unlink(stage).catch(() => undefined) }
  }
  try { await link(cache, path) }
  catch { await copyFile(cache, path, fs.COPYFILE_EXCL | fs.COPYFILE_FICLONE) }
  return { bytes: bytes.length, reused }
}

export async function compressed(root: string, cache: string, files: Set<string>) {
  await mkdir(cache, { recursive: true })
  const objects: Record<string, Size> = {}
  const inventory = new Set(files)
  let reused = 0, generated = 0, storage = 0
  for (const name of [...files].sort()) {
    const path = join(root, name)
    const source = await readFile(path)
    requireBuild(source.length, 'Empty public asset')
    const sha256 = digest(source)
    const row: Size = { sha256, raw: source.length, br: source.length, gzip: source.length }
    storage += source.length
    if (eligible.test(name)) {
      const text = !binary.test(name)
      const key = digest([cacheVersion, sha256, text].join(':'))
      for (const [format, suffix] of [['br', '.br'], ['gzip', '.gz']] as const) {
        const item = await sidecar(source, text, format === 'br', join(cache, key + suffix), path + suffix)
        row[format] = item.bytes
        if (item.reused) reused++
        else generated++
        storage += item.bytes
        inventory.add(name + suffix)
      }
    }
    objects[name] = row
  }
  return { objects, inventory, reused, generated, storage }
}

export function totals(rows: Size[]) {
  const size = { objects: rows.length, raw: 0, br: 0, gzip: 0 }
  for (const row of rows) { size.raw += row.raw; size.br += row.br; size.gzip += row.gzip }
  return size
}
