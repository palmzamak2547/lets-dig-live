import { Batch, C, group, PI, T, TAU } from '../kit.ts'

/** Both turntables rotate about the middle of the plinth. Tick marks are true
 * angular graduations, so silhouettes can be compared at the same angle. */
export function plinth(parent:T.Object3D,hue:number) {
  const shell=group(parent), dial=group(shell)
  const base=new Batch(), etch=new Batch(), deck=new Batch()
  base.cyl(0x192c35,0,-.195,0,1.52,.103,64)
    .cyl(0xa56339,0,-.141,0,1.49,.036,64)
    .cyl(0x30444a,0,-.102,0,1.447,.071,64)
    .cyl(0xd89549,0,-.061,0,1.466,.018,64)
    .cyl(0x344849,0,-.031,0,1.395,.058,64)
    .ring(0xd1a461,0,-.003,0,1.17,.013,PI/2,0,0,64)
  deck.cyl(0x3a5151,0,-.006,0,1.16,.012,64)
  for (let i=0;i<72;i++) {
    const a=TAU*i/72
    const x=Math.sin(a),z=Math.cos(a)
    const major=i%6===0, index=i===0
    etch.box(index?hue:major?0xd8ae6b:0x829197,x*1.277,.003,z*1.277,
      index?.062:major?.023:.011,.007,major?.166:.071,0,a)
    if (major) base.cyl(0x0d1b20,x*1.426,-.134,z*1.426,.036,.028,6)
    if (i%3===0) etch.box(i%12===0?hue:0x688085,x*1.448,-.106,z*1.448,.098,.016,.009,0,a)
  }
  deck.bake(shell,'dull')
  base.bake(shell,'metal')
  etch.bake(dial,'unlit')
  return {shell,dial}
}

export function setBooth(scene:T.Scene) {
  scene.background=C(0x111c20)
  scene.fog=new T.FogExp2(0x142429,.038)
  const key=new T.DirectionalLight(0xffdeb7,2.54)
  key.position.set(-3,5.5,3.5)
  const rim=new T.DirectionalLight(0x96e8ff,2.12)
  rim.position.set(4,2.3,-1.6)
  scene.add(key,rim,new T.HemisphereLight(0xe2f3f8,0xb98a62,1.79))
  const iron=new Batch(), brass=new Batch(), seams=new Batch()
  iron.box(0x101e24,0,1,-5.18,32,18,.17)
  for (let i=-8;i<=8;i++) {
    const x=i*1.46
    iron.box(0x142b32,x,1,-4.911,.124,14,.137)
      .box(0x0a1219,x+.05,1,-4.77,.024,14,.085)
    if (Math.abs(i)%3===0) for (const s of [-1,1]) {
      const ax=x+.158*s
      brass.cyl(0x4e3931,ax,1,-4.75,.081,14,10)
      for (let y=-3;y<=5;y+=2) {
        brass.cyl(0x775438,ax,y+.633,-4.75,.099,.059,12)
      }
    }
    for (let y=-3;y<=5;y+=2) {
      iron.box(0x182b31,x,y,-4.844,1.459,.08,.13)
      seams.box(0x425553,x,y+.042,-4.768,1.33,.008,.004)
    }
  }
  for (const s of [-1,1]) {
    const x=s*3.783
    iron.box(0x263336,x,1,-3.618,.347,14,.193)
    for(let i=-3;i<6;i++) {
      seams.box(0xd09553,x,i+.477,-3.511,.029,.604,.011)
      brass.box(0x70523c,x,i+.119,-3.526,.398,.064,.284)
    }
    iron.box(0x253a40,s*5.068,1,-3.133,.215,12,.214,s*.623)
  }
  iron.bake(scene,'dull')
  brass.bake(scene,'metal')
  seams.bake(scene,'unlit')
}
