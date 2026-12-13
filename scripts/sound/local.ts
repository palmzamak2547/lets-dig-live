/**
 * Optional loopback speech for rehearsals on Windows. The repository contains
 * no Windows voice data. Only our script library, DNA and bounded facts can be
 * spoken, never caller-supplied text. This path has no provider credentials.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { firstWords, isDNA, stats } from '../../src/core/dna.ts'
import { LINES, type Lang, type LineId, type Speaker } from '../../src/core/lines.ts'
import { echoWords } from '../../src/audio/facts.ts'

const directory = '.local/voices'
const script = fileURLToPath(new URL('./local-voice.ps1', import.meta.url))
const localHosts = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const profiles = {
  echo: { name: 'Microsoft Mark', pitch: 1.17, rate: 1.14 },
  kubit: { name: 'Microsoft Zira', pitch: 1.35, rate: .96 },
  spirit: { name: 'Microsoft David', pitch: .87, rate: .98 },
}
type Voice = { lang: Lang, text: string, speaker: Speaker, variation?: number }
type Job = { source: Voice, done: (audio: Buffer | null) => void }

const missing = new Set<string>()
const reads = new Map<string, Promise<Buffer | null>>()
const queue: Job[] = []
let worker: ChildProcessWithoutNullStreams | undefined
let active: Job | undefined
let timeout: ReturnType<typeof setTimeout> | undefined
let stopped = false
let primed = false
let lifecycle = 0
let recent: number[] = []

/** Extract and gently level the PCM returned by the local WinRT speech engine. */
export function levelSpeech(file: Buffer): Buffer | null {
  if (file.length < 46 || file.length > 1_500_000 || file.toString('ascii', 0, 4) !== 'RIFF' ||
    file.toString('ascii', 8, 16) !== 'WAVEfmt ' || file.readUInt16LE(20) !== 1 ||
    file.readUInt16LE(22) !== 1 || file.readUInt16LE(34) !== 16) return null
  const sr = file.readUInt32LE(24)
  if (sr < 8_000 || sr > 48_000) return null
  let offset = 12
  while (offset + 8 < file.length && file.toString('ascii', offset, offset + 4) !== 'data') {
    const size = file.readUInt32LE(offset + 4)
    offset += 8 + size + (size & 1)
  }
  if (offset + 8 >= file.length) return null
  const size = file.readUInt32LE(offset + 4)
  const pos = offset + 8
  if (size % 2 || size + pos > file.length || size < sr / 10) return null
  let start = size, end = 0
  let energy = 0, count = 0
  for (let i = 0; i < size; i += 2) {
    const n = Math.abs(file.readInt16LE(pos + i))
    if (n <= 130) continue
    start = Math.min(start, i)
    end = i + 2
    energy += n * n
    count++
  }
  if (!count) return null
  start = Math.max(0, start - Math.floor(sr * .021) * 2)
  end = Math.min(size, end + Math.floor(sr * .060) * 2)
  const out = Buffer.alloc(pos + end - start)
  file.copy(out, 0, 0, pos)
  out.writeUInt32LE(out.length - 8, 4)
  out.writeUInt32LE(end - start, pos - 4)
  const gain = Math.min(4, 4550 / Math.sqrt(energy / count))
  for (let i = start; i < end; i += 2) {
    const n = file.readInt16LE(pos + i) * gain
    out.writeInt16LE(Math.round(28_800 * Math.tanh(n / 28_800)), pos + i - start)
  }
  return out
}

export function localLine(value: unknown): Voice | null {
  if (!value || typeof value !== 'object') return null
  const { kind, line, lang, dna, floor, coins, collapsed } = value as Record<string, unknown>
  if (lang !== 'th' && lang !== 'en') return null
  if (kind === 'line' && typeof line === 'string' && Object.hasOwn(LINES, line)) {
    const found = LINES[line as LineId]
    return { speaker: found.speaker, text: found[lang], lang }
  }
  if (kind === 'birth' && isDNA(dna)) {
    return { speaker: 'spirit', lang, text: firstWords(dna)[lang], variation: stats(dna).roll % 8 }
  }
  if ((kind === 'memory' || kind === 'haul') &&
    typeof floor === 'number' && Number.isInteger(floor) && floor >= 0 && floor <= 999 &&
    typeof coins === 'number' && Number.isInteger(coins) && coins >= 0 && coins <= 999_999 &&
    typeof collapsed === 'boolean') {
    return { speaker: 'echo', lang, text: echoWords({ kind, floor, coins, collapsed })[lang] }
  }
  return null
}

function finish(wav: Buffer | null) {
  clearTimeout(timeout)
  active?.done(wav)
  active = undefined
}

export function stopVoices() {
  stopped = true
  primed = false
  lifecycle++
  finish(null)
  for (const job of queue.splice(0)) job.done(null)
  const child = worker
  worker = undefined
  if (child && !child.killed) {
    child.stdin.end()
    child.kill()
  }
}

