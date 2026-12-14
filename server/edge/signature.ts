import type { D1Database } from '@cloudflare/workers-types'
import { chord, isDNA, ORES, quantize, sum, type DNA } from '../../src/core/dna.ts'
import { MAX_MIX, MIN_MIX } from '../../src/core/game.ts'
import { reserve } from './guard.ts'

// Mirror the fixed effect quote in server/audio/provider.ts without importing
// its Node transport into the Worker. Speech always comes from the local bank.
const seconds = 1.2
export const SIGNATURE_CREDITS = Math.max(40, Math.ceil(40 * seconds))
const endpoint = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128'
const maxBytes = 32768
const hashPattern = /^[0-9a-f]{64}$/
const attack = [
  'One dry pick strike on crystal, sharp and close.',
  'A drill bites into crystal with a brief rotary rasp and stops.',
  'One heavy hammer strike on stone, a low thump with a metallic crack.'
]

function exact(value: unknown, fields: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(k => Object.hasOwn(value,k))
}

export function signatureDNA(input: unknown): DNA | undefined {
  if (!exact(input,['lang','dna']) || (input.lang !== 'th' && input.lang !== 'en')) return
  const dna = input.dna
  if (exact(dna,['version','form','alloy','grade','seed']) && isDNA(dna) &&
      Object.keys(dna.alloy).length === dna.alloy.length) return dna
}

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('')
}

// A forge uses at most eight pieces. Largest-remainder rounding changes a
// weight by less than one sixteenth, so each candidate count is recoverable.
// Require the core forge to reproduce every weight before paying for it.
function forge(weights: number[]) {
  for (let size = MIN_MIX; size <= MAX_MIX; size++) {
    const counts = weights.map(weight => Math.round(weight * size / 16))
    if (sum(counts) !== size) continue
    const normalized = quantize(counts)
    if (normalized.every((weight,i) => weight === weights[i])) return normalized
  }
}

function order(form: number, weights: number[]) {
  const root = ORES[weights.indexOf(Math.max(...weights))]
  const mix = ORES.flatMap((ore,i) => weights[i] ? [
    (weights[i] * 100 / 16) + '% ' + ore.en + ' at ' + ore.note
  ] : [])
  const text = [
    attack[form], 'Alloy by weight, ' + mix.join(', ') + '.',
    'Root ' + root.note + ', ' + chord(weights) + ' overtones.',
    'No voice, music or ambience.'
  ].join(' ')
  return JSON.stringify({ text, model_id:'eleven_text_to_sound_v3', duration_seconds:seconds, loop:false, prompt_influence:0.65 })
}

// Only retain complete MPEG-1 Layer III frames in the requested 44.1 kHz
// 128 kbps format. Discard optional ID3 tags and allow for encoder padding.
function frames(bytes: Uint8Array<ArrayBuffer>) {
  let start = 0, end = bytes.length
  if (bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) {
    if (end < 10 || bytes[3] < 2 || bytes[3] > 4) return
    let size = 0
    for (const v of bytes.subarray(6,10)) {
      if (v > 127) return
      size = size * 128 + v
    }
    start = 10 + size + (bytes[3] === 4 && (bytes[5] & 16) ? 10 : 0)
  }
  let offset = start, samples = 0
  while (offset < end) {
    if (end-offset === 128 && bytes[offset] === 84 && bytes[offset+1] === 65 && bytes[offset+2] === 71) {
      end = offset
      break
    }
    if (bytes[offset] !== 255 || (bytes[offset+1] & 254) !== 250 || (bytes[offset+2] & 252) !== 144) return
    offset += Math.floor(144 * 128000 / 44100) + ((bytes[offset+2] >> 1) & 1)
    samples += 1152
  }
  if (offset === end && Math.abs(samples / 44100 - seconds) <= 0.25) return bytes.slice(start,end)
}

async function readAudio(res: Response) {
  const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const length = res.headers.get('content-length')
  if (res.status !== 200 || res.redirected || (res.url && res.url !== endpoint) ||
      (type !== 'audio/mpeg' && type !== 'audio/mp3') || !res.body ||
      (length !== null && (!/^\d+$/.test(length) || +length > maxBytes))) return
  const reader = res.body.getReader()
  const bytes = new Uint8Array(maxBytes)
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value.byteLength > maxBytes - size) return
      bytes.set(value,size)
      size += value.byteLength
    }
  } finally { reader.releaseLock() }
  if (length === null || +length === size) return frames(bytes.subarray(0,size))
}

