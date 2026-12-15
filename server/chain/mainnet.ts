import { mainInput, mainKey, mainRecording, mainTarget, usdt, verifyMain, type MainSong } from '../../src/chain/main-song.ts'
import { solanaBlock, validBlock } from './solana.ts'
import { mainReader } from './rpc.ts'

const topic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const tag = (n: number) => '0x' + n.toString(16)
function insist(ok: unknown): asserts ok { if (!ok) throw Error('Invalid Mainnet data') }
function object(x: unknown): x is Record<string, unknown> { return !!x && typeof x === 'object' && !Array.isArray(x) }
function height(value: unknown) {
  insist(typeof value === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,12})$/.test(value) && Number.isSafeInteger(Number(value)))
  return Number(value)
}
function word(value: unknown): value is string { return typeof value === 'string' && /^0x[0-9a-f]{64}$/.test(value) }

// Historical state on public nodes is short lived. A fixed log window can be
// replayed long after balance and supply queries at that height stop working.
async function recentTransfer(read: ReturnType<typeof mainReader>, block: number) {
  const start = block - 4999
  const logs = await read('eth_getLogs', [{ fromBlock: tag(start), toBlock: tag(block), address: usdt, topics: [topic] }])
  insist(Array.isArray(logs))
  let latest: MainSong['transfer'], at = -1
  for (const log of logs) {
    insist(object(log) && typeof log.address === 'string' && log.address.toLowerCase() === usdt.toLowerCase() &&
      log.removed === false && word(log.data) && word(log.transactionHash) &&
      Array.isArray(log.topics) && log.topics.length === 3 && log.topics[0] === topic &&
      log.topics.slice(1).every(v => word(v) && v.startsWith('0x'+'0'.repeat(24))))
    const n = height(log.blockNumber), index = height(log.logIndex)
    insist(n >= start && n <= block)
    if (BigInt(log.data) === 0n || log.topics.slice(1).some(v => BigInt(v) === 0n)) continue
    if (n > at || (n === at && latest && index > latest.index)) {
      latest = { tx: log.transactionHash, index, units: BigInt(log.data).toString() }
      at = n
    }
  }
  return latest
}

export function mainQuery(params: URLSearchParams) {
  return params.size === 1 && !!mainTarget(params.get('song'))
}

// Store only finalized Solana metadata. No browser responses, identifiers,
// credentials, pending requests or KUB reads enter this cache.
type Slot = NonNullable<MainSong['solana']>
type ReadSlot = Pick<MainSong,'solana'|'slotSource'>
export async function readSlot(slot?: number, store?: Cache): Promise<ReadSlot> {
  const url = (n?: number) => 'https://lets-dig.palmzamak2547.workers.dev/_blocks/sol-v1/' + (n ?? 'recent')
  if (store) {
    try {
      const previous: unknown = await (await store.match(url(slot)))?.json()
      if (validBlock(previous, slot)) return { solana: previous, slotSource: 'cache' }
    } catch { /* A cache miss or bad entry can't prevent a fresh read. */ }
  }
  const solana = await solanaBlock(slot).catch(() => undefined)
  if (solana) {
    if (store) {
      const save = (value: Slot, seconds: number, n?: number) =>
        store.put(url(n), Response.json(value, { headers: { 'Cache-Control': 'public, max-age=' + seconds } }))
      await Promise.allSettled([save(solana,86400,solana.slot), ...(!slot ? [save(solana,60)] : [])])
    }
    return { solana }
  }
  // The one published slot can be reproduced offline. Never replace a
  // different pinned slot or present this embedded input as a live read.
  if (!slot || slot === mainRecording.solana!.slot) return { solana: mainRecording.solana, slotSource: 'reference' }
  return {}
}

// Cache only completed public results. A Worker must never reuse an in-flight
// request or a caller's cancellation signal across different visitors.
const cache = new Map<string, { until: number; song: MainSong }>()
export async function mainSong(key: string, store?: Cache): Promise<MainSong | { status: 'offline' }> {
  const offline = { status: 'offline' as const }
  const target = mainTarget(key)
  if (!target) return offline
  const saved = cache.get(key)
  if (saved && saved.until > Date.now()) return saved.song.solana && !saved.song.slotSource ?
    { ...saved.song, slotSource: 'cache' } : saved.song
  try {
    const read = mainReader(Date.now() + 6800)
    insist(await read('eth_chainId') === '0x60')
    const tip = height(await read('eth_blockNumber'))
    const block = target.block ?? tip - 16
    insist(block >= 10_000_000 && block <= tip - 12)
    const [header, source, transfer] = await Promise.all([
      read('eth_getBlockByNumber', [tag(block), false]),
      target.live || target.slot ? readSlot(target.slot,store) : undefined,
      target.flow ? recentTransfer(read, block).catch(() => undefined) : undefined,
    ])
    insist(object(header) && header.number === tag(block) && word(header.hash))
    const input = { network: 96 as const, block, hash: header.hash, ...source, transfer }
    // Never silently substitute a different challenge for a shared link.
    if (!target.live && mainKey({ ...input, digest: '' }) !== key) return offline
    const digest = await read('eth_call', [{
      to: '0x0000000000000000000000000000000000000002', data: mainInput(input),
    }, 'latest'])
    const song = await verifyMain({ ...input, digest }, key)
    if (!song) return offline
    if (cache.size >= 48) cache.clear()
    cache.set(key, { until: Date.now() + 15_000, song })
    return song
  } catch { return offline }
}