function startWorker() {
  const systemRoot = process.env.SystemRoot || 'C:/Windows'
  const child = spawn(join(systemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-File', script], {
      windowsHide: true,
      // Explicit allow-list. In particular neither service credential is inherited.
      env: {
        SystemRoot: systemRoot, WINDIR: systemRoot,
        PATH: join(systemRoot, 'System32'), USERPROFILE: process.env.USERPROFILE,
        TEMP: process.env.TEMP, TMP: process.env.TMP,
        LOCALAPPDATA: process.env.LOCALAPPDATA, APPDATA: process.env.APPDATA,
      },
    })
  worker = child
  const bail = () => { if (worker === child) stopVoices() }
  child.once('error', bail)
  child.once('close', bail)
  child.stdin.on('error', bail)
  child.stderr.resume()
  const replies = createInterface({ input: child.stdout, crlfDelay: Infinity })
  replies.on('line', data => {
    if (worker !== child || !active) return
    if (data === 'missing') missing.add(active.source.lang)
    finish(data.length > 60 && data.length < 2_000_000 ? levelSpeech(Buffer.from(data, 'base64')) : null)
    dispatch()
  })
  return child
}

function dispatch() {
  if (active || stopped) return
  while (queue.length) {
    const job = queue.shift()!
    const { lang, text, speaker, variation = 3 } = job.source
    if (missing.has(lang)) {
      job.done(null)
      continue
    }
    active = job
    const { name, pitch, rate } = profiles[speaker]
    const payload = JSON.stringify({ lang, text, name, pitch: pitch + (variation - 3) * .045, rate })
    timeout = setTimeout(stopVoices, 5_000)
    const child = worker ?? startWorker()
    child.stdin.write(Buffer.from(payload).toString('base64') + '\n')
    break
  }
}

async function getVoice(line: Voice): Promise<Buffer | null> {
  if (stopped || process.platform !== 'win32' || missing.has(line.lang)) return null
  const key = createHash('sha256').update('local-v2:' + JSON.stringify([line, profiles[line.speaker]])).digest('hex')
  const existing = reads.get(key)
  if (existing) return existing
  const run = lifecycle
  const task = (async () => {
    const file = join(directory, key + '.wav')
    try {
      const hit = await readFile(file)
      if (hit.length > 46 && hit.length <= 1_500_000 && hit.toString('ascii', 0, 4) === 'RIFF'
        && hit.readUInt32LE(4) + 8 === hit.length) return hit
    } catch { /* Cold cache or local-only storage disabled. */ }
    if (stopped || run !== lifecycle || queue.length > 96) return null
    const data = await new Promise<Buffer | null>(done => {
      queue.push({ source: line, done })
      dispatch()
    })
    if (data && !stopped && line.speaker !== 'spirit' && Object.values(LINES).some(l => l[line.lang] === line.text)) {
      // Never retain a history of session-specific remarks or birth requests.
      try {
        await mkdir(directory, { recursive: true })
        await writeFile(file, data)
      } catch { /* A read-only installation still gets runtime speech. */ }
    }
    return data
  })()
  reads.set(key, task)
  try { return await task }
  finally { reads.delete(key) }
}

/** Start asynchronously. A missing voice, non-Windows host or denied process is non-fatal. */
export async function primeVoices() {
  if (process.platform !== 'win32' || primed) return
  primed = true
  if (stopped) {
    stopped = false
    recent = []
    missing.clear()
  }
  const run = lifecycle
  try {
    const manifest = JSON.parse(await readFile('public/audio/manifest.json', 'utf8'))
    for (const lang of ['th','en']) {
      for (const line of Object.keys(LINES)) {
        if (stopped || run !== lifecycle) return
        if (!manifest.assets?.['voice.' + line + '.' + lang]?.fallback) continue
        const request = localLine({ kind: 'line', line, lang })
        if (request) await getVoice(request)
      }
    }
  } catch { /* Client can still request a line if the manifest has not been baked. */ }
}

/** A local-only endpoint. HTTP 204 directs the client to the packaged vocalisation. */
export async function localVoices(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  const empty = () => { res.writeHead(204); res.end() }
  if (process.platform !== 'win32' || stopped || req.method !== 'POST' || req.url !== '/api/local-voice/play' ||
    !localHosts.has(req.socket.remoteAddress ?? '') ||
    !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '') ||
    (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host && req.headers.origin !== 'https://' + req.headers.host)) {
    return empty()
  }
  const now = Date.now()
  recent = recent.filter(t => now - t < 10_000)
  if (recent.length >= 600) return empty()
  recent.push(now)
  let body = ''
  try {
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 1_024) return empty()
    }
    const source = localLine(JSON.parse(body))
    if (!source) return empty()
    const audio = await getVoice(source)
    if (!audio) return empty()
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': audio.byteLength })
    res.end(audio)
  } catch {
    if (!res.headersSent) empty()
    else res.end()
  }
}
