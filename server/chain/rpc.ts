import { NETWORK } from '../../src/chain/protocol.ts'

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

/** One bounded RPC exchange per call. Never retry a transport failure or follow
 * redirects. No endpoint, call target or operator key comes from the request. */
export class KubRpc {
  private sequence = 0
  constructor(private deadline: number) {}
  async request(method: Method, params: unknown[] = []): Promise<unknown> {
    const id = ++this.sequence
    const remaining = this.deadline - Date.now()
    insist(id <= 44 && remaining > 0)
    const response = await fetch(RPC, {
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
  async head() {
    insist(NETWORK === 25925 && height(await this.request('eth_chainId')) === NETWORK)
    return height(await this.request('eth_blockNumber'))
  }
}

// Separate from Hall receipts. There is no player data or signer in this request.
export async function chainHead() {
  try {
    const block = await new KubRpc(Date.now() + 4500).head()
    return { network: NETWORK, block }
  } catch { return { status: 'offline' } }
}
