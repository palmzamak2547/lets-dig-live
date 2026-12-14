import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

interface Package {
  version: string
  integrity?: string
  optional?: boolean
  os?: string[]
  cpu?: string[]
}
type Index = Record<string, Package>

export function dependencyKey(pkg: Record<string, unknown>, lock: unknown) {
  const { dependencies, optionalDependencies, devDependencies, overrides, allowScripts } = pkg
  return createHash('sha256').update(JSON.stringify([process.platform, process.arch, process.versions.modules,
    lock, dependencies, optionalDependencies, devDependencies, overrides, allowScripts])).digest('hex')
}

export function matches(lock: Index, actual: Index, exists: (path: string) => boolean = existsSync) {
  return Object.entries(lock).every(([path, required]) => {
    if (!path) return true
    const pkg = actual[path]
    if (!pkg) {
      const optionalHere = required.optional && required.os?.includes(process.platform) &&
        required.cpu?.includes(process.arch) && path.startsWith('node_modules/@foundry-rs/')
      return !!required.optional && !optionalHere
    }
    return required.version === pkg.version && required.integrity === pkg.integrity &&
      exists(join(path, 'package.json'))
  }) && Object.keys(actual).every(path => Object.hasOwn(lock, path))
}
