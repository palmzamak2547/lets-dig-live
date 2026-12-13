import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP } from '@gltf-transform/extensions'
import { mkdir, stat } from 'node:fs/promises'
import sharp from 'sharp'

// The originals are immutable. Keep the logos and all triangles in the production assets.
const io = new NodeIO().registerExtensions([EXTTextureWebP])
await mkdir('public/models', {recursive:true})
for (const id of ['kubit','echo']) {
  const src = 'assets/mascots/' + id + '.glb'
  const doc = await io.read(src)
  const root = doc.getRoot()
  const prim = root.listMeshes()[0].listPrimitives()[0]
  const joints = root.listSkins()[0].listJoints()
  const pos = prim.getAttribute('POSITION')!
  const weights = prim.getAttribute('WEIGHTS_0')!
  const ids = prim.getAttribute('JOINTS_0')!
  const index = (n:number) => joints.findIndex(j => j.getName() === 'Bone_' + String(n).padStart(3,'0'))
  const fix = (i:number, j:number, second=j, f=1) => {
    ids.setElement(i,[index(j),index(second),0,0])
    weights.setElement(i,[f,1-f,0,0])
  }
  const sat = (v:number) => Math.max(0, Math.min(1,v))
  for(let i=0; i<pos.getCount(); i++) {
    const [x,y,z] = pos.getElement(i,[0,0,0])
    const a = Math.abs(x)
    if (id === 'kubit') {
      // The auto-rig spreads shoulder influence over the rigid monitor. Keep the whole CRT on 018.
      if (y > 1.098) fix(i,18)
      else if (y > 1.058 && a < .22) fix(i,19)
      else if (a < .30 && y > .55) fix(i,2,1,sat((.95-y)/.25))
      else if (a > .4 && y < .91 && y > .47) {
        const upper = x > 0 ? 12 : 16
        if (a > .545) fix(i,upper-2,upper-1,sat((a-.545)/.07))
        else fix(i,upper-1,upper,sat((a-.40)/.11))
      }
    } else if (y > .34) {
      const upper = x > 0 ? 18 : 14
      const arm = y > .76 && (a > .85 && y < 1.58 || a > .56 && y < 1.1) && z > -.005 && Math.abs((y - .95) - (a - .68)) < .19
      if (arm) {
        if (a > .85) fix(i,upper-2,upper-1,sat((a-.86)/.18))
        else fix(i,upper,1,sat((a-.57)/.1))
      } else fix(i,20,1,sat((y-.57)/.18))
    }
  }
  doc.createExtension(EXTTextureWebP).setRequired(true)
  for (const tex of root.listTextures()) {
    const base = root.listMaterials()[0].getBaseColorTexture() === tex
    const rough = root.listMaterials()[0].getMetallicRoughnessTexture() === tex
    const width = base ? 1536 : rough ? 512 : 1024
    const webp = await sharp(tex.getImage()!).resize(width,width).webp({quality:base ? 94 : 87,effort:5,smartSubsample:true}).toBuffer()
    tex.setImage(webp).setMimeType('image/webp')
  }
  root.listMaterials()[0].setDoubleSided(false)
  const target = 'public/models/'+id+'.glb'
  await io.write(target,doc)
  const check = (await io.read(target)).getRoot()
  console.log(id,(await stat(src)).size,'→',(await stat(target)).size,'bytes', check.listSkins()[0].listJoints().length,'joints',check.listMeshes()[0].listPrimitives()[0].getIndices()!.getCount() / 3,'triangles')
}
