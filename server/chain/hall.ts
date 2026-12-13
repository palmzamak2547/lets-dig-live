import {
  decodeFunctionData, encodeFunctionData, isAddressEqual, parseAbi, recoverMessageAddress,
  type Address, type Hex, type TransactionReceipt,
} from 'viem'
import { nameOf, type DNA } from '../../src/core/dna.ts'
import { packDNA, unpackDNA } from '../../src/chain/codec.ts'
import {
  address, blockLink, intent, isAction, PAGE_SIZE, tokenLink, txLink,
  type Action, type ChainJob, type Confirmation, type HallPage, type NetworkState, type SignedAction,
} from '../../src/chain/protocol.ts'
import { ChainFault, Kub } from './kub.ts'

export const abi = parseAbi([
  'function minter() view returns (address)',
  'function etch(address guest, uint104 dna, string en, string th, bool test) returns (uint256 id)',
  'function record(address guest, uint32 floor)',
  'function birthOf(uint104) view returns (address guest, uint48 tokenId, uint48 atBlock)',
  'function bestDive(address) view returns (address guest, uint32 floor, uint64 atBlock)',
  'function page(uint256 offset, uint256 size) view returns (uint256 totalPicks, uint256 totalDives, (uint256 tokenId, address holder, uint104 dna, uint48 atBlock, string en, string th)[] picks, (address guest, uint32 floor, uint64 atBlock)[] dives)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
])

export async function verifyIntent(request: unknown, contract: Address): Promise<SignedAction | undefined> {
  if (!request || typeof request !== 'object' || Object.keys(request).length !== 4) return
  const { action, contract: target, guest, signature } = request as SignedAction
  if (!isAction(action) || !address(target) || !isAddressEqual(target, contract) ||
    !address(guest) || typeof signature !== 'string' || !/^0x[\da-f]{130}$/i.test(signature)) return
  try {
    const signer = await recoverMessageAddress({ message: intent(action, contract, guest), signature })
    if (isAddressEqual(signer, guest)) return { action, contract, guest: signer, signature }
  } catch { /* Untrusted input. Never include request bytes in an error. */ }
}

export class Hall {
  constructor(readonly kub: Kub, readonly contract: Address) {}

  private minter() {
    return this.kub.rpc.readContract({ abi, address: this.contract, functionName: 'minter' })
  }

  private async snapshot(index: number, blockNumber: bigint): Promise<HallPage> {
    const [picks, dives, entries, rows] = await this.kub.rpc.readContract({
      abi, address: this.contract, functionName: 'page', blockNumber,
      args: [BigInt(index) * BigInt(PAGE_SIZE), BigInt(PAGE_SIZE)],
    })
    const pages = Math.max(1, Math.ceil(Math.max(Number(picks), Number(dives)) / PAGE_SIZE))
    if (index >= pages) return this.snapshot(pages - 1, blockNumber)
    return {
      page: index, pages, block: Number(blockNumber), cached: false, readAt: Date.now(),
      totalPicks: Number(picks), totalDives: Number(dives),
      picks: entries.map(item => ({
        tokenId: Number(item.tokenId), owner: item.holder, dna: unpackDNA(item.dna),
        name: { en: item.en, th: item.th }, block: item.atBlock, url: tokenLink(this.contract, Number(item.tokenId)),
      })),
      dives: rows.map(item => ({
        owner: item.guest, floor: item.floor, block: Number(item.atBlock), url: blockLink(Number(item.atBlock)),
      })),
    }
  }

  async read(page: number, check: number[] = [], anchor = 0): Promise<NetworkState> {
    await this.kub.guard()
    const rpc = this.kub.rpc
    const head = await rpc.getBlockNumber()
    const at = page && anchor > 0 && BigInt(anchor) <= head ? BigInt(anchor) : head
    const account = this.kub.account
    const [hall, minter, balance, blocks] = await Promise.all([
      this.snapshot(page, at),
      this.minter(),
      account ? rpc.getBalance({ address: account.address }) : 0n,
      Promise.all([...new Set(check)].filter(n => n > 0 && BigInt(n) <= head).slice(0, 2).map(async n => {
        const { hash } = await rpc.getBlock({ blockNumber: BigInt(n) })
        return [n, hash] as const
      })),
    ])
    const info = { contract: this.contract, hall, canonical: Object.fromEntries(blocks) }
    if (!account || !isAddressEqual(account.address, minter)) return { ...info, status: 'disabled', reason: 'no-signer' }
    if (balance <= this.kub.reserve()) return { ...info, status: 'disabled', reason: 'reserve' }
    return { ...info, status: 'online' }
  }

