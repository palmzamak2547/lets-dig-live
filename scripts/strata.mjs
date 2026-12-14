// One periodic height field, with two tangent slopes and mineral content
// packed into RGB. Baked offline, mipmapped at upload. No runtime noise.
import { log } from 'node:console'
import sharp from 'sharp'
import { statSync } from 'node:fs'
const width=256,tau=Math.PI*2
const height=new Float32Array(width*width),bytes=new Uint8Array(width*width*3)
const idx=(x,y)=>((x+width)%width)+((y+width)%width)*width
const sat=x=>Math.max(0,Math.min(x,1))
let seed=578973
const random=()=>((seed=(Math.imul(seed,1103515245)+12345)>>>0)/4294967296)
const table=Float32Array.from({length:width*width},random)
function field(x,y,r){
  x*=r;y*=r
  const i=Math.floor(x),j=Math.floor(y)
  const fade=u=>u*u*(3-2*u),a=fade(x-i),b=fade(y-j)
  const f=(x,y)=>table[idx((x+r)%r,(y+r)%r)]
  return (f(i,j)*(1-a)+f(i+1,j)*a)*(1-b)+(f(i,j+1)*(1-a)+f(i+1,j+1)*a)*b
}
for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const a=x/width,b=y/width,i=idx(x,y)
  const broad=field(a,b,4),mid=field(a,b,16),fine=field(a,b,64),grain=field(a,b,128)
  const c=b+.19*broad+.051*mid+.018*fine+.005*grain
  const crease=Math.abs(Math.sin(tau*(c*6-a*2)))
  const layers=.55*Math.sin(tau*(c*9-a*3))+.45*Math.cos(tau*(c*18-a*6))
  const flake=Math.max(0,grain-.72)*.3
  const seam=(1-sat(crease*4))*(1-sat(.2+2*(mid-.6)))
  height[i]=broad*.45+mid*.24+fine*.131+grain*.051+layers*.05-seam*.031+flake
  bytes[i*3+2]=sat(.22+.42*height[i]+.32*seam+flake*1.12)*255
}
for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const i=idx(x,y)
  bytes[i*3]=sat(.5+(height[idx(x-1,y)]-height[idx(x+1,y)])*2.7)*255
  bytes[i*3+1]=sat(.5+(height[idx(x,y+1)]-height[idx(x,y-1)])*2.7)*255
}
const out='src/world/strata.webp'
await sharp(bytes,{raw:{width,height:width,channels:3}}).webp({quality:91,smartSubsample:true,effort:6}).toFile(out)
log(out,statSync(out).size)
