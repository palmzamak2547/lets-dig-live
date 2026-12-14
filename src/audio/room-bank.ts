import { response,rooms,type Impulses } from './impulse.ts'

// Start alongside the audio index. Transfer the arrays once, before the
// player has to unlock the hardware output. No worker lives past startup.
export function roomBank(rate=48000):Promise<Impulses> {
  return new Promise<Impulses>(resolve=>{
    let worker:Worker|undefined,timeout:ReturnType<typeof setTimeout>|undefined
    let finished=false
    function finish(data?:Impulses){
      if(finished)return
      finished=true
      clearTimeout(timeout)
      worker?.terminate()
      if(data&&data.length===rooms.length){resolve(data);return}
      // Embedded browsers may disable workers. Split the work across tasks
      // and keep the direct signal available throughout.
      const fallback:Impulses=[]
      function step(){
        fallback.push(response(rate,rooms[fallback.length]))
        if(fallback.length===rooms.length)resolve(fallback)
        else setTimeout(step,0)
      }
      setTimeout(step,0)
    }
    if(typeof Worker==='undefined'||rate!==48000){finish();return}
    try{
      worker=new Worker(new URL('./impulse.worker.ts',import.meta.url),{type:'module'})
      worker.onmessage=e=>finish(e.data)
      worker.onerror=e=>{e.preventDefault();finish()}
      worker.onmessageerror=()=>finish()
      timeout=setTimeout(finish,3200)
      worker.postMessage(rate)
    }catch{finish()}
  })
}
