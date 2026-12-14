declare const __COLD_HIT__:string
function slices(encoded=typeof __COLD_HIT__==='undefined'?'':__COLD_HIT__){
  if(!encoded)return
  const raw=atob(encoded)
  if(raw.length!==12_000)return
  const scale=new Float32Array(256)
  for(let i=0;i<256;i++){
    const n=i-128
    scale[i]=Math.sign(n)*(256**(Math.abs(n)/127)-1)/255
  }
  const samples=new Float32Array(raw.length)
  for(let i=0;i<raw.length;i++)samples[i]=scale[raw.charCodeAt(i)]
  return samples
}
export function openingBuffers(ctx:BaseAudioContext,encoded?:string){
  const raw=slices(encoded)
  if(!raw)return
  const voice=(from:number,length:number)=>{
    const b=ctx.createBuffer(1,length,24_000)
    b.getChannelData(0).set(raw.subarray(from,from+length))
    return b
  }
  return {face:voice(0,8_400),foot:voice(8_400,3_600)}
}

// Use the same two takes on small embedded engines with HTML audio only.
export function firstWave(encoded?:string){
  const raw=slices(encoded)
  if(!raw)return
  const n=8400
  const bytes=new Uint8Array(44+n*2)
  const view=new DataView(bytes.buffer)
  const word=(at:number,x:number)=>view.setUint16(at,x,true)
  const long=(at:number,x:number)=>view.setUint32(at,x,true)
  const tag=(at:number,s:string)=>{for(let j=0;j<s.length;j++)bytes[at+j]=s.charCodeAt(j)}
  tag(0,'RIFF');long(4,36+2*n);tag(8,'WAVEfmt ');long(16,16)
  word(20,1);word(22,1);long(24,24000);long(28,48000);word(32,2);word(34,16)
  tag(36,'data');long(40,n*2)
  for(let i=0;i<n;i++)view.setInt16(44+i*2,Math.round(32767*(raw[i]*.7+(raw[i+8400]||0)*.3)),true)
  return new Blob([bytes],{type:'audio/wav'})
}
