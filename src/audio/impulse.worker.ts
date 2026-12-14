import { response,rooms } from './impulse.ts'

self.onmessage=({data:rate}:MessageEvent<number>)=>{
  if(rate!==48000)return
  const channels=rooms.map(room=>response(rate,room))
  self.postMessage(channels,{transfer:channels.flat().map(c=>c.buffer)})
}
