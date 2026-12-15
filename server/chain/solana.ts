const official = 'https://api.mainnet.solana.com'
const publicNode = 'https://solana-rpc.publicnode.com'
class Unavailable extends Error {}
const mainnet = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
const clockAddress = 'SysvarC1ock11111111111111111111111111111111'
const sysvarOwner = 'Sysvar1111111111111111111111111111111111111'
const base58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function insist(ok: unknown): asserts ok { if (!ok) throw Error('Invalid Solana response') }
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}
function validSlot(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0
}

// Each leading 1 preserves a zero byte. The remaining digits must encode
// precisely the other bytes of a nonzero, 32-byte Solana blockhash.
function blockHash(hash: unknown) {
  insist(typeof hash === 'string' && hash.length >= 32 && hash.length <= 44)
  let value = 0n
  for (const char of hash) {
    const digit = base58.indexOf(char)
    insist(digit >= 0)
    value = value * 58n + BigInt(digit)
  }
  const zeros = hash.length - hash.replace(/^1+/, '').length
  insist(value > 0n && zeros + Math.ceil(value.toString(2).length / 8) === 32)
  return hash
}

export function validBlock(x:unknown, slot?:number): x is {slot:number;hash:string} {
  if (!object(x) || !validSlot(x.slot) || (slot !== undefined && slot !== x.slot) || Object.keys(x).length !== 2) return false
  try { return blockHash(x.hash) === x.hash } catch { return false }
}

// The Clock sysvar starts with the bank's little-endian u64 slot. Reject
// mismatched RPC context before using that slot to choose a melody block.
function clockSlot(result: unknown) {
  insist(object(result) && object(result.context) && validSlot(result.context.slot) && object(result.value))
  const { owner, executable, space, data } = result.value
  insist(owner === sysvarOwner && executable === false && space === 40)
  insist(Array.isArray(data) && data.length === 2 && data[1] === 'base64' && typeof data[0] === 'string')
  const raw = atob(data[0])
  insist(raw.length === 40 && btoa(raw) === data[0])
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0))
  const slot = new DataView(bytes.buffer).getBigUint64(0, true)
  insist(slot === BigInt(result.context.slot))
  return Number(slot)
}

// Only public clock and block metadata, never transaction bodies or player identifiers.
async function read(endpoint: string, signal: AbortSignal, id: number, method: 'getGenesisHash' | 'getAccountInfo' | 'getBlock', params: unknown[]) {
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  }).catch(error => {
    if (signal.aborted) throw error
    throw new Unavailable()
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new Unavailable()
  }
  const reader = response.body?.getReader()
  insist(reader)
  const bytes = new Uint8Array(2048)
  let size = 0
  try {
    insist(Number(response.headers.get('content-length')) <= bytes.length)
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      insist(size + value.byteLength <= bytes.length)
      bytes.set(value, size)
      size += value.byteLength
    }
  } finally { await reader.cancel().catch(() => {}) }
  const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))
  insist(object(body) && body.jsonrpc === '2.0' && body.id === id &&
    Object.hasOwn(body, 'result') && !Object.hasOwn(body, 'error'))
  return body.result
}

async function finalized(endpoint: string, signal: AbortSignal, slot?: number) {
  insist(await read(endpoint, signal, 1, 'getGenesisHash', []) === mainnet)
  const head = clockSlot(await read(endpoint, signal, 2, 'getAccountInfo', [
    clockAddress, { commitment: 'finalized', encoding: 'base64' },
  ]))
  insist(slot === undefined || slot <= head)
  const target = slot ?? head
  const block = await read(endpoint, signal, 3, 'getBlock', [target, {
    commitment: 'finalized', transactionDetails: 'none', maxSupportedTransactionVersion: 0, rewards: false,
  }])
  insist(object(block))
  return { slot: target, hash: blockHash(block.blockhash) }
}

// Public RPC availability differs between the browser's region and the edge.
// Restart all reads on transport failure only. Never mask invalid chain data,
// mix providers in one proof or extend the original time budget.
export async function solanaBlock(slot?: number): Promise<{ slot: number; hash: string }> {
  insist(slot === undefined || validSlot(slot))
  const signal = AbortSignal.timeout(4000)
  try { return await finalized(publicNode, signal, slot) }
  catch (error) {
    if (!(error instanceof Unavailable) || signal.aborted) throw error
    return finalized(official, signal, slot)
  }
}
