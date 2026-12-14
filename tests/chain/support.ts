import { assertCopy } from '../../scripts/writing.ts'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { abi, type Hall } from '../../server/chain/hall.ts'
import { makeChainApi } from '../../server/chain/index.ts'
import { packDNA, sigil } from '../../src/chain/codec.ts'
import { nameOf, type DNA } from '../../src/core/dna.ts'

export function memoryStore() {
  const slots = new Map<string, string>()
  return {
    getItem: (key: string) => slots.get(key) ?? null,
    setItem: (key: string, value: string) => { slots.set(key, value) },
  }
}

export async function gateway(source: Hall | ReturnType<typeof makeChainApi>) {
  const api = typeof source === 'function' ? source : makeChainApi(() => source)
  const server = createServer(api).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const request: typeof fetch = (path, init) => {
    const headers = new Headers(init?.headers)
    // Node's fetch omits the browser Origin on POST. Preserve explicit test overrides.
    if (init?.method === 'POST' && !headers.has('origin')) headers.set('origin', origin)
    return fetch(origin + String(path), { ...init, headers })
  }
  const stop = () => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })
  return { request, stop }
}

export async function checkMetadata(hall: Hall, id: number, dna: DNA, reroll = 0) {
  const uri = await hall.kub.rpc.readContract({ abi, address: hall.contract, functionName: 'tokenURI', args: [BigInt(id)] })
  assert.match(uri, /^data:application\/json;base64,/)
  const info = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
  assert.equal(info.dna, packDNA(dna))
  assert.deepEqual(info.alloy, dna.alloy)
  assert.equal(info.version, dna.version)
  assert.equal(info.grade, dna.grade)
  assert.equal(info.form, dna.form)
  assert.equal(info.seed, dna.seed)
  assert.equal(info.name, nameOf(dna, reroll).en)
  assert.equal(info.name_th, nameOf(dna, reroll).th)
  assert.match(info.image, /^data:image\/svg\+xml;base64,/)
  const svg = Buffer.from(info.image.split(',')[1], 'base64').toString('utf8')
  assert.equal(svg, sigil(dna))
  assertCopy('contracts/HallOfEchoes.sol.token'+id+'.svg', svg)
  assertCopy('contracts/HallOfEchoes.sol.token'+id+'.json', JSON.stringify({...info, image:undefined},null,2))
  return info
}
