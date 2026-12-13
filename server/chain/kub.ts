import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  createPublicClient, http, keccak256, parseTransaction, recoverTransactionAddress, stringToHex,
  TransactionNotFoundError, TransactionReceiptNotFoundError, type Address, type Hex, type TransactionReceipt,
  type TransactionSerializedLegacy,
} from 'viem'
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'
import { NETWORK } from '../../src/chain/protocol.ts'

export const RPC = 'https://rpc-testnet.bitkubchain.io'
export class ChainFault extends Error {
  constructor(code: string) { super(code) }
}

export function signerFromEnv() {
  const hex = process.env.KUB_DEPLOYER_PRIVATE_KEY?.trim().replace(/^0x/, '')
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) return
  try { return privateKeyToAccount(('0x' + hex) as Hex) } catch { return }
}

export function writeJSON(filename: string, value: unknown) {
  const temporary = filename + '.' + process.pid + '.tmp'
  writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flush: true })
  renameSync(temporary, filename)
}

type Pending = { id: string; hash: Hex; raw: TransactionSerializedLegacy; nonce: number }
type Settled = { hash: Hex; blockHash: Hex; block: string }
type Journal = { startWei: string; pending?: Pending; settled: Record<string, Settled> }
type Send = {
  data: Hex
  to?: Address
  instance?: number
  existing?: () => Promise<TransactionReceipt | undefined>
}
type Options = {
  account?: PrivateKeyAccount
  endpoint?: string
  directory?: string
  reserveWei?: bigint
}

/** Private signer and all EVM traffic. The only endpoint override is a local test node. */
export class Kub {
  readonly rpc
  readonly account?: PrivateKeyAccount
  readonly local: boolean
  private directory: string
  private file: string
  private floor: bigint

  constructor({ account, endpoint = RPC, directory = '.local/kub', reserveWei = 0n }: Options = {}) {
    this.local = /^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(endpoint)
    if (endpoint !== RPC && !this.local) throw new ChainFault('unsupported-rpc')
    this.rpc = createPublicClient({
      transport: http(endpoint, { retryCount: 0, timeout: 5_000, fetchOptions: { redirect: 'error' } }),
      cacheTime: 0, pollingInterval: this.local ? 50 : 500,
    })
    this.account = account
    this.directory = directory
    this.file = join(directory, String(account?.address).toLowerCase() + '.json')
    this.floor = reserveWei
  }

  async guard() {
    if (!this.local && process.env.LETSDIG_OFFLINE === '1') throw new ChainFault('offline-mode')
    if (await this.rpc.getChainId() !== NETWORK) throw new ChainFault('wrong-network')
  }

  private load(): Journal | undefined {
    if (!existsSync(this.file)) return
    const journal = JSON.parse(readFileSync(this.file, 'utf8')) as Journal
    if (!/^[1-9]\d*$/.test(journal.startWei) || !journal.settled) throw new ChainFault('journal')
    return journal
  }

  /** Persist the original budget across the probe, deployment, live check and game. Round the reserve up. */
  reserve(startWei?: bigint) {
    const snapshot = startWei ?? BigInt(this.load()?.startWei ?? '0')
    const half = (snapshot + 1n) / 2n
    return half > this.floor ? half : this.floor
  }

