import { NETWORK } from './protocol.ts'

export type BlockSong = { block: number; hash: string; digest: string }

export function songNumber(value: string | null) {
  return value && /^[1-9]\d{7,10}$/.test(value) ? Number(value) : undefined
}
// Share only the public height, never a guest identity, wallet or save.
export function songLink(block:number) {
  return typeof location!=='undefined' && location.protocol==='https:' && songNumber(String(block))
    ? location.origin+'/?song='+block : ''
}

// This exact KUB Testnet block can be replayed with no connection. It never
// advances the live height, enters a receipt, or supplies a random reward.
export const recording: BlockSong = {
  block: 37393428,
  hash: '0xdda54cb1ed0c279d747e6b32b60b9b16d6ba3879adedbdc734762e1351260c32',
  digest: '0x827adbe46d722f7ecaeca8022c3fb787c1a756fc982b33cc42322f07f96493c7',
}
const word = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-f]{64}$/.test(v)

// Verify the node's precompile result independently on the server and client.
export async function verifiedSong(raw: unknown): Promise<BlockSong | undefined> {
  if (!raw || typeof raw !== 'object') return
  const { network, block, hash, digest } = raw as Partial<BlockSong> & { network?: number }
  if (network !== NETWORK || !block || !Number.isSafeInteger(block) || block < 1 ||
    !word(hash) || !word(digest) || /^0x0+$/.test(hash)) return
  const bytes = Uint8Array.from(hash.slice(2).match(/../g)!, x => parseInt(x, 16))
  const check = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (digest === '0x' + Array.from(check, n => n.toString(16).padStart(2, '0')).join(''))
    return { block, hash, digest }
}

// Ascending C D E G. Each byte selects a gem, excluding the previous one
// so that the next flash is unambiguous even with sound disabled.
export const keys = [0, 4, 1, 2]
export function phrase(song: BlockSong) {
  const notes: number[] = []
  for (let i = 2; i < 10; i += 2) {
    const options = keys.filter(n => n !== notes.at(-1))
    notes.push(options[parseInt(song.digest.slice(i, i + 2), 16) % options.length])
  }
  return notes
}
