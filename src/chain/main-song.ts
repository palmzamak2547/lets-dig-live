import { songNumber, type BlockSong } from './song.ts'

export const usdt = '0x21CdC3706B8C7B1836Df0E533Dd884069521350B'
export type MainSong = BlockSong & {
  network: 96
  solana?: { slot: number; hash: string }
  slotSource?: 'cache' | 'reference'
  transfer?: { tx: string; index: number; units: string }
}
export type MainView = { status: 'reading'; song?: undefined } |
  { status: 'verified' | 'recorded'; song: MainSong }

// Links contain only public chain coordinates. Omitted inputs stay omitted on replay.
export function mainTarget(value: string | null) {
  if (value === 'mainnet') return { live: true, block: undefined, slot: undefined, flow: true }
  const match = value?.match(/^k([1-9]\d{7,10})(?:-s([1-9]\d{7,10}))?(-u)?$/)
  if (match) return { live: false, block: Number(match[1]), slot: match[2] ? Number(match[2]) : undefined, flow: !!match[3] }
}
export function mainKey(song: MainSong) {
  return 'k' + song.block + (song.solana ? '-s' + song.solana.slot : '') + (song.transfer ? '-u' : '')
}

// KUB grants one extra tile. The most recent positive USDT transfer adds
// another tile per started 25 USDT, capped at three. No token changes hands.
export function scanBonus(song: MainSong) {
  return song.transfer ? 2 + Math.min(2, Number((BigInt(song.transfer.units) - 1n) / 25_000_000n)) : 1
}

export function mainInput({ hash, solana, transfer }: Omit<MainSong,'digest'>) {
  const suffix = (solana ? '|sol:' + solana.slot + ':' + solana.hash : '') +
    (transfer ? '|usdt:' + transfer.tx + ':' + transfer.index + ':' + transfer.units : '')
  return hash + Array.from(new TextEncoder().encode(suffix), n => n.toString(16).padStart(2,'0')).join('')
}

const word = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-f]{64}$/.test(v) && !/^0x0+$/.test(v)
export async function verifyMain(raw: unknown, key: string): Promise<MainSong | undefined> {
  if (!raw || typeof raw !== 'object' || !mainTarget(key)) return
  const { network, block, hash, digest, solana, transfer } = raw as Partial<MainSong>
  if (network !== 96 || typeof block !== 'number' || !songNumber(String(block)) || !word(hash) || /^0x0+$/.test(hash) || !word(digest)) return
  const song: MainSong = { network, block, hash, digest }
  if (solana !== undefined) {
    if (!solana || typeof solana.slot !== 'number' || !songNumber(String(solana.slot)) ||
      typeof solana.hash !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(solana.hash)) return
    song.solana = { slot: solana.slot, hash: solana.hash }
  }
  if (raw && 'slotSource' in raw && raw.slotSource !== undefined) {
    if (!solana || (raw.slotSource !== 'reference' && raw.slotSource !== 'cache')) return
    if (raw.slotSource === 'reference' && (solana.slot !== mainRecording.solana!.slot ||
      solana.hash !== mainRecording.solana!.hash)) return
    song.slotSource = raw.slotSource
  }
  if (transfer !== undefined) {
    if (!transfer || !word(transfer.tx) || !Number.isSafeInteger(transfer.index) || transfer.index < 0 ||
      typeof transfer.units !== 'string' || !/^[1-9]\d{0,77}$/.test(transfer.units) || BigInt(transfer.units) >= 2n ** 256n) return
    song.transfer = { tx: transfer.tx, index: transfer.index, units: transfer.units }
  }
  if (key !== 'mainnet' && mainKey(song) !== key) return
  const bytes = Uint8Array.from(mainInput(song).slice(2).match(/../g)!, x => parseInt(x, 16))
  const result = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (digest === '0x' + Array.from(result, n => n.toString(16).padStart(2,'0')).join('')) return song
}

// Recorded cross-chain challenge. Practice only, even if the notes match a live round.
export const mainRecording:MainSong={
  network:96,block:37888936,
  hash:'0x0b275176bc3f5407c5c5a47a457dbf77de8ee521eab965f9d02be2d09d224a61',
  digest:'0x2d412dc7c5db1521b213107d4924bef566cf9207ca980af911d37e0bdceeb8a1',
  solana:{slot:481659466,hash:'CYordPGwJqMnXf4KepnZ7bNddngENioP2TbdT83Qxq7s'},
  transfer:{tx:'0xef9329a3093df2215a72248d3dacf5108eae43e5a2228eb938da090e2ad29448',index:1,units:'72150229'},
}
