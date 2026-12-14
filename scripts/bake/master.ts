import { spawnSync } from 'node:child_process'
import { unzipSync } from 'fflate'
import { AudioIssue } from '../../server/audio/files.ts'
import { mineral } from './mineral.ts'
import type { Alignment } from '../../server/audio/provider.ts'

export const RATE = 48000
export const TARGETS = { music: -22, ambience: -26, effects: -18, voice: -16, interface: -21 }
export type Bus = keyof typeof TARGETS

const pcm = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', 'pipe:0']
const channels = 2
const frames = (data: Float32Array) => data.length / channels
const raw = (data: Float32Array) => Buffer.from(data.buffer, data.byteOffset, data.byteLength)
const round = (n: number, f = 1e3) => Math.round(n * f) / f

function ffmpeg(input: Buffer, args: string[], report = false) {
  const { PATH, SystemRoot, TEMP, TMP } = process.env
  const result = spawnSync('ffmpeg', [
    '-nostdin', '-hide_banner', '-v', report ? 'info' : 'error',
    '-protocol_whitelist', 'pipe', ...args
  ], { windowsHide: true, input, maxBuffer: 32 * 1024 * 1024, timeout: 15000, env: { PATH, SystemRoot, TEMP, TMP } })
  if (result.error || result.status !== 0) {
    throw new AudioIssue(result.error ? 'ffmpeg-unavailable' : 'ffmpeg-invalid-input')
  }
  return report ? result.stderr : result.stdout
}

export function decode(input: Buffer) {
  const data = ffmpeg(input, ['-i', 'pipe:0', '-map', '0:a:0', '-t', '35', '-ar', String(RATE),
    '-ac', '2', '-f', 'f32le', 'pipe:1'])
  if (data.length < RATE * 8 * .035) throw new AudioIssue('clip-too-short')
  return new Float32Array(data.buffer, data.byteOffset, data.length / 4)
}

function encode(data: Float32Array, cyclic: boolean) {
  // Chromium's Vorbis decoder can retain a final partial packet (~12 to 15 ms).
  // FLAC carries an exact number of samples for the phase-locked beds.
  const codec = cyclic ? ['-c:a', 'flac', '-sample_fmt', 's16', '-compression_level', '8', '-f', 'flac']
    : ['-c:a', 'libvorbis', '-q:a', '5', '-f', 'ogg']
  const bytes = ffmpeg(raw(data), [...pcm, '-map_metadata', '-1', '-fflags', '+bitexact',
    '-flags:a', '+bitexact', ...codec, 'pipe:1'])
  if (cyclic) {
    // The FLAC muxer cannot seek on stdout to patch STREAMINFO. Only the low
    // 36 bits of this eight-byte field contain the total frame count.
    if (bytes.subarray(0, 4).toString() !== 'fLaC') throw new AudioIssue('invalid-flac')
    bytes.writeBigUInt64BE((bytes.readBigUInt64BE(18) & ~0xfffffffffn) | BigInt(frames(data)), 18)
  }
  return bytes
}

export function loudness(data: Float32Array) {
  const info = ffmpeg(raw(data), [...pcm, '-af', 'apad=whole_dur=0.42,ebur128=peak=true',
    '-f', 'null', '-'], true).toString().split('Summary:').at(-1)!
  const lufs = Number(info.match(/I:\s+(-?[\d.]+) LUFS/)?.[1])
  const truePeak = Number(info.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1])
  if (![lufs, truePeak].every(Number.isFinite) || lufs < -65) throw new AudioIssue('silence')
  return { lufs, truePeak }
}

/** Hann-window FFT with log-power parabolic interpolation, centered after the initial tap. */
export function spectrum(data: Float32Array) {
  const size = 32768
  const count = Math.min(size, frames(data))
  const start = Math.min(Math.floor((frames(data) - count) / 2), Math.floor(RATE * .035))
  const real = new Float64Array(size)
  const imag = new Float64Array(size)
  for (let i = 0; i < count; ++i) {
    const idx = (start + i) * 2
    real[i] = (data[idx] + data[idx + 1]) * 0.25 * (1 - Math.cos(2 * Math.PI * i / (count - 1)))
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (j > i) [real[i], real[j]] = [real[j], real[i]]
  }
  for (let n = 2; n <= size; n *= 2) {
    const cos = Math.cos(-2 * Math.PI / n), sin = Math.sin(-2 * Math.PI / n)
    for (let base = 0; base < size; base += n) {
      let a = 1, b = 0
      for (let i = base; i < base + n / 2; i++) {
        const j = i + n / 2
        const re = a * real[j] - b * imag[j], im = a * imag[j] + b * real[j]
        real[j] = real[i] - re
        imag[j] = imag[i] - im
        real[i] += re
        imag[i] += im
        const x = a * cos - b * sin
        b = a * sin + b * cos
        a = x
      }
    }
  }
  let weighted = 0, total = 0, best = 1, pitch = 90
  const bin = RATE / size
  const power = (i: number) => 1e-30 + real[i] * real[i] + imag[i] * imag[i]
  for (let i = 1; i < size / 2; i++) {
    const mag = power(i)
    weighted += i * mag
    total += mag
    if (mag > power(best)) best = i
    if (i * bin >= 120 && i * bin <= 900 && mag > power(pitch)) pitch = i
  }
  const peak = (k: number) => {
    const a = Math.log(power(k - 1)), b = Math.log(power(k)), c = Math.log(power(k + 1))
    return round(bin * (k + .5 * (a - c) / (a - 2 * b + c || 1)))
  }
  return { spectralCentroidHz: round(bin * weighted / total), peakHz: peak(best), pitchHz: peak(pitch) }
}

