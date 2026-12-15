const endpoint = 'https://api.mainnet.solana.com'
const mainnet = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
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

// Only public block metadata, never transaction bodies or player identifiers.
async function read(signal: AbortSignal, id: number, method: 'getGenesisHash' | 'getSlot' | 'getBlock', params: unknown[]) {
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  })
  const reader = response.body?.getReader()
  insist(reader)
  const bytes = new Uint8Array(2048)
  let size = 0
  try {
    insist(response.ok && Number(response.headers.get('content-length')) <= bytes.length)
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

/** Three fixed reads share one deadline. A skipped or unavailable replay
 * fails instead of silently picking a different slot. */
export async function solanaBlock(slot?: number): Promise<{ slot: number; hash: string }> {
  insist(slot === undefined || validSlot(slot))
  const signal = AbortSignal.timeout(4000)
  insist(await read(signal, 1, 'getGenesisHash', []) === mainnet)
  const head = await read(signal, 2, 'getSlot', [{ commitment: 'finalized' }])
  insist(validSlot(head) && (slot === undefined || slot <= head))
  const target = slot ?? head
  const block = await read(signal, 3, 'getBlock', [target, {
    commitment: 'finalized', transactionDetails: 'none', maxSupportedTransactionVersion: 0, rewards: false,
  }])
  insist(object(block))
  return { slot: target, hash: blockHash(block.blockhash) }
}
