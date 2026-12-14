import type { Lang } from './lines.ts'

export function wordList(words:string[], lang:Lang) {
  if (words.length < 2) return words.join('')
  const last = words.at(-1)
  const head = words.slice(0,-1)
  return lang==='th' ? head.join(' ')+' และ'+last : head.join(', ')+(head.length>1?', and ':' and ')+last
}
