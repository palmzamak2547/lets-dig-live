export const places=['foundry','crystal','stall','brass','hush'] as const
export type Place=(typeof places)[number]
export const size=64
export const levels=6
export const width=size*6
export const height=2*size-(size>>(levels-1))
export const range=4
export function tile(face:number,lod:number){
  const n=size>>lod
  return {x:n*face,y:2*(size-n),n}
}
