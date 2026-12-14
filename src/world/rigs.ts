import { requestLimit } from '../network.ts'
import { asset } from '../assets.ts'

type Rig='kubit'|'echo-motion'
const pending=new Map<Rig,Promise<ArrayBuffer|undefined>>()
function fetchRig(name:Rig){
  return fetch(name==='kubit'?asset('/models/kubit.glb'):asset('/models/echo-motion.glb'),{priority:'high',redirect:'error',signal:requestLimit(21_000)})
    .then(res=>res.ok?res.arrayBuffer():undefined).catch(()=>undefined)
}
/** Start the two indispensable downloads as soon as the striker is painted.
 * Do not make the GLTF loader fetch them again or retain the source arrays
 * after the scene takes ownership. No model is needed on the video path. */
export function queueRigs(){
  for(const name of ['kubit','echo-motion'] as const)if(!pending.has(name))pending.set(name,fetchRig(name))
}
export async function rigBytes(name:Rig){
  const queued=pending.get(name)
  pending.delete(name)
  const bytes=await(queued??fetchRig(name))
  if(bytes)return bytes
  // One bounded retry on a dropped transfer. Loader failures go back to the
  // real recorded-lap recovery screen, never to an empty canvas.
  const again=await fetchRig(name)
  if(again)return again
  throw new Error('The character could not load')
}
