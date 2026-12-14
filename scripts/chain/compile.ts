import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { posix } from 'node:path'
import type { Abi, Hex } from 'viem'

const load = createRequire(import.meta.url)
type Solc = { compile(input: string): string; version(): string }

export const compiler = 'v0.8.28+commit.7893614a'
type Output = {
  contracts: Record<string, Record<string, { abi: Abi; evm: { bytecode: { object: string } } }>>
  errors?: { severity: string; formattedMessage: string }[]
}
type Artifact = { input: string; name: 'Probe' | 'HallOfEchoes'; bytecode: Hex; abi: Abi }
const previous = new Map<string, Artifact>()
const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex')
let binary: string | undefined

/** Only for Anvil. Sharing across processes avoids starting solc's WASM runtime
 * for each browser lap. A corrupt or missing entry must change only the cost. */
function fixture(name: Artifact['name'], input: string, build: () => Artifact): Artifact {
  binary ??= digest(readFileSync(load.resolve('solc/soljson.js')))
  const key = digest(JSON.stringify([compiler, binary, name, input]))
  const dir = 'work/live/speed'
  const file = dir + '/solc-' + name + '.json'
  const read = () => {
    try {
      const { hash, abi, bytecode } = JSON.parse(readFileSync(file, 'utf8'))
      if (Array.isArray(abi) && typeof bytecode === 'string' && /^0x(?:[\da-f]{2})+$/.test(bytecode)
        && hash === digest(JSON.stringify([key, abi, bytecode]))) return { input, name, bytecode: bytecode as Hex, abi }
    } catch { /* Cold cache. */ }
  }
  const hit = read()
  if (hit) return hit
  const lock = file + '.lock'
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(lock, String(process.pid), { flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') return build()
    const wait = new Int32Array(new SharedArrayBuffer(4))
    for (let retry = 0; retry < 80; retry++) {
      const ready = read()
      if (ready) return ready
      try { process.kill(Number(readFileSync(lock, 'utf8')), 0) } catch { break }
      Atomics.wait(wait, 0, 0, 100)
    }
    return read() ?? build()
  }
  const temp = file + '.' + process.pid + '.tmp'
  try {
    const result = read() ?? build()
    const { abi, bytecode } = result
    const hash = digest(JSON.stringify([key, abi, bytecode]))
    try {
      writeFileSync(temp, JSON.stringify({ hash, abi, bytecode }))
      renameSync(temp, file)
    } catch { try { unlinkSync(temp) } catch { /* No temporary entry. */ } }
    return result
  } finally { try { unlinkSync(lock) } catch { /* Never block a build on an unavailable cache. */ } }
}

/** Preserve a single exact Standard JSON input for local builds and KUBScan. */
export function compile(name: Artifact['name'], isolated = process.env.NODE_TEST_CONTEXT === 'child-v8') {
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
  const build = (): Artifact => {
    const solc = load('solc') as Solc
    if (!solc.version().startsWith(compiler.slice(1))) throw new Error('Run npm ci for the pinned solc build')
    const result = JSON.parse(solc.compile(input)) as Output
    const errors = result.errors?.filter(e => e.severity === 'error') ?? []
    if (errors.length) throw new Error(errors.map(e => e.formattedMessage).join('\n'))
    const output = result.contracts[root][name]
    return { input, name, bytecode: ('0x' + output.evm.bytecode.object) as Hex, abi: output.abi }
  }
  if (!isolated) return build()
  const cached = previous.get(name)
  if (cached?.input === input) return cached
  const artifact = fixture(name, input, build)
  previous.set(name, artifact)
  return artifact
}
