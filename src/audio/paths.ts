/** Web Audio decodes complete buffers. Fetch those straight from the CDN.
 * The catalogue names are also usable by native players that need byte seeking. */
export const seekable = (path:string) => /^\/audio\/[\w.]+\.[a-f0-9]{16}\.(?:ogg|flac|m4a)$/.test(path)
export const completeTrack = (path:string) => seekable(path) ? '/bank/'+path.slice(7) : path
export const forDecoder = (path:string) => typeof location!=='undefined' && location.hostname.endsWith('.workers.dev')
  ? completeTrack(path) : path
