import type { D1Database } from '@cloudflare/workers-types'
import type { Hex } from 'viem'
import { privateKeyToAddress, signTransaction } from 'viem/accounts'
import { decodeFunctionResult, encodeFunctionData, isAddress, keccak256, parseAbi, recoverMessageAddress, toHex } from 'viem/utils'
import { pageFor } from '../../src/chain/cache.ts'
import { packDNA, unpackDNA } from '../../src/chain/codec.ts'
import { address, intent, isAction, MAX_CHECKS, NETWORK, PAGE_SIZE, txLink,
  type Address, type ChainJob, type Checked, type HallPage, type NetworkState } from '../../src/chain/protocol.ts'
import { grade, scoreFor, tapScore } from '../../src/core/beat.ts'
import { hash, isDNA, nameOf, quantize, stats, sum, type DNA } from '../../src/core/dna.ts'
import { MIN_MIX, MAX_MIX } from '../../src/core/game.ts'
import { dayKey, reserve } from './guard.ts'

export type EtchEnv = {
  DB: D1Database
  KUB_HALL?: string
  KUB_MINTER?: string
  KUB_RESERVE_WEI?: string
  KUB_DEPLOYER_PRIVATE_KEY?: string
}

const endpoint = 'https://rpc-testnet.bitkubchain.io'
const maxGas = 400_000n
const maxPrice = 30_000_000_000n
const maxResponse = 192 * 1024
const abi = parseAbi([
  'function minter() view returns (address)',
  'function birthOf(uint104) view returns (address guest, uint48 tokenId, uint48 atBlock)',
  'function etch(address guest, uint104 dna, string en, string th, bool test) returns (uint256 id)',
  'function page(uint256 offset, uint256 size) view returns (uint256 totalPicks, uint256 totalDives, (uint256 tokenId, address holder, uint104 dna, uint48 atBlock, string en, string th)[] picks, (address guest, uint32 floor, uint64 atBlock)[] dives)',
  'function supply() view returns (uint256 day, uint16 cap, uint16 remaining)',
  'function trail(uint256 offset, uint256 size) view returns (uint256 totalFirsts, uint256 totalMarkers, (address guest, uint104 dna, uint48 atBlock)[] firsts, (address guest, uint48 atBlock, int8 x, uint8 y, uint8 floor, uint8 granted, bool lost, bool best)[] endings)',
])

type Approval = {
  contract: string; guest: string; dna: string; recipe: string; expires_ms: number
  signer: string | null; nonce: number | null; tx_hash: string | null
}
type Pins = { hall: Address; signer: Address; reserve: bigint }

const equal = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase()
const digest = (x: unknown): x is Hex => typeof x === 'string' && /^0x[\da-f]{64}$/.test(x)
const uint = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x <= 0xffffffff
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}
function exact(x: unknown, names: string[]): x is Record<string, unknown> {
  return object(x) && Object.keys(x).length === names.length && names.every(k => Object.hasOwn(x, k))
}
function insist(ok: unknown): asserts ok { if (!ok) throw Error('invalid proof') }
function quantity(raw: unknown) {
  insist(typeof raw === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(raw))
  return BigInt(raw)
}
function count(raw: unknown) {
  const n = Number(quantity(raw))
  insist(Number.isSafeInteger(n))
  return n
}

function pins(env: EtchEnv): Pins | undefined {
  const { KUB_HALL: hall, KUB_MINTER: signer, KUB_RESERVE_WEI: floor, KUB_DEPLOYER_PRIVATE_KEY: key } = env
  if (!address(hall) || !isAddress(hall) || !address(signer) || !isAddress(signer) || equal(hall, signer) ||
    !floor || !/^[1-9]\d{0,77}$/.test(floor) || !key || !/^(?:0x)?[\da-fA-F]{64}$/.test(key) ||
    /^(?:0x)?0{64}$/.test(key)) return
  return { hall, signer, reserve: BigInt(floor) }
}
export function etchReady(env: EtchEnv) { return !!pins(env) }

// The signed browser intent is a request, never a proof of earned ore.
async function verify(data: unknown, pin: Pins) {
  if (!exact(data, ['contract', 'guest', 'action', 'signature'])) return
  const { action, contract, guest, signature } = data
  if (!address(contract) || !equal(contract, pin.hall) || !address(guest) ||
    equal(guest, pin.hall) || equal(guest, pin.signer) ||
    !exact(action, ['kind', 'dna', 'reroll']) || !isAction(action) || action.kind !== 'etch' ||
    !action.dna.startsWith('0x2') || !uint(action.reroll) ||
    typeof signature !== 'string' || !/^0x[\da-f]{128}1[bc]$/.test(signature)) return
  try {
    const signed = await recoverMessageAddress({ message: intent(action, pin.hall, guest), signature: signature as Hex })
    if (equal(signed, guest)) return { guest: signed, dna: action.dna, reroll: action.reroll }
  } catch { /* Untrusted signature. No provider messages or payloads leave this handler. */ }
}