function resample(input: Float32Array, length: number) {
  if (length === frames(input)) return input
  const output = new Float32Array(length * 2)
  const step = (frames(input) - 1) / (length - 1)
  for (let n = 0; n < length; n++) {
    const index = n * step
    const lower = Math.min(Math.floor(index), frames(input) - 2)
    const fraction = index - lower
    for (let c = 0; c < 2; c++) {
      const base = lower * 2 + c
      output[n * 2 + c] = input[base] * (1 - fraction) + input[base + 2] * fraction
    }
  }
  return output
}

/** The service can return an instrumental slightly longer than its requested grid. */
export function loopSeconds(input: Float32Array, duration: number) {
  const length = Math.round(RATE * duration)
  if (Math.abs(frames(input) / length - 1) > 0.15) throw new AudioIssue('loop-length')
  return frames(input) / RATE
}

/** Circular constant-power splice. Fixed-bed pulse and percussion come from separate samples. */
export function loop(input: Float32Array, duration: number) {
  loopSeconds(input, duration)
  const length = Math.round(RATE * duration)
  // Some composers print a complete fade-out in the last bar. Cover
  // that gap with the corresponding half of this same eight-bar take.
  // The two windows are exactly four bars apart and both stay on the grid.
  if (duration === 19.2) {
    const audio = resample(input, length)
    const edge = length / 16
    const power = (start: number, n: number) => {
      let sum = 0
      for (let i = 2*start; i < 2*(start+n); i++) sum += audio[i]*audio[i]
      return sum/n
    }
    const centre = power(length/2-edge,2*edge)
    if (Math.min(power(0,edge),power(length-edge,edge)) < centre*.15 && centre > 1e-8) {
      const out = audio.slice()
      for (let i=-4*edge; i<4*edge; i++) {
        const t = Math.min(1,Math.max(0,(Math.abs(i)/edge-1.1)/2.9))
        const theta = .5*Math.PI*t*t*(3-2*t)
        const o = ((length+i)%length)*2, j = length+2*i
        for(let c=0;c<2;c++)out[o+c]=audio[o+c]*Math.sin(theta)+audio[j+c]*Math.cos(theta)
      }
      return out
    }
  }
  const fade = Math.min(Math.floor(length / 8), Math.round(RATE * .10))
  const audio = resample(input, length + fade)
  const out = audio.slice(0, length * 2)
  for (let i = 0; i < fade; i++) {
    const theta = Math.PI / 2 * i / (fade - 1)
    for (let c = 0; c < 2; c++) {
      out[i * 2 + c] = audio[i * 2 + c] * Math.sin(theta) + audio[(length + i) * 2 + c] * Math.cos(theta)
    }
  }
  return out
}

/** One-sample normalized correlation across an 8 ms window straddling the splice.
 * Also test the actual last-to-first jump against ordinary neighboring differences.
 */
export function seam(data: Float32Array) {
  const span = Math.min(Math.round(.004 * RATE), Math.floor(frames(data) / 2))
  let ab = 0, aa = 0, bb = 0, jump = 0, energy = 0
  for (let i = -span; i < span; i++) {
    for (let c = 0; c < 2; c++) {
      const k = (i * 2 + data.length + c) % data.length
      const a = data[k], b = data[(k + 2) % data.length]
      aa += a * a
      bb += b * b
      ab += a * b
      if (i === -1) jump = Math.max(jump, Math.abs(a - b))
      else energy += (a - b) * (a - b)
    }
  }
  return {
    seamCorrelation: round(ab / Math.max(1e-16, Math.sqrt(aa * bb)), 1e6),
    seamJump: round(jump, 1e6),
    seamStepRmsRatio: round(jump / Math.max(.0001, Math.sqrt(energy / (span * 4 - 2))))
  }
}

function trim(data: Float32Array) {
  const threshold = .0008
  const quiet = (n: number) => Math.abs(data[n * 2]) + Math.abs(data[n * 2 + 1]) < threshold
  let first = 0, last = frames(data) - 1
  while (first < last && quiet(first)) first++
  while (last > first && quiet(last)) last--
  if (last - first < RATE * .025) throw new AudioIssue('silence')
  const start = Math.max(0, first - Math.round(.006 * RATE))
  const end = Math.min(frames(data), last + Math.round(.035 * RATE))
  const out = data.slice(2 * start, 2 * end)
  const fade = Math.min(240, Math.floor(frames(out) / 5))
  for (let i = 0; i < fade; i++) for (let c = 0; c < 2; c++) {
    if (i < 12) out[i * 2 + c] *= i / 12
    out[out.length - 2 - i * 2 + c] *= i / fade
  }
  return { audio: out, offset: start / RATE }
}

