import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  encodeFunctionData, formatEther, parseEventLogs, toFunctionSelector, toHex, zeroAddress, zeroHash,
  type Address, type Hex,
} from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { compileDuet, renderDuet } from '../../scripts/chain/duet-compile.ts'
import { duetAbi, duetBytecode, duetRuntime } from '../../src/chain/duet-artifact.ts'
import { mainRecording } from '../../src/chain/main-song.ts'
import { keys, phrase } from '../../src/chain/song.ts'
import { localChain } from './anvil.ts'

test('DigDuet artifact matches the pinned Istanbul build', () => {
  const output = compileDuet()
  assert.equal(output.bytecode, duetBytecode)
  assert.equal(output.runtime, duetRuntime)
  assert.deepEqual(output.abi, duetAbi)
  assert.equal(renderDuet(output), readFileSync('src/chain/duet-artifact.ts', 'utf8').replace(/\r\n/g, '\n'))
})

const digest = mainRecording.digest as Hex
const notesFor = (digest: Hex) => Number(phrase({ ...mainRecording, digest }).map(n => keys.indexOf(n) + 1).join(''))
const height = BigInt(mainRecording.block)
const slot = BigInt(mainRecording.solana!.slot)
function song(block = height, solana = slot, flow = true, hash = digest, notes = notesFor(hash)) {
  return encodeFunctionData({ abi: duetAbi, functionName: 'engrave', args: [block, solana, flow, hash, notes] })
}

test('DigDuet on isolated Istanbul Anvil', async t => {
  const local = await localChain({ height: 40_000_000, hardfork: 'istanbul' })
  t.after(local.stop)
  const { account, client, changeChainId } = local
  const friend = privateKeyToAccount(generatePrivateKey())
  await local.test.setBalance({ address: friend.address, value: 10n ** 18n })
  const gasPrice = await client.getGasPrice()

  const send = async (data: Hex, to?: Address, payer = account) => {
    const gas = await client.estimateGas({ account: payer.address, data, to, gasPrice })
    const nonce = await client.getTransactionCount({ address: payer.address })
    const serializedTransaction = await payer.signTransaction({
      chainId: 96, nonce, to, data, gasPrice, gas, type: 'legacy',
    })
    const hash = await client.sendRawTransaction({ serializedTransaction })
    // Anvil may return the transaction hash before its auto-mined receipt is indexed.
    const receipt = await client.waitForTransactionReceipt({ hash, pollingInterval: 25, timeout: 5000 })
    assert.equal(receipt.status, 'success')
    return receipt
  }
  const rejected = (reason: string) => new RegExp(toFunctionSelector(reason + '()'), 'i')

  await assert.rejects(client.call({ data: duetBytecode }), rejected('WrongChain'))
  await changeChainId(96)
  await assert.rejects(client.call({ account: account.address, data: duetBytecode, value: 1n }), /reverted/i)
  const deployment = await send(duetBytecode)
  const address = deployment.contractAddress
  assert.ok(address)
  assert.equal(await client.getCode({ address }), duetRuntime)
  const call = (data: Hex, from = account.address, value = 0n) => client.call({ account: from, to: address, data, value })
  const duet = (hash = digest) => client.readContract({ address, abi: duetAbi, functionName: 'duets', args: [hash] })
  const has = (miner: Address, hash = digest) => client.readContract({
    address, abi: duetAbi, functionName: 'hasEngraved', args: [miner, hash],
  })

  await t.test('rejects a chain switch, value, bad coordinates, empty digest and wrong notes', async () => {
    await changeChainId(25925)
    try { await assert.rejects(call(song()), rejected('WrongChain')) }
    finally { await changeChainId(96) }
    await assert.rejects(call('0x', account.address, 1n), /reverted/i)
    await assert.rejects(call(song(), account.address, 1n), /reverted/i)
    const head = await client.getBlockNumber()
    for (const data of [
      song(0n), song(9_999_999n), song(head), song(head + 1n),
      song(height, 1n), song(height, 100_000_000_000n), song(height, slot, true, zeroHash),
    ]) await assert.rejects(call(data), rejected('InvalidSong'))
    await assert.rejects(call(song(height, slot, true, digest, 2412)), rejected('WrongNotes'))
    assert.deepEqual(await duet(), [zeroAddress, 0n])
    assert.equal(await has(zeroAddress), false)
    assert.equal(await has(account.address), false)
  })

  await t.test('all 108 playable phrases agree with the browser, including high bytes', async () => {
    const seen = new Set<number>()
    for (let index = 0; index < 108; index++) {
      const bytes = [index % 4, (index / 4 | 0) % 3, (index / 12 | 0) % 3, (index / 36 | 0) % 3]
      const hash = toHex(Uint8Array.from([...bytes.map(n => 255 - n), ...new Uint8Array(28)]))
      seen.add(notesFor(hash))
      await call(song(10_000_000n, 0n, false, hash))
    }
    assert.equal(seen.size, 108)
  })

  await t.test('two wallets can sign the same public replay once each', async () => {
    const first = await send(song(), address)
    const [entry] = parseEventLogs({ abi: duetAbi, logs: first.logs, eventName: 'Engraved' })
    assert.deepEqual(entry.args, { miner: account.address, digest, height, slot, flow: true, notes: 2413 })
    assert.deepEqual(await duet(), [account.address, 1n])
    assert.equal(await has(account.address), true)
    assert.equal(await has(friend.address), false)
    await assert.rejects(call(song(height, 0n, false)), rejected('AlreadyEngraved'))
    const second = await send(song(), address, friend)
    assert.deepEqual(await duet(), [account.address, 2n])
    assert.equal(await has(friend.address), true)
    await assert.rejects(call(song(), friend.address), rejected('AlreadyEngraved'))
    await assert.rejects(call(song()), rejected('AlreadyEngraved'))
    const other = toHex(1n, { size: 32 })
    await send(song(height, 0n, false, other), address, friend)
    assert.deepEqual(await duet(other), [friend.address, 1n])
    assert.equal(await has(account.address, other), false)
    assert.deepEqual(await duet(), [account.address, 2n])
    assert.equal(await client.getBalance({ address }), 0n)
    t.diagnostic('Gas for deployment, first and second miner ' +
      [deployment, first, second].map(tx => tx.gasUsed).join(', ') +
      '. Local deployment and first miner cost ' + formatEther((deployment.gasUsed + first.gasUsed) * gasPrice))
  })
})