/** Only a private verifier may issue an approval, after checking the unassisted
 * run and inventory. Replay its actual ore mix and accepted hit times here. */
export function approvedForge(raw: string) {
  insist(typeof raw === 'string' && raw.length <= 1024)
  const r: unknown = JSON.parse(raw)
  insist(exact(r, ['seed', 'nonce', 'form', 'mix', 'flawless', 'taps', 'reroll', 'assisted', 'test']))
  const { seed, nonce, form, mix, flawless, taps, reroll } = r
  insist(r.assisted === false && r.test === false && uint(seed) && uint(nonce) && uint(form) && uint(reroll) &&
    typeof flawless === 'boolean' && Array.isArray(mix) && mix.length === 12 && mix.every(uint) &&
    sum(mix) >= MIN_MIX && sum(mix) <= MAX_MIX && Array.isArray(taps) && taps.length <= 7)
  const heat = scoreFor(mix, 0)
  let last = -211
  for (const at of taps) {
    insist(Number.isSafeInteger(at) && at > last && at <= 8610 && tapScore(heat, heat.start + at / 1000) >= 0)
    last = at
  }
  const dna: DNA = { version: 2, form, alloy: quantize(mix), grade: grade(heat, flawless), seed: hash(seed + nonce * 31991) }
  insist(isDNA(dna))
  return { dna: packDNA(dna), name: nameOf(dna, reroll), stats: stats(dna), reroll }
}

function approvedCall(row: Approval, pin: Pins) {
  insist(equal(row.contract, pin.hall) && address(row.guest) && !equal(row.guest, pin.signer) &&
    !equal(row.guest, pin.hall) && Number.isSafeInteger(row.expires_ms))
  const { dna, name, reroll } = approvedForge(row.recipe)
  insist(row.dna === dna && packDNA(unpackDNA(row.dna)) === row.dna)
  const input = encodeFunctionData({
    abi, functionName: 'etch', args: [row.guest, BigInt(dna), name.en, name.th, false],
  })
  return { input, reroll }
}

type Method = 'eth_chainId' | 'eth_blockNumber' | 'eth_call' | 'eth_getBalance' | 'eth_getCode' | 'eth_gasPrice' |
  'eth_getTransactionCount' | 'eth_estimateGas' | 'eth_sendRawTransaction' | 'eth_getTransactionReceipt' |
  'eth_getTransactionByHash' | 'eth_getBlockByNumber'

/** One bounded RPC exchange per call. Never retry a transport failure or follow
 * redirects. No endpoint, call target or operator key comes from the request. */
