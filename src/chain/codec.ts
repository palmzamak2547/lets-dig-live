import { isDNA, ORES, type DNA } from '../core/dna.ts'

/**
 * High to low: version:4 | form:4 | grade:4 | ore[0..n-1]:5 each | seed:32.
 * Four slots for v1 (uint64), twelve for v2 (uint104). Both sum to 16.
 * Never left-pad a v1 string to v2 width. Each wire value has a single spelling.
 */
export function packDNA(dna: DNA): `0x${string}` {
  if (!isDNA(dna)) throw new RangeError('Invalid DNA')
  let n = BigInt(dna.version * 256 + dna.form * 16 + dna.grade)
  for (const weight of dna.alloy) n = (n << 5n) | BigInt(weight)
  n = (n << 32n) | BigInt(dna.seed)
  return `0x${n.toString(16)}`
}

export function unpackDNA(encoded: string | bigint): DNA {
  if (typeof encoded !== 'bigint' && (typeof encoded !== 'string' ||
    !/^0x(?:1[0-9a-f]{15}|2[0-9a-f]{25})$/.test(encoded))) throw new RangeError('Invalid DNA')
  const n = BigInt(encoded)
  if (n < 0n || n >= (1n << 104n)) throw new RangeError('Invalid DNA')
  const count = n < (1n << 64n) ? 4 : 12
  const header = n >> BigInt(32 + 5 * count)
  const dna = {
    version: Number(header >> 8n),
    form: Number(header >> 4n & 15n),
    grade: Number(header & 15n),
    alloy: Array.from({ length: count }, (_, id) => Number(n >> BigInt(32 + 5 * (count - id - 1)) & 31n)),
    seed: Number(n & 0xffffffffn),
  }
  if (!isDNA(dna)) throw new RangeError('Invalid DNA')
  return dna
}

/** The alloy is exactly twelve 5-bit weights. Original four-ore recipes have eight trailing zeros. */
export function alloyKey(dna: DNA): string {
  if (!isDNA(dna)) throw new RangeError('Invalid DNA')
  let weights = 0n
  for (let i = 0; i < 12; i++) weights = (weights << 5n) | BigInt(dna.alloy[i] ?? 0)
  return '0x' + weights.toString(16).padStart(15, '0')
}

// This exact draw order and integer math are also in HallOfEchoes._sigil.
// No metadata request, SVG parser, random source or remote image is needed.
export function sigilWave(dna: DNA): number[] {
  const bits = BigInt(packDNA(dna))
  // Fold the high forty bits into the original xorshift64 stream. They are zero for v1.
  let n = BigInt.asUintN(64, bits ^ ((bits >> 64n) * 0x9e3779b97f4a7c15n))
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
