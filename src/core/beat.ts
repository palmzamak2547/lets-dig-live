import { clamp, hash } from './dna.ts'
export const BPM = 100
export const BEAT = 60 / BPM
export const nearestBeat = (seconds: number) => Math.round(seconds / BEAT) * BEAT
export const beatError = (seconds: number, offset = 0) => seconds - offset - nearestBeat(seconds - offset)
export const onBeat = (seconds: number, window = .12, offset = 0) => Math.abs(beatError(seconds, offset)) <= window + 1e-8
export function calibrate(taps: number[]) {
  const deltas = taps.slice(1).map((t, i) => t - taps[i])
  if (deltas.length < 3 || deltas.some(d => d < .39 || d > .81)) return 0
  const errors = taps.slice(1).map(t => beatError(t - taps[0])).sort((a, b) => a - b)
  if (errors[errors.length - 1] - errors[0] > .15) return 0
  return clamp(errors[Math.floor(errors.length / 2)], -.12, .12)
}

export const PUMPS = [0, 1, 2, 3]
export const LISTEN_AT = 6
export const REPLY_AT = 11
export const END_AT = 15
export type ForgeBpm = typeof BPM | 125
export type ForgeScore = { bpm: ForgeBpm; start: number; pattern: number[]; pitches: number[]; results: number[]; played: number }
export const forgeBeat = (s: ForgeScore) => 60 / s.bpm
export function scoreFor(mix: number[], time: number, bpm: ForgeBpm = BPM): ForgeScore {
  const beat = 60 / bpm
  const key = hash(mix.reduce((a, b) => Math.imul(a,17) + b, 0))
  const pitches = mix.flatMap((n, i) => n > 0 ? [i] : [])
  return {
    bpm, start: Math.ceil((time + 1.1) / beat) * beat,
    pattern: (key & 1) ? [0, 1, 3] : [0, 2, 3],
    pitches: [0, 1, 2].map((_, i) => pitches[((key >>> 8) + i) % pitches.length]),
    results: Array(7).fill(-1), played: 0,
  }
}
export const slots = (s: ForgeScore) => PUMPS.concat(s.pattern.map(t => t + REPLY_AT))
export const scoreBeats = (s: ForgeScore, now: number) => (now - s.start) / forgeBeat(s)
export const TAP_WINDOW = .21
export function tapScore(s: ForgeScore, time: number, offset = 0) {
  // Preserve both timing windows in seconds at either tempo.
  const beat = forgeBeat(s), notes = slots(s), beats = scoreBeats(s, time - offset)
  const error = (slot: number) => Math.abs(beats - slot) * beat
  const i = notes.findIndex((t, i) => error(t) <= TAP_WINDOW && s.results[i] < 0)
  if (i < 0) return -1
  const distance = error(notes[i])
  s.results[i] = distance <= .117 ? 2 : 1
  return i
}
export function forgeReward(s: ForgeScore) {
  let points=0,coins=0
  for(const n of s.results){
    if(n>0)points+=n
    if(n===2)coins++
  }
  return {points,coins}
}
export function grade(s: ForgeScore, flawless: boolean) {
  // No passive grade. A flawless feed raises the ceiling, never the score.
  return Math.min(flawless ? 5 : 4, 1 + Math.floor(forgeReward(s).points / 3))
}
