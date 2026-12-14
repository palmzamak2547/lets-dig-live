import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export function hash(data: unknown) {
  return createHash('sha256').update(Buffer.isBuffer(data) ? data : JSON.stringify(data)).digest('hex')
}

export async function readJson<T>(path: string, missing: T, maxBytes?: number): Promise<T> {
  try {
    if (maxBytes && (await stat(path)).size > maxBytes) throw new AudioIssue('invalid-ledger')
    return JSON.parse(await readFile(path, 'utf8')) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return missing
    throw error
  }
}

/** Never present a partial ledger or manifest to a concurrent reader. */
export async function atomicWrite(path: string, data: Buffer | string) {
  await mkdir(dirname(path), { recursive: true })
  const temp = path + '.' + randomUUID() + '.tmp'
  try {
    const file = await open(temp, 'wx', 0o600)
    try {
      await file.writeFile(data)
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temp, path)
  } finally {
    await unlink(temp).catch(() => undefined)
  }
}

export function writeJson(path: string, data: unknown) {
  return atomicWrite(path, JSON.stringify(data, null, 2) + '\n')
}

export class AudioIssue extends Error {
  constructor(public code: string) { super(code) }
}

/** Only send our own codes to the console. SDK errors can include request headers. */
export function reason(error: unknown) {
  return error instanceof AudioIssue ? error.code : 'audio-unavailable'
}

/** A crashed writer leaves a lock and its last credit reservation. Both fail closed. */
export async function exclusive<T>(dir: string, name: string, task: () => Promise<T>, waitMs = 15000): Promise<T> {
  await mkdir(dir, { recursive: true })
  const lock = join(dir, name + '.lock')
  const until = Date.now() + waitMs
  while (true) {
    try {
      await writeFile(lock, String(process.pid), { flag: 'wx', mode: 0o600 })
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || Date.now() >= until) {
        throw new AudioIssue('busy-' + name)
      }
      await delay(50)
    }
  }
  try {
    return await task()
  } finally {
    await unlink(lock)
  }
}
