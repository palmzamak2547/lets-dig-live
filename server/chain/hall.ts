import {
  BaseError, ContractFunctionRevertedError, decodeFunctionData, encodeFunctionData, isAddress, isAddressEqual,
  parseAbi, recoverMessageAddress,
  type Address, type Hex, type TransactionReceipt,
} from 'viem'
import { nameOf, type DNA } from '../../src/core/dna.ts'
import { alloyKey, packDNA, unpackDNA } from '../../src/chain/codec.ts'
import {
  address, blockLink, intent, isAction, MAX_CHECKS, PAGE_SIZE, tokenLink, txLink,
  type Action, type ChainJob, type Checked, type Confirmation, type HallPage, type NetworkState, type SignedAction,
} from '../../src/chain/protocol.ts'
import { ChainFault, Kub } from './kub.ts'

export const abi = parseAbi([
  'function minter() view returns (address)',
  'function etch(address guest, uint104 dna, string en, string th, bool test) returns (uint256 id)',
  'function record(address guest, uint32 floor)',
  'function birthOf(uint104) view returns (address guest, uint48 tokenId, uint48 atBlock)',
  'function bestDive(address) view returns (address guest, uint32 floor, uint64 atBlock)',
  'function page(uint256 offset, uint256 size) view returns (uint256 totalPicks, uint256 totalDives, (uint256 tokenId, address holder, uint104 dna, uint48 atBlock, string en, string th)[] picks, (address guest, uint32 floor, uint64 atBlock)[] dives)',
  'function discover(address guest, uint104 dna)',
  'function firstOf(uint64 key) view returns (address guest, uint104 dna, uint48 atBlock)',
  'function land(address guest, bytes16 id, int8 x, uint8 y, uint8 floor, bool lost, uint16 rare)',
  'function markerOf(address guest, bytes16 id) view returns ((address guest, uint48 atBlock, int8 x, uint8 y, uint8 floor, uint8 granted, bool lost, bool best) marker)',
  'function supply() view returns (uint256 day, uint16 cap, uint16 remaining)',
  'function trail(uint256 offset, uint256 size) view returns (uint256 totalFirsts, uint256 totalMarkers, (address guest, uint104 dna, uint48 atBlock)[] firsts, (address guest, uint48 atBlock, int8 x, uint8 y, uint8 floor, uint8 granted, bool lost, bool best)[] endings)',
  'function releaseInfo(uint256 tokenId) view returns (address guest, address holder, address to, uint48 atBlock)',
  'function release(address guest, uint256 tokenId, address to, bytes signature)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
])

