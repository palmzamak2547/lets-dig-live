// The six channels are filters only. They do not contain any dry score.
// Keep the original seed, sample traversal, fractional power and stereo
// order so moving this out of the tap handler cannot change a room tail.
export const rooms = [[2.38,.039,.48],[1.32,.061,.34],[.68,.018,.82]] as const
export function response(rate:number,[seconds,dryDelay,colour]:typeof rooms[number]){
  const length=Math.round(seconds*rate)
  const delay=Math.round(dryDelay*rate)
  const channels=[new Float32Array(length),new Float32Array(length)]
  let seed=94537
  for(const data of channels){
    let low=0
    for(let i=delay;i<length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      const noise=seed/2147483648-1
      low+=(noise-low)*colour
      const u=(i-delay)/(length-delay)
      data[i]=low*Math.min(1,u*90)*(1-u)**3.8
    }
  }
  return channels
}
export type Impulses=ReturnType<typeof response>[]
