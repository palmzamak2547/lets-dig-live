import { CompressedCubeTexture, SRGBColorSpace, type Scene } from 'three'
import { height,levels,places,range,size,tile,width,type Place } from './environment/layout.ts'

const urls:Record<Place,string>={
  foundry:new URL('./environment/foundry.webp',import.meta.url).href,
  crystal:new URL('./environment/crystal.webp',import.meta.url).href,
  stall:new URL('./environment/stall.webp',import.meta.url).href,
  brass:new URL('./environment/brass.webp',import.meta.url).href,
  hush:new URL('./environment/hush.webp',import.meta.url).href,
}
const intensity:Record<Place,number>={foundry:1.1,crystal:1.85,stall:1,brass:1.38,hush:1.52}

export function cube(pixels:Uint8ClampedArray){
  if(pixels.length!==width*height*4)throw Error('Invalid reflection atlas dimensions')
  const faces=Array.from({length:6},(_,face)=>{
    const mipmaps=Array.from({length:levels},(_,lod)=>{
      const {x,y,n}=tile(face,lod)
      const data=new Uint8Array(n*n*4)
      for(let j=0;j<n;j++){
        const start=((y+j)*width+x)*4
        data.set(pixels.subarray(start,start+n*4),j*n*4)
      }
      return {width:n,height:n,data}
    })
    return {width:size,height:size,mipmaps}
  })
  // Three r187 accepts an RGBA8 mip chain in the same layout as its KTX loader.
  const texture=new CompressedCubeTexture(faces)
  texture.isPMREMTexture=true
  texture.colorSpace=SRGBColorSpace
  texture.needsUpdate=true
  return texture
}

async function decode(place:Place){
  const img=new Image()
  img.src=urls[place]
  let timer:number|undefined
  try{
    await Promise.race([
      img.decode(),
      new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(Error('Probe timeout')),1200)}),
    ])
    if(img.naturalWidth!==width || img.naturalHeight!==height)throw Error('Unknown probe size')
    const c=document.createElement('canvas')
    c.width=width
    c.height=height
    const ctx=c.getContext('2d',{willReadFrequently:true})!
    ctx.drawImage(img,0,0)
    return cube(ctx.getImageData(0,0,width,height).data)
  }finally{
    window.clearTimeout(timer)
  }
}

export class Reflections {
  readonly ready:Promise<void>
  private maps=new Map<Place,CompressedCubeTexture>()
  private fallback:CompressedCubeTexture|null=null

  constructor(private scene:Scene,load=decode){
    this.ready=Promise.allSettled(places.map(async p=>this.maps.set(p,await load(p)))).then(()=>{
      this.fallback=this.maps.values().next().value??null
      this.use('foundry')
    })
  }
  use(place:Place,gain=1){
    const map=this.maps.get(place)
    // A missing room keeps the existing direct lights. Reuse a compiled shader
    // variant at zero intensity so a network failure never stalls a transition.
    this.scene.environment=map??this.fallback
    this.scene.environmentIntensity=map?range*intensity[place]*gain:0
  }
}
