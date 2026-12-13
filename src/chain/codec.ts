import { isDNA, ORES, type DNA } from '../core/dna.ts'

/**
 * Version 1 is one uint64, with the high bits first.
 * version:4 | form:4 | grade:4 | ore[0..3]:5 each | seed:32
 * The four ore positions are fixed by ID and sum to exactly sixteen steps.
 */
export function packDNA(dna: DNA): `0x${string}` {
  if (!isDNA(dna)) throw new RangeError('Invalid DNA')
  let n = BigInt(dna.version * 256 + dna.form * 16 + dna.grade)
  for (const weight of dna.alloy) n = (n << 5n) | BigInt(weight)
  n = (n << 32n) | BigInt(dna.seed)
  return `0x${n.toString(16).padStart(16, '0')}`
}

export function unpackDNA(encoded: string | bigint): DNA {
  if (typeof encoded === 'string' && !/^0x[0-9a-f]{16}$/.test(encoded)) throw new RangeError('Invalid DNA')
  const n = BigInt(encoded)
  const dna = {
    version: Number(n >> 60n),
    form: Number(n >> 56n & 15n),
    grade: Number(n >> 52n & 15n),
    alloy: [47n, 42n, 37n, 32n].map(shift => Number(n >> shift & 31n)),
    seed: Number(n & 0xffffffffn),
  }
  if (!isDNA(dna)) throw new RangeError('Invalid DNA')
  return dna
}

// This exact draw order and integer math are also in HallOfEchoes._sigil.
// No metadata request, SVG parser, random source or remote image is needed.
export function sigilWave(dna: DNA): number[] {
  let n = BigInt(packDNA(dna))
  const heights = []
  for (let i = -5; i < 21; i++) {
    n ^= BigInt.asUintN(64, n << 13n)
    n ^= n >> 7n
    n ^= BigInt.asUintN(64, n << 17n)
    if (i < 0) continue
    const h = 5 + Math.floor(Number(n % 46n) * (12 - Math.abs(i - 10)) / 10)
    heights.push(h)
  }
  return heights
}
export function sigil(dna: DNA): string {
  const tint = ORES[dna.alloy.indexOf(Math.max(...dna.alloy))].hue
  const bars = sigilWave(dna).map((h,i) => 'M' + (38 + 9 * i) + ' ' + (128 - h) + 'v' + (2 * h)).join('')
  let grade = ''
  for (let i = 0; i < dna.grade; i++) grade += 'M' + (128 + 12 * i - 6 * (dna.grade - 1)) + ' 207v1'
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">' +
    '<circle cx="128" cy="128" r="124" fill="#07131d" stroke="' + tint + '" stroke-width="4"/>' +
    '<circle cx="128" cy="128" r="110" stroke="' + tint + '" stroke-opacity=".36" stroke-dasharray="2 6"/>' +
    '<path d="M128 31l12 13-12 13-12-13zM82 44h22m48 0h22" stroke="#fff3cf" stroke-width="3"/>' +
    '<path d="' + bars + '" stroke="' + tint + '" stroke-width="6" stroke-linecap="round"/>' +
    '<path d="' + grade + '" stroke="#fff3cf" stroke-width="6" stroke-linecap="round"/></svg>'
}
