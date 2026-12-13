import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Hall } from '../../server/chain/hall.ts'
import { makeChainApi } from '../../server/chain/index.ts'

export function memoryStore() {
  const slots = new Map<string, string>()
  return {
    getItem: (key: string) => slots.get(key) ?? null,
    setItem: (key: string, value: string) => { slots.set(key, value) },
  }
}

export async function gateway(hall: Hall) {
  const server = createServer(makeChainApi(() => hall)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const request: typeof fetch = (path, init) => fetch(origin + String(path), init)
  const stop = () => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })
  return { request, stop }
}
