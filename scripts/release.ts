import { realpath, statfs, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { prepareAudio } from './codec.ts'
import { writeAssets } from './release/assets.ts'
import { compressed, totals } from './release/compression.ts'
import { digest, inventory, readBuild, requireBuild } from './release/graph.ts'
import { releaseInput } from './release/vite.ts'

const scratch = resolve('work/pass2/release')

export async function release(output = 'dist-public') {
  const started = performance.now()
  const root = await realpath(resolve(output))
  const standard = !relative(resolve('dist-public'), root)
  requireBuild(standard || (!relative(scratch, dirname(root)) && /^testing(?:-[\w-]+)?$/.test(basename(root))),
    'Package dist-public or an isolated work/pass2/release/testing build')
  const disk = await statfs(root)
  requireBuild(disk.bavail * disk.bsize > (2048 + 64) * 1024 * 1024,
    'Keep 2 GiB free plus space for the audio copies and compressed output')

  const { files, entry, html, unused } = await readBuild(root)
  const audio = await prepareAudio(output, 'work/pass2/ears/aac')
  const urls = await writeAssets(root, html, files)
  for (const name of unused) await unlink(join(root, name))
  await unlink(join(root, releaseInput))
  await inventory(root, files)
  const result = await compressed(root, join(scratch, 'compressed'), files)
  await inventory(root, result.inventory)
  const objects = result.objects
  const id = digest(JSON.stringify(Object.entries(objects).map(([path, row]) => [path, row.sha256]))).slice(0, 20)
  const opening = ['index.html', ...entry, urls['/audio/manifest.json'].slice(1)]
  const report = {
    id,
    shellAndIndex: totals(opening.map(name => objects[name])),
    all: totals(Object.values(objects)),
    diskBytes: result.storage,
    files: result.inventory.size,
    sidecars: { generated: result.generated, reused: result.reused },
    audio, urls, objects, unused,
  }
  const name = standard ? 'report.json' : basename(root) + '-report.json'
  await writeFile(join(scratch, name), JSON.stringify(report, null, 2) + '\n')
  const seconds = Math.round(performance.now() - started) / 1000
  console.log(JSON.stringify({ event: 'release', id, shellAndIndex: report.shellAndIndex, all: report.all,
    diskBytes: report.diskBytes, sidecars: report.sidecars, audio, seconds, report: 'work/pass2/release/' + name }))
  return report
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.length && (args.length !== 2 || args[0] !== '--outDir')) throw new Error('Expected --outDir <build directory>')
  await release(args[1])
}
