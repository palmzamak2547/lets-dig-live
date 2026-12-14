declare const __COLD_HIT__:string
export function openingBuffers(ctx:BaseAudioContext,encoded=typeof __COLD_HIT__==='undefined'?'':__COLD_HIT__){
  if(!encoded)return
  const raw=atob(encoded)
  if(raw.length!==12_000)return
  const scale=new Float32Array(256)
  for(let i=0;i<256;i++){
    const n=i-128
    scale[i]=Math.sign(n)*(256**(Math.abs(n)/127)-1)/255
  }
  const voice=(from:number,length:number)=>{
    const b=ctx.createBuffer(1,length,24_000)
    const data=b.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=scale[raw.charCodeAt(from+i)]
    return b
  }
  return {face:voice(0,8_400),foot:voice(8_400,3_600)}
}