async function priceReview(db: D1Database, ref: string, cost: string) {
  // Pause first, even if the excess cannot safely be recorded as an integer.
  await db.prepare('UPDATE policy SET paused=1 WHERE id=1').run()
  const actual = Math.ceil(Number(cost))
  if (!Number.isSafeInteger(actual) || actual <= SIGNATURE_CREDITS) return
  await db.batch([
    db.prepare('UPDATE usage SET credits=credits+? WHERE day=(SELECT day FROM holds WHERE ref=? AND credits=?)')
      .bind(actual-SIGNATURE_CREDITS,ref,SIGNATURE_CREDITS),
    db.prepare('UPDATE holds SET credits=? WHERE ref=? AND credits=?').bind(actual,ref,SIGNATURE_CREDITS)
  ])
}

async function generate(db: D1Database, ref: string, body: string, key: string, request: typeof fetch) {
  const controller = new AbortController()
  const deadline = setTimeout(() => controller.abort(),12_000)
  let response: Response | undefined
  try {
    response = await request(endpoint,{
      method:'POST', redirect:'error', signal:controller.signal, body,
      headers:{ 'Content-Type':'application/json', 'Accept':'audio/mpeg', 'xi-api-key':key }
    })
    const cost = response.headers.get('character-cost')
    if (cost !== null && (!/^\d+(?:\.\d+)?$/.test(cost) || Number(cost) > SIGNATURE_CREDITS)) {
      await priceReview(db,ref,cost)
      return
    }
    const audio = await readAudio(response)
    if (audio && !controller.signal.aborted && !new TextDecoder().decode(audio).includes(key)) return audio
  } finally {
    clearTimeout(deadline)
    controller.abort()
    void response?.body?.cancel().catch(() => {})
  }
}

function blob(value: unknown) {
  if (value instanceof ArrayBuffer && value.byteLength <= maxBytes) return new Uint8Array(value)
  if (value instanceof Uint8Array && value.length <= maxBytes) return Uint8Array.from(value)
  if (Array.isArray(value) && value.length <= maxBytes &&
      value.every(v => Number.isInteger(v) && v >= 0 && v <= 255)) return Uint8Array.from(value)
}

export async function signatureClip(db: D1Database, digest: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!hashPattern.test(digest)) return null
  try {
    const row = await db.prepare('SELECT audio FROM signatures WHERE digest=? LIMIT 1').bind(digest).first()
    const bytes = blob(row?.audio)
    const audio = bytes && frames(bytes)
    if (audio && await sha256(audio) === digest) return audio
  } catch { /* A failed read leaves the mastered strike in place. */ }
  return null
}

type Result = { fallback: boolean, signature?: string, reason?: string }
const fallback = (reason: string): Result => ({fallback:true,reason})
const clip = (digest: string): Result => ({fallback:false,signature:'/api/audio/clip/' + digest + '.mp3'})

export async function signature(db: D1Database, now: number, data: unknown, replay: boolean,
  key?: string, request: typeof fetch = fetch): Promise<Result> {
  try {
    const dna = signatureDNA(data)
    if (!dna) return fallback('invalid')
    // Old four-ore picks share their cache entry with modern equivalents.
    // Language, roll, grade and player claims cannot create a fresh charge.
    const {form,alloy} = dna
    const weights = ORES.map((_,i) => alloy[i] ?? 0)
    const identity = new TextEncoder().encode(JSON.stringify(['sound',form,weights]))
    const ref = await sha256(identity)
    const saved = await db.prepare('SELECT digest FROM signatures WHERE ref=?').bind(ref).first()
    if (saved) return typeof saved.digest === 'string' && hashPattern.test(saved.digest)
      ? clip(saved.digest) : fallback('unavailable')
    if (replay !== false) return fallback('cache-miss')
    const normalized = forge(weights)
    if (!normalized) return fallback('invalid')
    if (typeof key !== 'string' || !/^[\x21-\x7e]{1,512}$/.test(key)) return fallback('unavailable')

    // The unique hold outlives a timeout, a lost acknowledgement and midnight.
    // Never release it or retry a provider request with uncertain billing.
    if (!await reserve(db,now,ref,SIGNATURE_CREDITS,0)) return fallback('daily-cap')
    const audio = await generate(db,ref,order(form,normalized),key,request)
    if (audio) {
      const digest = await sha256(audio)
      const stored = await db.prepare('INSERT INTO signatures(ref,digest,audio) VALUES(?,?,?) RETURNING digest')
        .bind(ref,digest,audio.buffer).run()
      if (stored.success && stored.results[0]?.digest === digest) return clip(digest)
    }
  } catch { /* Do not expose provider headers, bodies or database errors. */ }
  return fallback('unavailable')
}