  /** Recover a receipt using the single canonical block stored by the contract, never a log range. */
  private async existing(action: Action, guest: Address, test: boolean): Promise<TransactionReceipt | undefined> {
    const rpc = this.kub.rpc
    let blockNumber: bigint
    if (action.kind === 'etch') {
      const [bornTo, token, block] = await rpc.readContract({
        abi, address: this.contract, functionName: 'birthOf', args: [BigInt(action.dna)],
      })
      if (!token) return
      if (!isAddressEqual(guest, bornTo)) throw new ChainFault('already-etched')
      blockNumber = BigInt(block)
    } else {
      const [, floor, block] = await rpc.readContract({
        abi, address: this.contract, functionName: 'bestDive', args: [guest],
      })
      if (floor < action.floor) return
      if (floor > action.floor) throw new ChainFault('not-deeper')
      blockNumber = block
    }
    const block = await rpc.getBlock({ blockNumber, includeTransactions: true })
    for (const tx of block.transactions) {
      if (!tx.to || !isAddressEqual(tx.to, this.contract) || !this.kub.account ||
        !isAddressEqual(tx.from, this.kub.account.address)) continue
      const call = decodeFunctionData({ abi, data: tx.input })
      const matches = action.kind === 'etch'
        ? call.functionName === 'etch' && isAddressEqual(call.args[0], guest) &&
          call.args[1] === BigInt(action.dna) && call.args[4] === test
        : call.functionName === 'record' && isAddressEqual(call.args[0], guest) && call.args[1] === action.floor
      if (!matches) continue
      const receipt = await rpc.getTransactionReceipt({ hash: tx.hash })
      if (receipt.status === 'success') return receipt
    }
    throw new ChainFault(action.kind === 'etch' ? 'already-etched' : 'not-deeper')
  }

  private async send(action: Action, guest: Address, test: boolean): Promise<Confirmation> {
    if (!isAction(action)) throw new ChainFault('invalid')
    await this.kub.guard()
    if (!this.kub.account || !isAddressEqual(this.kub.account.address, await this.minter())) throw new ChainFault('no-signer')
    let data: Hex
    if (action.kind === 'etch') {
      // The server derives stats and the bilingual name. There are no fields for player-entered text or stats.
      const dna = unpackDNA(action.dna)
      const name = nameOf(dna, action.reroll)
      data = encodeFunctionData({
        abi, functionName: 'etch', args: [guest, BigInt(action.dna), name.en, name.th, test],
      })
    } else {
      data = encodeFunctionData({ abi, functionName: 'record', args: [guest, action.floor] })
    }
    const receipt = await this.kub.submit({
      data, to: this.contract, existing: () => this.existing(action, guest, test),
    })
    const result: Confirmation = {
      hash: receipt.transactionHash, block: Number(receipt.blockNumber), blockHash: receipt.blockHash,
      url: txLink(receipt.transactionHash), cached: false,
    }
    if (action.kind === 'etch') {
      const [owner, tokenId, atBlock] = await this.kub.rpc.readContract({
        abi, address: this.contract, functionName: 'birthOf', args: [BigInt(action.dna)],
      })
      if (!tokenId || atBlock !== result.block || !isAddressEqual(owner, guest)) throw new ChainFault('pending')
      result.tokenId = tokenId
    } else result.floor = action.floor
    return result
  }

  async relay(request: unknown): Promise<ChainJob> {
    const signed = await verifyIntent(request, this.contract)
    if (!signed) return { status: 'rejected', reason: 'invalid' }
    try {
      return { status: 'confirmed', receipt: await this.send(signed.action, signed.guest, false) }
    } catch (error) {
      const reason = error instanceof ChainFault ? error.message : 'rpc'
      return {
        status: ['already-etched', 'not-deeper', 'invalid', 'reverted'].includes(reason) ? 'rejected' : 'retry',
        reason,
      }
    }
  }

  /** CLI-only flag. No HTTP argument can select it. The test NFT is owned by the signer. */
  async smoke(dna: DNA) {
    if (!this.kub.account) throw new ChainFault('no-signer')
    return this.send({ kind: 'etch', dna: packDNA(dna), reroll: 0 }, this.kub.account.address, true)
  }
}