  // Every server process and CLI uses the same single-writer journal for this signer.
  private lock() {
    mkdirSync(this.directory, { recursive: true })
    const path = this.file + '.lock'
    const create = () => {
      const fd = openSync(path, 'wx', 0o600)
      try { writeFileSync(fd, String(process.pid)) } finally { closeSync(fd) }
    }
    try { create() } catch {
      const pid = Number(readFileSync(path, 'utf8'))
      if (!Number.isInteger(pid) || pid <= 0) throw new ChainFault('busy')
      try { process.kill(pid, 0) } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ESRCH') {
          unlinkSync(path)
          create()
          return () => unlinkSync(path)
        }
      }
      throw new ChainFault('busy')
    }
    return () => unlinkSync(path)
  }

  private async receipt(hash: Hex) {
    try { return await this.rpc.getTransactionReceipt({ hash }) } catch (error) {
      if (error instanceof TransactionReceiptNotFoundError) return
      throw error
    }
  }

  private async visible(hash: Hex) {
    try { return await this.rpc.getTransaction({ hash }) } catch (error) {
      if (error instanceof TransactionNotFoundError) return
      throw error
    }
  }

  async canonical(receipt: TransactionReceipt) {
    const head = await this.rpc.getBlockNumber()
    // Wait for a successor on the public testnet. Anvil mines only on a transaction.
    if (head < receipt.blockNumber + (this.local ? 0n : 1n)) throw new ChainFault('pending')
    const block = await this.rpc.getBlock({ blockNumber: receipt.blockNumber })
    if (block.hash !== receipt.blockHash) throw new ChainFault('pending')
    if (receipt.status !== 'success') throw new ChainFault('reverted')
    return receipt
  }

  /** A crashed process may have reached the node but missed the response. Replay only identical bytes. */
  private async settle(journal: Journal, fresh = false) {
    const tx = journal.pending
    const account = this.account
    if (!tx || !account) return
    let receipt = fresh ? undefined : await this.receipt(tx.hash)
    if (!receipt) {
      if (!fresh && !await this.visible(tx.hash)) {
        const decoded = parseTransaction(tx.raw)
        if (decoded.chainId !== NETWORK || decoded.type !== 'legacy' || keccak256(tx.raw) !== tx.hash ||
          decoded.nonce !== tx.nonce || await recoverTransactionAddress({ serializedTransaction: tx.raw }) !== account.address) {
          throw new ChainFault('journal')
        }
        const count = await this.rpc.getTransactionCount({ address: account.address })
        if (count > tx.nonce) {
          // An independently confirmed replacement took this nonce. Re-read state before any new signature.
          delete journal.pending
          writeJSON(this.file, journal)
          throw new ChainFault('pending')
        }
        const available = await this.rpc.getBalance({ address: account.address })
        if (!decoded.gas || !decoded.gasPrice ||
          available - decoded.gas * decoded.gasPrice < this.reserve(BigInt(journal.startWei))) {
          throw new ChainFault('reserve')
        }
        fresh = true
      }
      if (fresh) {
        await this.guard()
        const hash = await this.rpc.sendRawTransaction({ serializedTransaction: tx.raw })
        if (hash !== tx.hash) throw new ChainFault('unexpected-hash')
      }
      receipt = await this.rpc.waitForTransactionReceipt({
        hash: tx.hash, confirmations: this.local ? 1 : 2, timeout: 10_000, checkReplacement: false,
      })
    }
    if (receipt.transactionHash !== tx.hash) throw new ChainFault('unexpected-hash')
    try { await this.canonical(receipt) } catch (error) {
      if (error instanceof ChainFault && error.message === 'reverted') {
        delete journal.pending
        writeJSON(this.file, journal)
      }
      throw error
    }
    journal.settled[tx.id] = {
      hash: tx.hash, block: receipt.blockNumber.toString(), blockHash: receipt.blockHash,
    }
    delete journal.pending
    writeJSON(this.file, journal)
    return receipt
  }

  async submit({ data, to, instance = 0, existing }: Send): Promise<TransactionReceipt> {
    const account = this.account
    if (!account) throw new ChainFault('no-signer')
    await this.guard()
    const unlock = this.lock()
    try {
      const address = account.address
      const id = keccak256(stringToHex([NETWORK, to ?? 'create', data, instance].join('|')))
      const initial = await this.rpc.getBalance({ address })
      const journal = this.load() ?? { startWei: initial.toString(), settled: {} }
      if (!initial && !journal.pending) throw new ChainFault('reserve')
      const settling = journal.pending?.id
      const recovered = await this.settle(journal).catch(error => {
        // An unrelated reverted operation has already been removed from the journal.
        // It must not reject the next miner's request.
        if (settling !== id && error instanceof ChainFault && error.message === 'reverted') return
        throw error
      })
      const prior = journal.settled[id]
      if (prior) {
        if (prior.hash === recovered?.transactionHash) return recovered
        const receipt = await this.receipt(prior.hash)
        if (receipt) return this.canonical(receipt)
        // Don't replace a confirmed operation after an inconsistent RPC response.
        const original = await this.rpc.getBlock({ blockNumber: BigInt(prior.block) })
        if (original.hash === prior.blockHash || await this.visible(prior.hash)) throw new ChainFault('pending')
        delete journal.settled[id]
      }
      // Query contract state while holding the lock, including when the journal is absent.
      const found = await existing?.()
      if (found) return this.canonical(found)
      const [balance, gasPrice, nonce, minedNonce] = await Promise.all([
        this.rpc.getBalance({ address }), this.rpc.getGasPrice(),
        this.rpc.getTransactionCount({ address, blockTag: 'pending' }),
        this.rpc.getTransactionCount({ address, blockTag: 'latest' }),
      ])
      if (nonce !== minedNonce) throw new ChainFault('busy')
      const estimate = await this.rpc.estimateGas({ account: address, to, data, gasPrice, type: 'legacy' })
      const gas = estimate * 115n / 100n + 5000n
      const reserve = this.reserve(BigInt(journal.startWei))
      if (gasPrice <= 0n || balance - gas * gasPrice < reserve) throw new ChainFault('reserve')
      await this.guard()
      const raw = await account.signTransaction({
        type: 'legacy', chainId: NETWORK, to, data, value: 0n, nonce, gas, gasPrice,
      })
      journal.pending = { id, raw: raw as TransactionSerializedLegacy, nonce, hash: keccak256(raw) }
      writeJSON(this.file, journal)
      const receipt = await this.settle(journal, true)
      if (!receipt) throw new ChainFault('pending')
      return receipt
    } finally { unlock() }
  }
}
