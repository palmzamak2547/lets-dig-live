import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { LinearMipmapLinearFilter,RGBAFormat,Scene,SRGBColorSpace } from 'three'
import { cube,Reflections } from '../src/world/reflections.ts'
import { height,levels,places,range,size,tile,width } from '../src/world/environment/layout.ts'
import probes from '../src/world/environment/probes.json'

test('unpacked PMREM retains six separate faces and GGX levels without resampling',()=>{
  const atlas=new Uint8ClampedArray(width*height*4)
  for(let f=0;f<6;f++)for(let l=0;l<levels;l++){
    const {x,y,n}=tile(f,l)
    assert.equal(n,size>>l)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const p=((y+j)*width+x+i)*4
      assert.equal(atlas[p+3],0,'tiles must not overlap')
      atlas.set([f,l,i,j+1],p)
    }
  }
  const image=cube(atlas)
  assert.equal(image.isPMREMTexture,true)
  assert.equal(image.format,RGBAFormat)
  assert.equal(image.colorSpace,SRGBColorSpace)
  assert.equal(image.minFilter,LinearMipmapLinearFilter)
  assert.equal(image.generateMipmaps,false)
  const faces=image.image as {width:number,height:number,mipmaps:{width:number,height:number,data:Uint8Array}[]}[]
  assert.equal(faces.length,6)
  for(const [f,face] of faces.entries()){
    assert.equal(face.mipmaps.length,levels)
    for(const [l,m] of face.mipmaps.entries()){
      const n=size>>l
      assert.equal(m.width,n)
      assert.equal(m.height,n)
      assert.equal(m.data.length,4*n*n)
      assert.deepEqual([...m.data.slice(0,4)],[f,l,0,1])
      assert.deepEqual([...m.data.slice(-4)],[f,l,n-1,n])
    }
  }
  assert.throws(()=>cube(atlas.slice(4)),/dimensions/)
})

test('room changes reuse cached uploads and disable missing reflections without interrupting play',async()=>{
  const scene=new Scene()
  let loaded=0
  const light=new Reflections(scene,async key=>{
    loaded++
    if(key==='stall')throw Error('offline')
    const map=cube(new Uint8ClampedArray(width*height*4))
    map.name=key
    return map
  })
  await light.ready
  const initial=scene.environment
  assert.equal(initial?.name,'foundry')
  light.use('brass')
  assert.equal(scene.environment?.name,'brass')
  const bright=scene.environmentIntensity
  assert.ok(bright>0 && bright<=range*2)
  light.use('brass',.5)
  assert.equal(scene.environmentIntensity,bright*.5)
  light.use('stall')
  assert.ok(scene.environment)
  assert.equal(scene.environmentIntensity,0)
  light.use('foundry')
  assert.equal(scene.environment,initial)
  assert.equal(loaded,places.length)
})

test('complete decode failure leaves the stage under direct lights',async()=>{
  const scene=new Scene()
  const light=new Reflections(scene,async()=>{throw Error('no decoder')})
  await light.ready
  for(const key of places){
    light.use(key)
    assert.equal(scene.environment,null)
    assert.equal(scene.environmentIntensity,0)
  }
})

test('shipped scene captures have complete, directional mip chains with plausible energy',async()=>{
  assert.equal(new Set(Object.values(probes.sha256)).size,places.length)
  for(const place of places){
    const file=await readFile(new URL('../src/world/environment/'+place+'.webp',import.meta.url))
    assert.equal(createHash('sha256').update(file).digest('hex'),probes.sha256[place])
    const {data,info}=await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true})
    assert.deepEqual([info.width,info.height,info.channels],[width,height,3])
    let peak=0
    for(let l=0;l<levels;l++){
      const faces=Array.from({length:6},(_,f)=>{
        const {x,y,n}=tile(f,l)
        const rgb=[0,0,0]
        for(let j=y;j<y+n;j++)for(let i=x;i<x+n;i++)for(let c=0;c<3;c++){
          const v=data[(j*width+i)*3+c]/255
          const linear=v<=.04045?v/12.92:((v+.055)/1.055)**2.4
          rgb[c]+=range*linear/(n*n)
        }
        return rgb
      })
      const means=faces.map(([r,g,b])=>(r+g+b)/3)
      const energy=means.reduce((a,b)=>a+b,0)/6
      if(!l)peak=energy
      assert.ok(energy>.003 && energy/peak>.5 && energy/peak<2,place+' LOD '+l)
      if(l===levels-1){
        assert.ok(Math.max(...means)-Math.min(...means)>.001,place+' diffuse response')
        const blue=faces.reduce((s,c)=>s+c[2],0),red=faces.reduce((s,c)=>s+c[0],0)
        if(place==='hush'||place==='crystal')assert.ok(blue>red,place+' cool bounce')
        if(place==='brass'||place==='foundry')assert.ok(red>blue,place+' warm bounce')
      }
    }
  }
})
