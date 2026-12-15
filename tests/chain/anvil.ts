import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createPublicClient, createTestClient, http, parseEther } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = (socket.address() as AddressInfo).port
  socket.close()
  return port
}

export async function localChain({ height = 0, hardfork = 'paris' }: {
  height?: number; hardfork?: 'istanbul' | 'paris'
} = {}) {
  const port = await freePort()
  const arch = process.arch === 'x64' ? 'amd64' : process.arch
  const exe = process.platform === 'win32' ? 'anvil.exe' : 'anvil'
  const bundled = 'node_modules/@foundry-rs/anvil-' + process.platform + '-' + arch + '/bin/' + exe
  const processHandle = spawn(existsSync(bundled) ? bundled : exe, [
    '--host', '127.0.0.1', '--port', String(port), '--chain-id', '25925',
    '--number', String(height), '--hardfork', hardfork, '--gas-price', '30000000000',
    ...(hardfork === 'paris' ? ['--base-fee', '30000000000'] : []),
    '--gas-limit', '50000000', '--accounts', '0', '--no-cors',
  ], { stdio: 'ignore', windowsHide: true })
  const closed = new Promise<void>(resolve => processHandle.once('close', () => resolve()))
  const stop = async () => { processHandle.kill(); await closed }
  const url = 'http://127.0.0.1:' + port
  const account = privateKeyToAccount(generatePrivateKey())
  const transport = http(url, { retryCount: 0, timeout: 1200 })
  const client = createPublicClient({ transport, cacheTime: 0 })
  const test = createTestClient({ transport, mode: 'anvil' })
  try {
    await once(processHandle, 'spawn')
    for (let i = 0; i < 80 && processHandle.exitCode === null; i++) {
      if (await client.getChainId().catch(() => null) === 25925) {
        await test.setBalance({ address: account.address, value: parseEther('5') })
        // Anvil 1.7.1 requires a JSON number here, while viem 2.58 sends a hex quantity.
        const changeChainId = async (chainId: number) => {
          const result = await fetch(url, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'anvil_setChainId', params: [chainId] }),
          })
          if ((await result.json()).error || await client.getChainId() !== chainId) {
            throw new Error('Local test network did not switch')
          }
        }
        return { url, account, client, test, stop, changeChainId }
      }
      await delay(80)
    }
    throw new Error('Local Anvil did not start. Install the pinned optional platform binary or add anvil to PATH.')
  } catch (error) {
    await stop()
    throw error
  }
}
