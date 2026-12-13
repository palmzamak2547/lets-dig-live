import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { posix } from 'node:path'
import type { Abi, Hex } from 'viem'

const load = createRequire(import.meta.url)
const solc = load('solc') as { compile(input: string): string; version(): string }

export const compiler = 'v0.8.28+commit.7893614a'
type Output = {
  contracts: Record<string, Record<string, { abi: Abi; evm: { bytecode: { object: string } } }>>
  errors?: { severity: string; formattedMessage: string }[]
}
type Artifact = { input: string; name: 'Probe' | 'HallOfEchoes'; bytecode: Hex; abi: Abi }
const previous = new Map<string, Artifact>()

/** Preserve a single exact Standard JSON input for local builds and KUBScan. */
export function compile(name: 'Probe' | 'HallOfEchoes') {
  if (!solc.version().startsWith(compiler.slice(1))) throw new Error('Run npm ci for the pinned solc build')
  const sources: Record<string, { content: string }> = {}
  function collect(key: string) {
    if (Object.hasOwn(sources, key)) return
    if (!/^(?:contracts|@openzeppelin\/contracts)\/[\w/-]+\.sol$/.test(key)) throw new Error('Unexpected import')
    const content = readFileSync(key.startsWith('@') ? load.resolve(key) : key, 'utf8').replace(/\r\n/g, '\n')
    sources[key] = { content }
    for (const match of content.matchAll(/^\s*import\s+(?:[^;]*?\s+from\s+)?["']([^"']+)["']\s*;/gm)) {
      const dep = match[1]
      collect(dep.startsWith('.') ? posix.join(posix.dirname(key), dep) : dep)
    }
  }
  const root = 'contracts/' + name + '.sol'
  collect(root)
  const input = JSON.stringify({
    language: 'Solidity',
    sources,
    settings: {
      evmVersion: 'paris',
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
    },
  })
  const cached = previous.get(name)
  if (cached?.input === input) return cached
  const result = JSON.parse(solc.compile(input)) as Output
  const errors = result.errors?.filter(e => e.severity === 'error') ?? []
  if (errors.length) throw new Error(errors.map(e => e.formattedMessage).join('\n'))
  const output = result.contracts[root][name]
  const artifact = { input, name, bytecode: ('0x' + output.evm.bytecode.object) as Hex, abi: output.abi }
  previous.set(name, artifact)
  return artifact
}