export async function verifyIntent(request: unknown, contract: Address): Promise<SignedAction | undefined> {
  if (!request || typeof request !== 'object' || Object.keys(request).length !== 4) return
  const { action, contract: target, guest, signature } = request as SignedAction
  if (!isAction(action) || !address(target) || !isAddressEqual(target, contract) ||
    !address(guest) || typeof signature !== 'string' || !/^0x[\da-f]{130}$/i.test(signature)) return
  if (action.kind === 'move' && !isAddress(action.to, { strict: true })) return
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

  private async snapshot(index: number, blockNumber: bigint, head: bigint): Promise<HallPage> {
    const args = [BigInt(index) * BigInt(PAGE_SIZE), BigInt(PAGE_SIZE)] as const
    const call = { abi, address: this.contract, args, blockNumber }
    const [[picks, dives, entries, rows], [totalFirsts, totalMarkers, firsts, markers], [day, cap, remaining]] =
      await Promise.all([
        this.kub.rpc.readContract({ ...call, functionName: 'page' }),
        this.kub.rpc.readContract({ ...call, functionName: 'trail' }),
        // Page contents are pinned while browsing. Availability always follows the current chain head.
        this.kub.rpc.readContract({ abi, address: this.contract, functionName: 'supply', blockNumber: head }),
      ])
    const count = Math.max(Number(picks), Number(dives), Number(totalFirsts), Number(totalMarkers))
    const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
    if (index >= pages) return this.snapshot(pages - 1, blockNumber, head)
    return {
      page: index, pages, block: Number(blockNumber), cached: false, readAt: Date.now(),
      totalPicks: Number(picks), totalDives: Number(dives),
      totalFirsts: Number(totalFirsts), totalMarkers: Number(totalMarkers),
      supply: { day: Number(day), cap, remaining },
      picks: entries.map(item => ({
        tokenId: Number(item.tokenId), owner: item.holder, dna: unpackDNA(item.dna),
        name: { en: item.en, th: item.th }, block: item.atBlock, url: tokenLink(this.contract, Number(item.tokenId)),
      })),
      dives: rows.map(item => ({
        owner: item.guest, floor: item.floor, block: Number(item.atBlock), url: blockLink(Number(item.atBlock)),
      })),
      firsts: firsts.map(row => ({
        owner: row.guest, dna: unpackDNA(row.dna), block: row.atBlock, url: blockLink(row.atBlock),
      })),
      markers: markers.map(row => ({
        owner: row.guest, floor: row.floor, x: row.x, y: row.y, lost: row.lost, granted: row.granted,
        block: row.atBlock, url: blockLink(row.atBlock),
      })),
    }
  }

  async read(page: number, check: readonly number[] = [], anchor = 0, inspect: readonly string[] = []): Promise<NetworkState> {
    await this.kub.guard()
    const rpc = this.kub.rpc
    const head = await rpc.getBlockNumber()
    const at = page && anchor > 0 && BigInt(anchor) <= head ? BigInt(anchor) : head
    const account = this.kub.account
    const [hall, minter, balance, blocks] = await Promise.all([
      this.snapshot(page, at, head),
      this.minter(),
      account ? rpc.getBalance({ address: account.address }) : 0n,
      Promise.all([...new Set(check)].filter(n => n > 0 && BigInt(n) <= head).slice(0, MAX_CHECKS).map(async n => {
        const { hash } = await rpc.getBlock({ blockNumber: BigInt(n) })
        return [n, hash] as const
      })),
    ])
    const canonical = Object.fromEntries(blocks)
    const checked: Record<string, Checked | null> = {}
    // Rehydrate offline confirmations from real receipts and contract state, including depleted grants.
    // A failed historical lookup leaves only that cache entry stale.
    await Promise.allSettled([...new Set(inspect)].slice(0, MAX_CHECKS).map(async hash => {
      checked[hash] = await this.inspect(hash as Hex, minter, canonical, head)
    }))
    const info = { contract: this.contract, hall, canonical, checked }
    if (!account || !isAddressEqual(account.address, minter)) return { ...info, status: 'disabled', reason: 'no-signer' }
    const reason = this.kub.readOnly(balance)
    if (reason) return { ...info, status: 'disabled', reason }
    return { ...info, status: 'online' }
  }

  private async inspect(hash: Hex, minter: Address, canonical: Record<string, string>, head: bigint): Promise<Checked | null> {
    const rpc = this.kub.rpc
    const [tx, receipt] = await Promise.all([
      rpc.getTransaction({ hash }), rpc.getTransactionReceipt({ hash }),
    ])
    if (!tx.to || !isAddressEqual(tx.to, this.contract) || !isAddressEqual(tx.from, minter) ||
      receipt.status !== 'success') return null
    if (receipt.blockHash !== canonical[Number(receipt.blockNumber)] || tx.blockHash !== receipt.blockHash ||
      head < receipt.blockNumber + (this.kub.local ? 0n : 1n)) throw new ChainFault('pending')
    const call = decodeFunctionData({ abi, data: tx.input })
    switch (call.functionName) {
      case 'etch': {
        const [guest, bits, , , hidden] = call.args
        if (hidden) return null
        const dna = packDNA(unpackDNA(bits))
        return { guest, dna, receipt: await this.details({ kind: 'etch', dna, reroll: 0 }, guest, receipt) }
      }
      case 'record': {
        const [guest, floor] = call.args
        return { guest, receipt: await this.details({ kind: 'dive', floor, assisted: false }, guest, receipt) }
      }
      case 'discover': {
        const [guest, bits] = call.args
        const dna = packDNA(unpackDNA(bits))
        return { guest, receipt: await this.details({ kind: 'discover', dna, assisted: false }, guest, receipt) }
      }
      case 'land': {
        const [guest, id, x, y, floor, lost, rare] = call.args
        const landing = { id: id.slice(2), x, y, floor, lost, rare, assisted: false } as const
        return { guest, landing, receipt: await this.details({ kind: 'land', ...landing }, guest, receipt) }
      }
      case 'release': {
        const [guest, token, to] = call.args
        return { guest, receipt: await this.details({ kind: 'move', tokenId: Number(token), to }, guest, receipt) }
      }
      default: return null
    }
  }

  private first(dna: string) {
    return this.kub.rpc.readContract({
      abi, address: this.contract, functionName: 'firstOf', args: [BigInt(alloyKey(unpackDNA(dna)))],
    })
  }

  private marker(guest: Address, id: string) {
    return this.kub.rpc.readContract({
      abi, address: this.contract, functionName: 'markerOf', args: [guest, ('0x' + id) as Hex],
    })
  }

  private releaseInfo(tokenId: number) {
    return this.kub.rpc.readContract({
      abi, address: this.contract, functionName: 'releaseInfo', args: [BigInt(tokenId)],
    })
  }

  /** Recover a receipt using the single canonical block stored by the contract, never a log range. */
  private async existing(action: Action, guest: Address, test: boolean, data: Hex): Promise<TransactionReceipt | undefined> {
    const rpc = this.kub.rpc
    let blockNumber: bigint
    let originalDNA: bigint | undefined
    switch (action.kind) {
      case 'etch': {
        const [bornTo, token, block] = await rpc.readContract({
          abi, address: this.contract, functionName: 'birthOf', args: [BigInt(action.dna)],
        })
        if (!token) return
        if (!isAddressEqual(guest, bornTo)) throw new ChainFault('already-etched')
        blockNumber = BigInt(block)
        break
      }
      case 'dive': {
        const [, floor, block] = await rpc.readContract({
          abi, address: this.contract, functionName: 'bestDive', args: [guest],
        })
        if (floor < action.floor) return
        if (floor > action.floor) throw new ChainFault('not-deeper')
        blockNumber = block
        break
      }
      case 'discover': {
        const [who, dna, block] = await this.first(action.dna)
        if (!block) return
        if (!isAddressEqual(guest, who)) throw new ChainFault('already-discovered')
        originalDNA = dna
        blockNumber = BigInt(block)
        break
      }
      case 'land': {
        const marker = await this.marker(guest, action.id)
        if (!marker.atBlock) return
        blockNumber = BigInt(marker.atBlock)
        break
      }
      case 'move': {
        const [[who, holder, to, block], [, tokenId]] = await Promise.all([
          this.releaseInfo(action.tokenId),
          rpc.readContract({ abi, address: this.contract, functionName: 'birthOf', args: [BigInt(action.dna)] }),
        ])
        if (!isAddressEqual(who, guest) || tokenId !== action.tokenId) throw new ChainFault('not-owner')
        if (!block) {
          if (!isAddressEqual(holder, guest)) throw new ChainFault('not-owner')
          // A non-receiver contract cannot accept an ERC-721. A definite revert is a fresh
          // decision for the player. An unknown RPC outcome must retain the original proof.
          const call = decodeFunctionData({ abi, data })
          if (call.functionName !== 'release') throw new ChainFault('invalid')
          try {
            await rpc.simulateContract({
              abi, address: this.contract, functionName: 'release', args: call.args, account: this.kub.account!.address,
            })
          } catch (error) {
            if (error instanceof BaseError && error.walk(e => e instanceof ContractFunctionRevertedError)) {
              throw new ChainFault('recipient-rejected')
            }
            throw error
          }
          return
        }
        if (!isAddressEqual(to, action.to)) throw new ChainFault('already-moved')
        blockNumber = BigInt(block)
        break
      }
    }
    const block = await rpc.getBlock({ blockNumber, includeTransactions: true })
    for (const tx of block.transactions) {
      if (!tx.to || !isAddressEqual(tx.to, this.contract) || !this.kub.account ||
        !isAddressEqual(tx.from, this.kub.account.address)) continue
      let call
      try { call = decodeFunctionData({ abi, data: tx.input }) } catch { continue }
      let matches = tx.input === data
      // Name rerolls, representative DNA and alternative valid signatures are immaterial to identity.
      // For landings, require the entire original input including the amount requested before capping.
      if (action.kind === 'etch') {
        matches = call.functionName === 'etch' && isAddressEqual(call.args[0], guest) &&
          call.args[1] === BigInt(action.dna) && call.args[4] === test
      } else if (action.kind === 'discover') {
        matches = call.functionName === 'discover' && isAddressEqual(call.args[0], guest) && call.args[1] === originalDNA
      } else if (action.kind === 'move') {
        matches = call.functionName === 'release' && isAddressEqual(call.args[0], guest) &&
          call.args[1] === BigInt(action.tokenId) && isAddressEqual(call.args[2], action.to)
      }
      if (!matches) continue
      const receipt = await rpc.getTransactionReceipt({ hash: tx.hash })
      if (receipt.status === 'success') return receipt
    }
    if (action.kind === 'land') throw new ChainFault('ending-conflict')
    if (action.kind === 'etch') throw new ChainFault('already-etched')
    if (action.kind === 'dive') throw new ChainFault('not-deeper')
    throw new ChainFault('pending')
  }

  private async send(action: Action, guest: Address, test: boolean, signature?: Hex): Promise<Confirmation> {
    if (!isAction(action)) throw new ChainFault('invalid')
    await this.kub.guard()
    if (!this.kub.account || !isAddressEqual(this.kub.account.address, await this.minter())) throw new ChainFault('no-signer')
    let data: Hex
    switch (action.kind) {
      case 'etch': {
        // Only the server-generated bilingual name is accepted.
        const name = nameOf(unpackDNA(action.dna), action.reroll)
        data = encodeFunctionData({
          abi, functionName: 'etch', args: [guest, BigInt(action.dna), name.en, name.th, test],
        })
        break
      }
      case 'dive':
        data = encodeFunctionData({ abi, functionName: 'record', args: [guest, action.floor] })
        break
      case 'discover':
        data = encodeFunctionData({ abi, functionName: 'discover', args: [guest, BigInt(action.dna)] })
        break
      case 'land':
        data = encodeFunctionData({
          abi, functionName: 'land',
          args: [guest, ('0x' + action.id) as Hex, action.x, action.y, action.floor, action.lost, action.rare],
        })
        break
      case 'move':
        if (!signature) throw new ChainFault('invalid')
        data = encodeFunctionData({
          abi, functionName: 'release', args: [guest, BigInt(action.tokenId), action.to, signature],
        })
        break
    }
    const receipt = await this.kub.submit({
      data, to: this.contract, existing: () => this.existing(action, guest, test, data),
    })
    return this.details(action, guest, receipt)
  }

  private async details(
    action: Action | Omit<Extract<Action, { kind: 'move' }>, 'dna'>, guest: Address, receipt: TransactionReceipt,
  ): Promise<Confirmation> {
    const result: Confirmation = {
      hash: receipt.transactionHash, block: Number(receipt.blockNumber), blockHash: receipt.blockHash,
      url: txLink(receipt.transactionHash), cached: false,
    }
    switch (action.kind) {
      case 'etch': {
        const [owner, tokenId, atBlock] = await this.kub.rpc.readContract({
          abi, address: this.contract, functionName: 'birthOf', args: [BigInt(action.dna)],
        })
        if (!tokenId || atBlock !== result.block || !isAddressEqual(owner, guest)) throw new ChainFault('pending')
        result.tokenId = tokenId
        break
      }
      case 'dive':
        result.floor = action.floor
        break
      case 'discover': {
        const [owner, , atBlock] = await this.first(action.dna)
        if (!isAddressEqual(owner, guest) || atBlock !== result.block) throw new ChainFault('pending')
        result.alloy = alloyKey(unpackDNA(action.dna))
        break
      }
      case 'land': {
        const marker = await this.marker(guest, action.id)
        if (marker.atBlock !== result.block || !isAddressEqual(marker.guest, guest) || marker.x !== action.x ||
          marker.y !== action.y || marker.floor !== action.floor || marker.lost !== action.lost ||
          marker.granted > action.rare) throw new ChainFault('pending')
        result.floor = action.floor
        result.id = action.id
        result.granted = marker.granted
        result.best = marker.best
        break
      }
      case 'move': {
        const [who, , to, atBlock] = await this.releaseInfo(action.tokenId)
        if (atBlock !== result.block || !isAddressEqual(who, guest) || !isAddressEqual(to, action.to)) {
          throw new ChainFault('pending')
        }
        result.tokenId = action.tokenId
        result.to = to
        break
      }
    }
    return result
  }

  async relay(request: unknown): Promise<ChainJob> {
    const signed = await verifyIntent(request, this.contract)
    if (!signed) return { status: 'rejected', reason: 'invalid' }
    try {
      return { status: 'confirmed', receipt: await this.send(signed.action, signed.guest, false, signed.signature) }
    } catch (error) {
      const reason = error instanceof ChainFault ? error.message : 'rpc'
      const rejected = ['already-etched', 'not-deeper', 'already-discovered', 'ending-conflict', 'already-moved',
        'not-owner', 'invalid', 'reverted', 'recipient-rejected']
      return { status: rejected.includes(reason) ? 'rejected' : 'retry', reason }
    }
  }

  /** CLI-only flag. No HTTP argument can select it. The test NFT is owned by the signer. */
  async smoke(dna: DNA) {
    if (!this.kub.account) throw new ChainFault('no-signer')
    return this.send({ kind: 'etch', dna: packDNA(dna), reroll: 0 }, this.kub.account.address, true)
  }
}
