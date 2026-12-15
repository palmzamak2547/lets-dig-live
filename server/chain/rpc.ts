import { NETWORK } from '../../src/chain/protocol.ts'
import { songNumber, verifiedSong } from '../../src/chain/song.ts'

export const RPC = 'https://rpc-testnet.bitkubchain.io'
const maxResponse = 192 * 1024
function insist(ok: unknown): asserts ok { if (!ok) throw Error('Invalid KUB response') }
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}
function height(raw: unknown) {
  insist(typeof raw === 'string' && /^0x[1-9a-f][0-9a-f]{0,13}$/.test(raw))
  const n = Number(raw)
  insist(Number.isSafeInteger(n))
  return n
}

type Method = 'eth_chainId' | 'eth_blockNumber' | 'eth_call' | 'eth_getBalance' | 'eth_getCode' | 'eth_gasPrice' |
  'eth_getTransactionCount' | 'eth_estimateGas' | 'eth_sendRawTransaction' | 'eth_getTransactionReceipt' |
  'eth_getTransactionByHash' | 'eth_getBlockByNumber'

type ReadMethod = 'eth_chainId' | 'eth_blockNumber' | 'eth_getBlockByNumber' | 'eth_call' | 'eth_getLogs'
const mainnet = 'https://rpc.bitkubchain.io'

async function exchange(endpoint: string, deadline: number, id: number, method: Method | 'eth_getLogs', params: unknown[]) {
  const remaining = deadline - Date.now()
  insist(id <= 44 && remaining > 0)
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(Math.min(4000, remaining)),
  })
  const reader = response.body?.getReader()
  insist(reader)
  const parts: Uint8Array[] = []
  let length = 0
  try {
    insist(response.ok && Number(response.headers.get('content-length')) <= maxResponse)
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      insist(length <= maxResponse)
      parts.push(value)
    }
  } finally { await reader.cancel().catch(() => {}) }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength }
  const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  insist(object(body) && body.jsonrpc === '2.0' && body.id === id && Object.hasOwn(body, 'result') && !Object.hasOwn(body, 'error'))
  return body.result
}

// Only expose reads here. KubRpc and every signing path remain fixed to Testnet.
export function mainReader(deadline: number) {
  let id = 0
  return (method: ReadMethod, params: unknown[] = []) => {
    insist(['eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_call','eth_getLogs'].includes(method))
    return exchange(mainnet, deadline, ++id, method, params)
  }
}

/** One bounded RPC exchange per call. Never retry a transport failure or follow
 * redirects. No endpoint, call target or operator key comes from the request. */
export class KubRpc {
  private sequence = 0
  constructor(private deadline: number) {}
  async request(method: Method, params: unknown[] = []): Promise<unknown> {
    return exchange(RPC, this.deadline, ++this.sequence, method, params)
  }
  async head() {
    insist(NETWORK === 25925 && height(await this.request('eth_chainId')) === NETWORK)
    return height(await this.request('eth_blockNumber'))
  }
}

// Use a fixed precompile, never arbitrary call data supplied by a player.
export async function blockSong(rpc: KubRpc, block: number) {
  const tag = '0x' + block.toString(16)
  const header = await rpc.request('eth_getBlockByNumber', [tag, false])
  insist(object(header) && header.number === tag && typeof header.hash === 'string' &&
    /^0x[0-9a-f]{64}$/.test(header.hash))
  const digest = await rpc.request('eth_call', [{
    to: '0x0000000000000000000000000000000000000002', data: header.hash,
  }, 'latest'])
  return verifiedSong({ network: NETWORK, block, hash: header.hash, digest })
}

// Separate from Hall receipts. There is no player data or signer in this request.
export function songQuery(params: URLSearchParams) {
  return params.size===0 || params.size===1 && songNumber(params.get('song'))!==undefined
}

export async function chainHead(params = new URLSearchParams()) {
  try {
    const rpc = new KubRpc(Date.now() + 5200)
    const latest = await rpc.head()
    const block = songNumber(params.get('song')) ?? latest
    insist(block <= latest)
    const song = await blockSong(rpc, block).catch(() => undefined)
    return { network: NETWORK, block, ...song }
  } catch { return { status: 'offline' } }
}
