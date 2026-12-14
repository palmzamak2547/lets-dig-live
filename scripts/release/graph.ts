import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { publicObject } from '../../server/static.ts'
import { releaseInput } from './vite.ts'

export const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')

type Entry = {
  file: string; isEntry?: boolean; imports?: string[]; dynamicImports?: string[]; css?: string[]; assets?: string[]
}
type Manifest = Record<string, Entry>

export function requireBuild(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

/** A chunk can import its entry again. Walk the Vite graph once per mode
 * and retain the distinction between the opening and later requests. */
export function reachable(manifest: Manifest, dynamic: boolean) {
  const visited = new Set<string>()
  const files = new Set<string>()
  function visit(key: string) {
    if (visited.has(key)) return
    visited.add(key)
    const row = manifest[key]
    requireBuild(row && Object.hasOwn(manifest, key), 'Missing dependency in Vite manifest')
    for (const file of [row.file, ...row.assets ?? [], ...row.css ?? []]) {
      requireBuild(typeof file === 'string' && file.startsWith('assets/') && publicObject('/' + file),
        'Expected a fingerprinted Vite asset')
      files.add(file)
    }
    for (const dependency of row.imports ?? []) visit(dependency)
    if (dynamic) for (const dependency of row.dynamicImports ?? []) visit(dependency)
  }
  requireBuild(manifest['index.html']?.isEntry && Object.values(manifest).filter(x => x.isEntry).length === 1,
    'Public Vite builds require a single index.html entry')
  visit('index.html')
  return files
}

export async function inventory(root: string, expected: Set<string>) {
  const missing = new Set(expected)
  async function walk(prefix = '') {
    for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
      const name = prefix + entry.name
      if (entry.isDirectory() && !entry.isSymbolicLink() &&
        ['assets', 'audio', 'fonts', 'models'].includes(name)) {
        await walk(name + '/')
        continue
      }
      requireBuild(entry.isFile() && !entry.isSymbolicLink() && missing.delete(name),
        'Unexpected or unreferenced file in the public build. Rebuild with npm run release.')
    }
  }
  await walk()
  requireBuild(!missing.size, 'A referenced public file is missing')
}

export async function readBuild(root: string) {
  const manifest = JSON.parse(await readFile(join(root, releaseInput), 'utf8')) as Manifest
  const candidates = reachable(manifest, true)
  await inventory(root, new Set([...candidates, 'index.html', releaseInput]))
  const html = await readFile(join(root, 'index.html'), 'utf8')
  requireBuild(html.includes('/' + manifest['index.html'].file) && !/\bdata-assets=|\bdata-stage=["']1["']/.test(html),
    'Invalid or previously packaged Vite entry point')
  const dynamic = new Set(['/audio/manifest.json', '/audio/aac.json', '/models/kubit.glb', '/models/echo-motion.glb', '/lap.mp4'])
  let resolver = false
  // Rolldown can retain a dynamic-import edge in its manifest even after
  // production flags removed the caller. Walk the actual emitted filenames,
  // including Vite's preload lists, CSS references and nested imports.
  const files = new Set<string>()
  const queue = ['index.html']
  for (const file of queue) {
    if (!/\.(?:m?js|html|css)$/.test(file)) continue
    const source = file === 'index.html' ? html : await readFile(join(root, file), 'utf8')
    for (const candidate of candidates) {
      if (files.has(candidate) || !source.includes(basename(candidate))) continue
      files.add(candidate)
      queue.push(candidate)
    }
    requireBuild(!/sourceMappingURL=|__dig\b|ELEVENLABS_API_KEY|KUB_DEPLOYER_PRIVATE_KEY|BEGIN (?:EC |RSA )?PRIVATE KEY/.test(source),
      'Unexpected diagnostics, source map or private server setting in client output')
    if (/\.css$/.test(file)) {
      requireBuild(!/url\(["']?\/(?:public\/)?fonts\//.test(source), 'Unversioned font URL in public CSS')
    }
    if (/\.m?js$/.test(file)) {
      if (source.includes('dataset.assets') || source.includes('data-assets')) resolver = true
      for (const path of dynamic) if (source.includes(path)) dynamic.delete(path)
    }
  }
  requireBuild(!dynamic.size && resolver, 'Public client must use the dynamic asset lookup')
  const entry = [...reachable(manifest, false)].filter(path => files.has(path))
  const unused = [...candidates].filter(path => !files.has(path))
  return { files, entry, html, unused }
}
