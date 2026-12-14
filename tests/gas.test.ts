import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { keccak256, type Address, type Hex } from 'viem'
import type { PrivateKeyAccount } from 'viem/accounts'
import { dailyCap, dayAt, resolveCharge, usage } from '../server/chain/budget.ts'
import { gasSummary, Kub } from '../server/chain/kub.ts'

const accountId = ('0x' + '1'.repeat(40)) as Address
const endOfDay = Date.parse('2026-12-15T16:59:59Z')
const one = { data: '0x01' } as const
const two = { data: '0x02' } as const

/** No keys, sockets or valid signed bytes. Only the file journal and the cost arithmetic are real. */
async function fixture(t: TestContext) {
  const root = resolve('work/verification/server')
  await mkdir(root, { recursive: true })
  const directory = await mkdtemp(join(root, 'gas-'))
  t.after(async () => {
    if (dirname(directory) === root && basename(directory).startsWith('gas-')) await rm(directory, { recursive: true, force: true })
  })
  const path = join(directory, accountId + '.json')
  const state = {
    at: endOfDay, balance: 1_000_000n, signs: 0, submitted: 0, failNext: false, reverted: false, units: 70_000n,
  }
  const blockHash = '0x' + 'b'.repeat(64)
  const receipt = (hash: Hex) => ({
    transactionHash: hash, blockNumber: 8n, blockHash, gasUsed: state.units, effectiveGasPrice: 1n,
    status: state.reverted ? 'reverted' : 'success',
  })
  const account = {
    address: accountId,
    signTransaction: async () => {
      state.signs++
      return '0x' + state.signs.toString(16).padStart(4, '0')
    },
  } as unknown as PrivateKeyAccount
  const open = (dailyCapWei: bigint) => {
    const kub = new Kub({ account, directory, dailyCapWei, endpoint: 'http://127.0.0.1:1', now: () => state.at })
    Object.assign(kub.rpc, {
      getChainId: async () => 25925,
      getBalance: async () => state.balance,
      getGasPrice: async () => 1n,
      getTransactionCount: async () => state.submitted,
      estimateGas: async () => 100_000n, // 15% plus 5,000 gas yields a 120,000 wei hold.
      getBlockNumber: async () => 9n,
      getBlock: async () => ({ hash: blockHash }),
      getTransactionReceipt: async ({ hash }: { hash: Hex }) => receipt(hash),
      sendRawTransaction: async ({ serializedTransaction }: { serializedTransaction: Hex }) => {
        const saved = JSON.parse(await readFile(path, 'utf8'))
        assert.equal(saved.pending.maxWei, '120000')
        assert.equal(saved.pending.hash, keccak256(serializedTransaction))
        state.submitted++
        return keccak256(serializedTransaction)
      },
      waitForTransactionReceipt: async ({ hash }: { hash: Hex }) => {
        if (state.failNext) {
          state.failNext = false
          throw new Error('Disconnected after submission')
        }
        return receipt(hash)
      },
    })
    return kub
  }
  const summary = (cap = 180_000n) => gasSummary(accountId, directory, cap, state.at)
  return { open, path, state, summary }
}

test('tKUB cap uses exact decimal units and both spending ledgers use Bangkok midnight', () => {
  assert.equal(dailyCap('0.200000000000000001'), 200000000000000001n)
  assert.equal(dailyCap('1'), 10n ** 18n)
  assert.equal(dailyCap('0.000000000000000001'), 1n)
  for (const malformed of ['', 'NaN', '00', '0x02', '2.50 ', ' 5', '2e3', '-1', '1.0000000000000000001']) {
    assert.equal(dailyCap(malformed), 0n)
  }
  assert.equal(dayAt(endOfDay), '2026-12-15')
  assert.equal(dayAt(endOfDay + 1000), '2026-12-16')
})

test('zero cap, undersized daily remainder and the independent half-balance floor stop a mock signer', async t => {
  const { open, state } = await fixture(t)
  for (const cap of [0n, 119_999n]) await assert.rejects(open(cap).submit(one), /daily-gas/)
  assert.equal(open(0n).readOnly(state.balance), 'daily-gas')
  state.balance = 239_999n
  await assert.rejects(open(500_000n).submit(one), /reserve/)
  assert.equal(state.signs, 0)
  assert.equal(state.submitted, 0)
})

test('a receipt replaces its durable hold and survives restart, duplicate, rollover and clock rollback', async t => {
  const { open, state, summary } = await fixture(t)
  const receipt = await open(180_000n).submit(one)
  assert.equal(summary().charged, state.units)
  assert.equal(summary().held, 0n)
  assert.equal(summary().count, 1)
  assert.equal(open(state.units).readOnly(state.balance), 'daily-gas')
  await assert.rejects(open(180_000n).submit(two), /daily-gas/)
  const prior = await open(0n).submit(one)
  assert.equal(prior.transactionHash, receipt.transactionHash)
  assert.equal(state.signs, 1)
  state.at += 1000
  assert.equal(summary().charged, 0n)
  await open(180_000n).submit(two)
  assert.equal(summary().charged, state.units)
  assert.equal(state.signs, 2)
  state.at -= 1000
  assert.equal(open(180_000n).readOnly(state.balance), 'journal')
  await assert.rejects(open(180_000n).submit(one), /journal/)
  assert.equal(state.signs, 2)
})

test('an unresolved broadcast remains held overnight and is reconciled without another signature', async t => {
  const { open, state, summary } = await fixture(t)
  state.failNext = true
  await assert.rejects(open(180_000n).submit(one), /Disconnected/)
  assert.equal(summary().held, 120_000n)
  assert.equal(summary().charged, 0n)
  state.at += 1000
  assert.equal(summary().held, 120_000n)
  await open(0n).submit(one)
  assert.equal(summary().held, 0n)
  assert.equal(summary().charged, state.units)
  assert.equal(state.signs, 1)
  assert.equal(state.submitted, 1)
})

test('reverted calls pay their actual fee and an unknown replacement retains the full reservation', async t => {
  const { open, state, summary } = await fixture(t)
  state.reverted = true
  await assert.rejects(open(180_000n).submit(one), /reverted/)
  assert.equal(summary().charged, 70_000n)
  assert.equal(summary().held, 0n)
  await assert.rejects(open(180_000n).submit(two), /daily-gas/)
  assert.equal(state.signs, 1)
  const ledger = { pending: { day: dayAt(endOfDay), maxWei: '120000' } }
  resolveCharge(ledger, endOfDay)
  assert.equal(usage(ledger, 180_000n, endOfDay).uncertain, 120_000n)
  assert.equal(usage(ledger, 180_000n, endOfDay).charged, 120_000n)
})

test('an unreadable or malformed signer journal stays read-only', async t => {
  const { open, path, state } = await fixture(t)
  for (const value of ['{', '{}', '{"version":2,"startWei":"200","settled":[]}',
    '{"version":2,"startWei":"200","settled":{},"daily":null}']) {
    await writeFile(path, value)
    assert.equal(open(500_000n).readOnly(state.balance), 'journal')
    await assert.rejects(open(500_000n).submit(one), /journal/)
  }
  assert.equal(state.signs, 0)
})