export function align(timing: Alignment, offset: number, duration: number): Alignment {
  const filtered: Alignment = { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] }
  for (let i = 0; i < timing.characters.length; i++) {
    const start = timing.character_start_times_seconds[i] - offset
    const end = timing.character_end_times_seconds[i] - offset
    if (!Number.isFinite(start + end) || end <= 0 || start >= duration) continue
    filtered.characters.push(timing.characters[i])
    filtered.character_start_times_seconds.push(round(Math.max(start, 0)))
    filtered.character_end_times_seconds.push(round(Math.min(end, duration)))
  }
  return filtered
}

export type MasterSpec = {
  id?: string
  seconds: number
  bus: Bus
  loop: boolean
  hz?: number
  fallback: boolean
  alignment?: Alignment
  slice?: [number, number]
}

export function master(input: Buffer | Float32Array, options: MasterSpec) {
  let data = Buffer.isBuffer(input) ? decode(input) : input
  let offset = 0
  if (options.slice) {
    const [start, end] = options.slice
    if (!(start >= 0 && end > start)) throw new AudioIssue('empty-segment')
    data = data.slice(2 * Math.round(start * RATE), 2 * Math.round(end * RATE))
    offset += start
  }
  if (options.loop) {
    if (!options.fallback) data = loop(data, options.seconds)
    if (frames(data) !== Math.round(options.seconds * RATE)) throw new AudioIssue('loop-frames')
  } else {
    const clipped = trim(data)
    offset += clipped.offset
    data = clipped.audio
  }
  if (options.hz && !options.fallback && /^ore(?:[0-9]|1[01])$/.test(options.id ?? '')) {
    data = mineral(data,RATE,options.hz,options.seconds,Number(options.id!.slice(3)),spectrum(data).peakHz)
  }
  if (options.hz) {
    const ratio = spectrum(data).pitchHz / options.hz
    if (!(ratio >= .50 && ratio <= 2)) throw new AudioIssue('tone-out-of-range')
    if (Math.abs(1200 * Math.log2(ratio)) > 1) data = resample(data, Math.round(frames(data) * ratio))
  }
  const before = loudness(data)
  const gainDb = Math.min(TARGETS[options.bus] - before.lufs, -2 - before.truePeak)
  const factor = 10 ** (gainDb / 20)
  const output = data.map(s => s * factor)
  const bytes = encode(output, options.loop)
  const final = decode(bytes)
  const { lufs, truePeak } = loudness(final)
  const duration = frames(final) / RATE
  const { spectralCentroidHz, peakHz, pitchHz } = spectrum(final)
  const tuningCents = options.hz && round(1200 * Math.log2(pitchHz / options.hz))
  const joint = options.loop ? seam(final) : undefined
  if (truePeak > -.3) throw new AudioIssue('headroom')
  if (tuningCents !== undefined && Math.abs(tuningCents) > 8) throw new AudioIssue('tuning')
  if (joint && (frames(final) !== frames(output) || joint.seamCorrelation <= .8 ||
      (joint.seamStepRmsRatio > 8 && joint.seamJump > .005))) {
    throw new AudioIssue('seam')
  }
  const alignment = options.alignment && align(options.alignment, offset, duration)
  return {
    bytes,
    metrics: {
      duration: round(duration, 1e6), lufs, truePeak, gainDb: round(gainDb), spectralCentroidHz, peakHz,
      ...(joint && { ...joint, loopFrames: frames(final) }),
      ...(options.hz && { hz: options.hz, measuredHz: pitchHz, tuningCents }),
      ...(alignment?.characters.length && { alignment })
    }
  }
}

/** Discover the archive entries rather than assuming that particular instruments exist. */
export function readStems(archive: Buffer) {
  let remaining = 64 * 1024 * 1024, count = 0
  const parts = unzipSync(archive, { filter: file => {
    if (!/\.(mp3|wav|flac|ogg|m4a)$/i.test(file.name)) return false
    remaining -= file.originalSize
    if (++count > 12 || remaining < 0) throw new AudioIssue('stem-size')
    return true
  } })
  const filenames = Object.keys(parts)
  const chosen = filenames.filter(name => !/(?:^|[^a-z])(drums?|vocals?|voice|percussion)(?:$|[^a-z])/i.test(name))
  if (!chosen.length || chosen.length === filenames.length) return { filenames, chosen: [], mixed: undefined }
  const tracks = chosen.map(name => decode(Buffer.from(parts[name])))
  const length = Math.min(...tracks.map(t => t.length))
  const mixed = new Float32Array(length)
  for (const track of tracks) for (let i = 0; i < length; ++i) mixed[i] += track[i]
  return { filenames, chosen, mixed }
}
