import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { publicObject, releaseTable } from '../../server/static.ts'
import { digest, requireBuild } from './graph.ts'
import { localizedShell } from '../../src/ui/link.ts'
import { discoveryFiles } from '../../src/discovery.ts'

type Alignment = {
  characters: string[]
  character_start_times_seconds: number[]
  character_end_times_seconds: number[]
}
type Master = {
  id: string; bus: string; duration: number; seconds: number; loop: boolean; loopFrames?: number
  url: string; fallback: boolean; sha256: string; alignment?: Alignment
}
type Bank = { version: number; rate: number; bpm: number; assets: Record<string, Master> }
type Alternate = { version: number; guard: number; gain: number; files: Record<string, string> }

// Deliberately project the playback fields. Authoring prompts, request IDs,
// transcription notes, voice designs and provider metadata stay in the source.
export function runtimeBank(bank: Bank, aac: Alternate) {
  const entries = Object.entries(bank.assets)
  requireBuild(bank.version === 1 && bank.rate === 48000 && bank.bpm === 100 && entries.length > 0,
    'Unexpected primary audio format')
  requireBuild(aac.version === 1 && aac.guard === 2048 && aac.gain === .6875 &&
    entries.length === Object.keys(aac.files).length, 'Unexpected alternate audio format')
  const assets = Object.fromEntries(entries.map(([key, source]) => {
    const { id, bus, duration, seconds, loop, loopFrames, url, fallback, sha256 } = source
    requireBuild(key === id && /^[A-Za-z0-9.]+$/.test(id) && /^[0-9a-f]{64}$/.test(sha256) &&
      url === '/audio/' + id + '.' + sha256.slice(0, 16) + extname(url) && /\.(ogg|flac)$/.test(url),
    'Invalid audio content address')
    requireBuild(typeof duration === 'number' && duration > 0 && typeof seconds === 'number' && seconds > 0 &&
      typeof loop === 'boolean' && (!loop || Number.isSafeInteger(loopFrames)) && fallback === false,
    'Invalid playback metadata or unmastered fallback')
    const alternative = aac.files[url]
    requireBuild(typeof alternative === 'string' && alternative.startsWith('/audio/' + id + '.') &&
      /^[a-f0-9]{16}\.m4a$/.test(alternative.slice(id.length + 8)), 'Missing alternate playback URL')
    const a = source.alignment
    const alignment = a && {
      characters: a.characters, character_start_times_seconds: a.character_start_times_seconds,
      character_end_times_seconds: a.character_end_times_seconds,
    }
    return [key, { id, bus, duration, seconds, loop, loopFrames, url, fallback, alignment }]
  }))
  return JSON.stringify({ version: bank.version, rate: bank.rate, bpm: bank.bpm, assets })
}

function validModel(data: Buffer) {
  requireBuild(data.toString('ascii', 0, 4) === 'glTF' && data.readUInt32LE(4) === 2 &&
    data.readUInt32LE(8) === data.length && data.toString('ascii', 16, 20) === 'JSON', 'Invalid GLB')
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  const external = [...json.buffers ?? [], ...json.images ?? []].some(entry => entry.uri && !entry.uri.startsWith('data:'))
  requireBuild(!external, 'Public characters must embed their textures and buffers')
}

export async function writeAssets(root: string, html: string, files: Set<string>) {
  for (const name of ['fonts', 'models']) await mkdir(join(root, name), { recursive: true })
  const named = async (name: string, bytes: Buffer) => {
    const ext = extname(name)
    const key = name.slice(0, -ext.length) + '.' + digest(bytes).slice(0, 16) + ext
    requireBuild(publicObject('/' + key), 'Bad public asset name')
    await writeFile(join(root, key), bytes, { flag: 'wx' })
    files.add(key)
    return '/' + key
  }
  const original = async (name: string) => {
    const data = await readFile(join('public', name))
    if (name.endsWith('.glb')) validModel(data)
    if (name.endsWith('.mp4')) requireBuild(data.toString('ascii', 4, 8) === 'ftyp', 'Invalid fallback video')
    return named(name, data)
  }

  const bank = JSON.parse(await readFile('public/audio/manifest.json', 'utf8')) as Bank
  const temp = join(root, 'audio/aac.json')
  const index = JSON.parse(await readFile(temp, 'utf8')) as Alternate
  const primary = runtimeBank(bank, index)
  for (const clip of Object.values(bank.assets)) {
    const name = clip.url.slice(1)
    const source = await readFile(join('public', name))
    requireBuild(digest(source) === clip.sha256, 'A master changed during packaging')
    await writeFile(join(root, name), source, { flag: 'wx' })
    files.add(name)
    const alternate = index.files[clip.url].slice(1)
    const encoded = await readFile(join(root, alternate))
    requireBuild(encoded.toString('ascii', 4, 8) === 'ftyp' && alternate.endsWith('.' +
      digest(encoded).slice(0, 16) + '.m4a'), 'Corrupt alternate audio file')
    files.add(alternate)
  }
  const { version, guard, gain } = index
  const table: Record<string, string> = {
    '/audio/manifest.json': await named('audio/manifest.json', Buffer.from(primary)),
    '/audio/aac.json': await named('audio/aac.json', Buffer.from(JSON.stringify({ version, guard, gain, files: index.files }))),
  }
  await unlink(temp)
  for (const name of ['models/kubit.glb', 'models/echo-motion.glb', 'lap.mp4', 'share-th.jpg', 'share-en.jpg', 'apple-touch.png']) {
    table['/' + name] = await original(name)
  }
  requireBuild(html.includes('href="data:image/svg+xml;base64,'), 'Inline pick icon missing')
  const notice='THIRD-PARTY-NOTICES.txt'
  requireBuild(html.includes('href="/'+notice+'"'), 'Public notice link missing')
  html=html.replace('href="/'+notice+'"','href="'+await original(notice)+'"')
  const fonts = ['fonts/CHAKRA-LICENSE.txt', 'fonts/IBM-PLEX-LICENSE.txt']
  for (const name of fonts) html = html.replace('</head>', '<link rel="license" href="' + await original(name) + '">\n  </head>')
  const shell = html.replace(/\sdata-stage=["']0["']/, '').replace('<html ', "<html data-assets='" + JSON.stringify(table) + "' ")
  releaseTable(shell)
  const origin = process.env.LETSDIG_RELEASE_ORIGIN ?? 'https://lets-dig.palmzamak2547.workers.dev'
  const pages = [localizedShell(shell, 'th', origin, table), localizedShell(shell, 'en', origin, table)]
  const guides = await Promise.all(discoveryFiles.map(async name=>{
    const bytes=await readFile(join('public',name))
    await writeFile(join(root,name),bytes,{flag:'wx'})
    files.add(name)
    return [name,digest(bytes)]
  }))
  const id = digest(JSON.stringify({pages,guides})).slice(0, 20)
  for (const [index, name] of ['index.html','en.html'].entries()) {
    await writeFile(join(root, name), pages[index].replace('<html ', '<html data-version="' + id + '" '))
    files.add(name)
  }
  await writeFile(join(root, 'version.json'), JSON.stringify({ id }))
  files.add('version.json')
  return { urls: table, id }
}