class Testnet {
  private sequence = 0
  constructor(readonly pin: Pins, private deadline: number) {}
  async request(method: Method, params: unknown[] = []): Promise<unknown> {
    const id = ++this.sequence
    const remaining = this.deadline - Date.now()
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
  async view(data: Hex, block: number) {
    const raw = await this.request('eth_call', [{ to: this.pin.hall, data }, toHex(block)])
    insist(typeof raw === 'string' && /^0x(?:[0-9a-f]{2})+$/.test(raw))
    return raw as Hex
  }
  async guard() {
    insist(NETWORK === 25925 && count(await this.request('eth_chainId')) === NETWORK)
    const head = count(await this.request('eth_blockNumber'))
    insist(head > 0)
    const data = await this.view(encodeFunctionData({ abi, functionName: 'minter' }), head)
    const owner = decodeFunctionResult({ abi, functionName: 'minter', data })
    insist(equal(owner, this.pin.signer))
    return head
  }
  async birth(dna: string, block: number) {
    const data = await this.view(encodeFunctionData({ abi, functionName: 'birthOf', args: [BigInt(dna)] }), block)
    return decodeFunctionResult({ abi, functionName: 'birthOf', data })
  }
  async block(number: number) {
    const block = await this.request('eth_getBlockByNumber', [toHex(number), false])
    insist(object(block) && digest(block.hash) && count(block.number) === number && Array.isArray(block.transactions))
    return { hash: block.hash, transactions: block.transactions as unknown[] }
  }
}

type Block = Awaited<ReturnType<Testnet['block']>>
type Canonical = (number: number) => Promise<Block>

async function proof(rpc: Testnet, row: Approval, head: number, block: Canonical): Promise<Checked | 'pending' | 'reverted'> {
  const { hall, signer } = rpc.pin
  const hash = row.tx_hash
  insist(digest(hash) && equal(row.signer, signer) && uint(row.nonce) && address(row.guest))
  const receipt = await rpc.request('eth_getTransactionReceipt', [hash])
  if (!receipt) return 'pending'
  insist(object(receipt) && equal(receipt.to, hall) && equal(receipt.from, signer) && receipt.transactionHash === hash)
  const height = count(receipt.blockNumber)
  if (height >= head) return 'pending'
  const parent = await block(height)
  if (parent.hash !== receipt.blockHash || !parent.transactions.includes(hash)) return 'pending'
  if (receipt.status === '0x0') return 'reverted'
  insist(receipt.status === '0x1')
  const [tx, birth] = await Promise.all([
    rpc.request('eth_getTransactionByHash', [hash]),
    rpc.birth(row.dna, height),
  ])
  const { input } = approvedCall(row, rpc.pin)
  insist(object(tx) && tx.hash === hash && tx.blockHash === parent.hash && count(tx.blockNumber) === height &&
    equal(tx.to, hall) && equal(tx.from, signer) && tx.input === input && quantity(tx.value) === 0n &&
    count(tx.type) === 0 && count(tx.nonce) === row.nonce &&
    (tx.chainId === undefined || count(tx.chainId) === NETWORK) &&
    [NETWORK * 2 + 35, NETWORK * 2 + 36].includes(count(tx.v)) &&
    quantity(tx.gas) <= maxGas && quantity(tx.gasPrice) <= maxPrice && quantity(tx.gasPrice) > 0n &&
    quantity(receipt.gasUsed) >= 21_000n && quantity(receipt.gasUsed) <= quantity(tx.gas))
  const [guest, tokenId, at] = birth
  insist(equal(guest, row.guest) && tokenId > 0 && at === height)
  return { guest, dna: row.dna,
    receipt: { hash, block: height, blockHash: parent.hash, url: txLink(hash), tokenId, cached: false } }
}

async function receiptOnly(rpc: Testnet, row: Approval, head: number): Promise<ChainJob> {
  const confirmed = await proof(rpc, row, head, n => rpc.block(n))
  if (confirmed === 'pending') return { status: 'retry', reason: 'pending' }
  if (confirmed === 'reverted') return { status: 'rejected', reason: 'reverted' }
  return { status: 'confirmed', receipt: confirmed.receipt }
}

async function reference(row: Approval) {
  // One hold for the entire lifetime of the DNA, independent of signatures,
  // rerolls, time zones or browser retries.
  const bytes = new TextEncoder().encode(JSON.stringify(['etch', NETWORK, row.contract, row.dna]))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('')
}

async function changed(db: D1Database, query: string, ...values: (string | number)[]) {
  const result = await db.prepare(query).bind(...values).run()
  return result.success && result.meta.changes === 1
}

async function submit(env: EtchEnv, row: Approval, input: Hex, rpc: Testnet, head: number,
  clock: () => number): Promise<ChainJob> {
  const { signer, hall, reserve: floor } = rpc.pin
  const db = env.DB
  const block = toHex(head)
  const [birth, recipient, funds, price, latest, pending] = await Promise.all([
    rpc.birth(row.dna, head), rpc.request('eth_getCode', [row.guest, block]),
    rpc.request('eth_getBalance', [signer, block]), rpc.request('eth_gasPrice'),
    rpc.request('eth_getTransactionCount', [signer, block]), rpc.request('eth_getTransactionCount', [signer, 'pending']),
  ])
  if (birth[1]) return { status: 'rejected', reason: 'already-etched' }
  if (recipient !== '0x') return { status: 'rejected', reason: 'invalid' }
  const gasPrice = quantity(price), nonce = count(latest)
  if (gasPrice <= 0n || gasPrice > maxPrice || nonce !== count(pending) || !uint(nonce)) return { status: 'retry', reason: 'busy' }
  const estimate = quantity(await rpc.request('eth_estimateGas', [{
    from: signer, to: hall, data: input, gasPrice: toHex(gasPrice), gas: toHex(maxGas), value: '0x0',
  }]))
  const gas = estimate * 115n / 100n + 5000n
  const cost = gas * gasPrice
  const balance = quantity(funds)
  // The pinned floor covers at least half the starting balance. A new deposit
  // that makes the floor too small requires an operator to raise it first.
  if (estimate < 21_000n || gas > maxGas || balance - cost < floor || floor * 2n < balance)
    return { status: 'retry', reason: 'reserve' }
  const gasGwei = Number((cost + 999_999_999n) / 1_000_000_000n)
  const privateKey = ('0x' + env.KUB_DEPLOYER_PRIVATE_KEY!.replace(/^0x/, '')) as Hex
  insist(equal(privateKeyToAddress(privateKey), signer))
  const ref = await reference(row)
  insist(count(await rpc.request('eth_chainId')) === NETWORK)
  const signerId = signer.toLowerCase()
  const scope = [row.contract, row.dna, row.guest, row.recipe]
  const now = clock()
  // The unique signer and nonce constraint serializes independent isolates.
  // Never give a new nonce to an uncertain or previously signed operation.
  const claimed = await changed(db, `UPDATE OR IGNORE etch_approvals SET signer=?, nonce=?
    WHERE contract=? AND dna=? AND guest=? AND recipe=? AND expires_ms>?
      AND signer IS NULL AND nonce IS NULL AND tx_hash IS NULL`, signerId, nonce, ...scope, now)
  if (!claimed) return { status: 'retry', reason: 'busy' }
  if (!await reserve(db, now, ref, 0, gasGwei)) {
    // Release only a definitively uncharged nonce. A lost D1 acknowledgement
    // must leave any actual reservation untouched.
    await changed(db, `UPDATE etch_approvals SET signer=NULL, nonce=NULL
      WHERE contract=? AND dna=? AND guest=? AND recipe=? AND signer=? AND nonce=?
        AND tx_hash IS NULL AND NOT EXISTS (SELECT 1 FROM holds WHERE ref=?)`, ...scope, signerId, nonce, ref)
    return { status: 'retry', reason: 'daily-gas' }
  }
  const day = dayKey(now)
  insist(count(await rpc.request('eth_chainId')) === NETWORK && dayKey(clock()) === day && clock() < row.expires_ms)
  const raw = await signTransaction({ privateKey, transaction: {
    type: 'legacy', chainId: NETWORK, nonce, gasPrice, gas, to: hall, value: 0n, data: input,
  } })
  const txHash = keccak256(raw)
  const stored = await changed(db, `UPDATE etch_approvals SET tx_hash=?
    WHERE contract=? AND dna=? AND guest=? AND recipe=? AND expires_ms>?
      AND signer=? AND nonce=? AND tx_hash IS NULL AND EXISTS (
        SELECT 1 FROM holds, policy, usage WHERE holds.ref=? AND holds.day=? AND usage.day=holds.day
          AND holds.gas_gwei=? AND policy.id=1 AND policy.paused=0 AND usage.gas_gwei<=policy.gas_limit_gwei
      )`, txHash, ...scope, clock(), signerId, nonce, ref, day, gasGwei)
  insist(stored && dayKey(clock()) === day && clock() < row.expires_ms)
  // A timeout is ambiguous. Only the transaction hash may survive this call.
  insist(await rpc.request('eth_sendRawTransaction', [raw]) === txHash)
  return receiptOnly(rpc, { ...row, signer: signerId, nonce, tx_hash: txHash }, count(await rpc.request('eth_blockNumber')))
}

export async function relayEtch(env: EtchEnv, data: unknown, now = Date.now()): Promise<ChainJob> {
  const start = Date.now()
  const clock = () => now + Math.max(0, Date.now() - start)
  try {
    const pin = pins(env)
    if (!pin) return { status: 'retry', reason: 'reserve' }
    const signed = await verify(data, pin)
    if (!signed) return { status: 'rejected', reason: 'invalid' }
    const row = await env.DB.prepare('SELECT * FROM etch_approvals WHERE contract=? AND dna=? AND guest=?')
      .bind(pin.hall.toLowerCase(), signed.dna, signed.guest.toLowerCase()).first<Approval>()
    if (!row || (!row.tx_hash && row.expires_ms <= clock())) return { status: 'retry', reason: 'approval' }
    insist(equal(row.guest, signed.guest) && row.dna === signed.dna)
    const { input, reroll } = approvedCall(row, pin)
    if (reroll !== signed.reroll) return { status: 'rejected', reason: 'invalid' }
    if (!row.tx_hash && (row.nonce !== null || row.signer !== null)) return { status: 'retry', reason: 'pending' }
    const rpc = new Testnet(pin, start + 14_000)
    const head = await rpc.guard()
    if (row.tx_hash) return await receiptOnly(rpc, row, head)
    return await submit(env, row, input, rpc, head, clock)
  } catch { return { status: 'retry', reason: 'network' } }
}

async function snapshot(rpc: Testnet, page: number, block: number, head: number): Promise<HallPage> {
  const args = [BigInt(page) * BigInt(PAGE_SIZE), BigInt(PAGE_SIZE)] as const
  const [entries, entries2, current] = await Promise.all([
    rpc.view(encodeFunctionData({ abi, functionName: 'page', args }), block),
    rpc.view(encodeFunctionData({ abi, functionName: 'trail', args }), block),
    rpc.view(encodeFunctionData({ abi, functionName: 'supply' }), head),
  ])
  const [p, d, picks, dives] = decodeFunctionResult({ abi, functionName: 'page', data: entries })
  const [f, m, firsts, markers] = decodeFunctionResult({ abi, functionName: 'trail', data: entries2 })
  const [day, cap, remaining] = decodeFunctionResult({ abi, functionName: 'supply', data: current })
  const pages = Math.max(1, Math.ceil(Math.max(Number(p), Number(d), Number(f), Number(m)) / PAGE_SIZE))
  if (page >= pages) return snapshot(rpc, pages - 1, block, head)
  // The contract's page view always excludes private test records. The client
  // validator reconstructs explorer links and verifies all names and bounds.
  const value = pageFor(rpc.pin.hall, {
    block, page, pages, cached: false, readAt: Date.now(), supply: { day: Number(day), cap, remaining },
    totalPicks: Number(p), totalDives: Number(d), totalFirsts: Number(f), totalMarkers: Number(m),
    picks: picks.map(r => ({ tokenId: Number(r.tokenId), owner: r.holder, dna: unpackDNA(r.dna), block: r.atBlock,
      name: { en: r.en, th: r.th }, url: '' })),
    dives: dives.map(r => ({ owner: r.guest, block: Number(r.atBlock), floor: r.floor, url: '' })),
    firsts: firsts.map(r => ({ owner: r.guest, dna: unpackDNA(r.dna), block: r.atBlock, url: '' })),
    markers: markers.map(r => ({ owner: r.guest, block: r.atBlock, floor: r.floor, x: r.x, y: r.y, lost: r.lost,
      granted: r.granted, url: '' })),
  }, false)
  insist(value)
  return value
}

export async function readEtchHall(env: EtchEnv, query: URLSearchParams): Promise<NetworkState> {
  try {
    const pin = pins(env)
    if (!pin) return { status: 'disabled', reason: 'reserve' }
    const page = Number(query.get('page') ?? 0), anchor = Number(query.get('anchor') ?? 0)
    const blocks = [...new Set(query.get('check')?.split(',').filter(Boolean).map(Number))]
    const inspect = [...new Set(query.get('inspect')?.split(',').filter(Boolean).map(x => x.toLowerCase()))]
    insist([page, anchor, ...blocks].every(v => Number.isSafeInteger(v) && v >= 0) &&
      blocks.length <= MAX_CHECKS && inspect.length <= MAX_CHECKS && inspect.every(digest))
    const rpc = new Testnet(pin, Date.now() + 7_000)
    const head = await rpc.guard()
    const at = page && anchor && anchor <= head ? anchor : head
    const [hall, balance] = await Promise.all([
      snapshot(rpc, page, at, head), rpc.request('eth_getBalance', [pin.signer, toHex(head)]),
    ])
    const byHeight = new Map<number, Block>()
    const canonical: Record<string, string> = {}
    const checked: Record<string, Checked | null> = {}
    for (const n of blocks) {
      if (n <= 0 || n > head) continue
      const info = await rpc.block(n)
      canonical[n] = info.hash
      byHeight.set(n, info)
    }
    if (inspect.length && byHeight.size) {
      const records = await env.DB.prepare('SELECT * FROM etch_approvals WHERE contract=? AND tx_hash IN (' +
        inspect.map(() => '?').join(',') + ')').bind(pin.hall.toLowerCase(), ...inspect).all<Approval>()
      insist(records.success)
      for (const hash of inspect) {
        const row = records.results.find(r => r.tx_hash === hash)
        if (!row) { checked[hash] = null; continue }
        const confirmed = await proof(rpc, row, head, async n => {
          const block = byHeight.get(n)
          insist(block)
          return block
        })
        if (confirmed !== 'pending') checked[hash] = confirmed === 'reverted' ? null : confirmed
      }
    }
    const available = quantity(balance)
    const ready = available > pin.reserve && pin.reserve * 2n >= available
    return { contract: pin.hall, hall, canonical, checked, status: ready ? 'online' : 'disabled',
      reason: ready ? undefined : 'reserve' }
  } catch { return { status: 'offline', reason: 'network' } }
}
