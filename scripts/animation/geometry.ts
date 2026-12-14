import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP } from '@gltf-transform/extensions'
import sharp from 'sharp'
import type { Actor } from './rig.ts'
import { correctWeights } from './weights.ts'

// The originals are immutable. Keep the logos and all triangles in the production assets.
export const io = new NodeIO().registerExtensions([EXTTextureWebP])
export async function prepare(id:Actor, bytes:Uint8Array) {
  sharp.concurrency(1)
  const doc = await io.readBinary(bytes)
  const root = doc.getRoot()
  const prim = root.listMeshes()[0].listPrimitives()[0]
  const joints = root.listSkins()[0].listJoints()
  correctWeights(id,prim,joints)
  doc.createExtension(EXTTextureWebP).setRequired(true)
  for (const tex of root.listTextures()) {
    const base = root.listMaterials()[0].getBaseColorTexture() === tex
    const rough = root.listMaterials()[0].getMetallicRoughnessTexture() === tex
    const width = base ? 1536 : rough ? 512 : 1024
    const webp = await sharp(tex.getImage()!).resize(width,width).webp({quality:base ? 94 : 87,effort:5,smartSubsample:true}).toBuffer()
    tex.setImage(webp).setMimeType('image/webp')
  }
  root.listMaterials()[0].setDoubleSided(false)
  // Match the encoder’s omission of near-identity nodes on fresh and reused geometry.
  return io.readBinary(await io.writeBinary(doc))
}
