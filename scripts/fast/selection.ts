import { createHash } from 'node:crypto'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import ts from 'typescript'

export const slash = (path: string) => path.replaceAll('\\', '/')
export const files = (pattern: string) => globSync(pattern).map(slash).sort()
const script = /\.(?:[cm]?[tj]sx?)$/
export const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')

/** Walk imports in both directions by building the closure of each test.
 * Include lazy imports, re-exports, and files read at runtime outside the module graph. */
export function dependencies(read: (file: string) => string | undefined) {
  const graph = new Map<string, string[]>()
  function links(path: string) {
    if (graph.has(path)) return graph.get(path)!
    const text = script.test(path) && read(path)
    const paths: string[] = []
    if (text) {
      for (const { fileName } of ts.preProcessFile(text, true, true).importedFiles) {
        if (!fileName.startsWith('.')) continue
        const target = slash(relative('.', resolve(dirname(path), fileName)))
        if (!target.startsWith('..')) paths.push(target)
      }
    }
    graph.set(path, paths)
    return paths
  }
  return (entry: string) => {
    const closure = new Set<string>()
    function visit(file: string) {
      if (closure.has(file)) return
      closure.add(file)
      for (const child of links(file)) visit(child)
    }
    visit(entry)
    return closure
  }
}

export function testInputs() {
  const closure = dependencies(file => existsSync(file) ? readFileSync(file, 'utf8') : undefined)
  const specs = new Map<string, Set<string>>()
  const addFiles = (set: Set<string>, pattern: string) => {
    for (const file of files(pattern)) set.add(file)
  }
  for (const test of files('tests/**/*.test.ts')) {
    const set = closure(test)
    set.add('package-lock.json')
    set.add('tsconfig.json')
    if (test === 'tests/dependencies.test.ts') set.add('package.json')
    if (test.startsWith('tests/edge')) set.add('server/edge/schema.sql')
    if (test.startsWith('tests/edge-etch')) addFiles(set,'contracts/*.sol')
    if (test.startsWith('tests/chain/')) addFiles(set, 'contracts/*.sol')
    if (test.startsWith('tests/animation/')) {
      addFiles(set, 'assets/**/*.glb')
      addFiles(set, 'public/models/*.glb')
      addFiles(set, 'scripts/animation/*.ts')
    }
    if (test === 'tests/environment.test.ts') addFiles(set, 'src/world/environment/*.webp')
    if (test.startsWith('tests/sound/') || test === 'tests/release.test.ts') set.add('public/audio/manifest.json')
    if (test === 'tests/bake/manifest.test.ts') addFiles(set, 'public/audio/*.*')
    specs.set(test, set)
  }
  return specs
}

export function affected(paths: Set<string>, inputs: Set<string>) {
  for (const path of paths) {
    if (inputs.has(path)) return true
    if (path.startsWith('contracts/') && [...inputs].some(p => p.startsWith('tests/chain/'))) return true
    if (path.startsWith('public/audio/') && inputs.has('tests/bake/manifest.test.ts')) return true
    if (path.startsWith('src/world/environment/') && inputs.has('tests/environment.test.ts')) return true
    if (/^(?:assets\/|public\/models\/|scripts\/animation\/)/.test(path) &&
        [...inputs].some(p => p.startsWith('tests/animation/'))) return true
  }
  return false
}

export function signatures() {
  const cache = new Map<string, string>()
  return (paths: Iterable<string>) => {
    const values = [...paths].sort().map(path => {
      if (!cache.has(path)) cache.set(path, existsSync(path) ? digest(readFileSync(path)) : 'absent')
      return [path, cache.get(path)]
    })
    return digest(JSON.stringify([process.version, process.platform, process.arch, values]))
  }
}
