import { ensure } from './run.ts'
import { checksum, maxSave } from './snapshot.ts'

const header = 'LD1.'
const maxCode = 2 * maxSave

function encode(bytes: Uint8Array) {
  let ascii = ''
  for (let i = 0; i < bytes.length; i += 8192) ascii += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(ascii).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function decode(text: string) {
  const ascii = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = Uint8Array.from(ascii, c => c.charCodeAt(0))
  ensure(encode(bytes) === text)
  return bytes
}

async function transform(bytes: Uint8Array<ArrayBuffer>, compress: boolean) {
  if (typeof CompressionStream !== 'function' || typeof DecompressionStream !== 'function') {
    // Older embedded browsers share the same portable zlib format.
    const zip = await import('fflate')
    const result = compress ? zip.zlibSync(bytes) : zip.unzlibSync(bytes, { out: new Uint8Array(maxSave + 1) })
    ensure(result.length <= maxSave)
    return result
  }
  const codec = compress ? new CompressionStream('deflate') : new DecompressionStream('deflate')
  const stream = new Blob([bytes]).stream().pipeThrough(codec).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await stream.read()
      if (done) break
      size += value.length
      ensure(size <= maxSave)
      chunks.push(value)
    }
  } finally {
    if (size > maxSave) await stream.cancel()
    stream.releaseLock()
  }
  const output = new Uint8Array(size)
  let start = 0
  for (const part of chunks) { output.set(part, start); start += part.length }
  return output
}

export async function pack(raw: string) {
  const bytes = new TextEncoder().encode(raw)
  ensure(bytes.length <= maxSave)
  const text = encode(await transform(bytes, true))
  return header + checksum(text) + '.' + text
}

export async function unpack(code: string) {
  ensure(typeof code === 'string' && code.length <= maxCode)
  const text = code.replace(/\s/g, '')
  const [id, check, value, extra] = text.split('.', 4)
  ensure(id + '.' === header && extra === undefined && value && /^[\w-]+$/.test(value) && checksum(value) === check)
  const bytes = decode(value)
  ensure(bytes.length <= maxSave)
  return new TextDecoder('utf-8', { fatal: true }).decode(await transform(bytes, false))
}
