import { Document, type Node } from '@gltf-transform/core'
import { Quaternion } from 'three'
import { actions, mining, states, type State } from '../../src/world/motion/actions.ts'
import { Skeleton, type Actor } from './rig.ts'
import { retarget } from './retarget.ts'
import { Source } from './source.ts'
import { Tracks, type Sample } from './tracks.ts'

export type Take = ReturnType<Source['clips']['get']>
export type Sources = { library:Source; overrides:Map<State,Take> }

export function timesFor(state:State, seconds:number) {
  const contact = actions[state][3]
  const samples = Math.ceil(seconds * (contact || mining(state) || state === 'cheer' ? 60 : 36))
  const phases = new Set(Array.from({length:samples+1},(_,i) => i/samples))
  if (contact) phases.add(contact)
  if (state === 'cheer' || state === 'hop') {
    // Resolve toe-off, touch-down and the short compression on landing.
    for (const t of [.183,.216,.762,.782,.802]) phases.add(t)
  }
  return [...phases].sort((a,b) => a-b)
}

/** Keep every bone, including the non-animated finger chains, but no texture or
 * mesh payload. The shell-fur hero drives its attachments from this identical rig. */
export function withoutSkin(doc:Document) {
  const only = new Document()
  const scene = only.createScene()
  const clone = (src:Node) => {
    const dst = only.createNode(src.getName()).setTranslation(src.getTranslation())
      .setRotation(src.getRotation()).setScale(src.getScale())
    for (const c of src.listChildren()) if (!c.getMesh()) dst.addChild(clone(c))
    return dst
  }
  for (const c of doc.getRoot().listScenes()[0].listChildren()) if (!c.getMesh()) scene.addChild(clone(c))
  return only
}

export function removeClips(doc:Document) {
  const root = doc.getRoot()
  const used = new Set(root.listAnimations().flatMap(a => a.listSamplers().flatMap(s => [s.getInput(),s.getOutput()])))
  for (const a of root.listAnimations()) {
    a.listChannels().forEach(c => c.dispose())
    a.listSamplers().forEach(s => s.dispose())
    a.dispose()
  }
  for (const x of used) if (x && x.listParents().every(p => p === root)) x.dispose()
}

export function bakeClips(doc:Document, actor:Actor, sources:Sources, motionOnly?:Document) {
  const rig = new Skeleton(doc.getRoot(),actor)
  const outputs = [doc,...(motionOnly ? [motionOnly] : [])].map(file => ({
    file,
    writer:new Tracks(file),
    nodes:new Map(file.getRoot().listNodes().map(n => [n.getName(),n]))
  }))
  for (const state of states) {
    const [seconds,loop,source,contact] = actions[state]
    const supplied = sources.overrides.get(state)
    const take = supplied ?? sources.library.clips.get(source ?? '')
    if (!take && source) throw Error('Missing motion source for ' + state)
    const phases = timesFor(state,seconds)
    const times = phases.map(p => p*seconds)
    const tracks = rig.controlled.map(j => ({ j, path:'rotation' as 'rotation'|'translation', data:[] as Sample[] }))
    tracks.push({j:rig.hips,path:'translation',data:[]})
    for (const p of phases) {
      retarget(rig,state,p,take)
      for (const {j,path,data} of tracks) data.push(path === 'rotation' ? j.rotation.clone() : j.local.clone())
    }
    for (const {file,writer,nodes} of outputs) {
      const animation = file.createAnimation(state).setExtras({
        loop, ...(contact ? {contact} : {}), origin:supplied ? 'inbox' : source || 'keyed'
      })
      for (const {j,path,data} of tracks) {
        if (loop) data[data.length-1] = data[0].clone()
        if (path === 'rotation' && data.every(q => j.rest.angleTo(q as Quaternion) < .0001)) continue
        writer.add(animation,nodes.get(j.node.getName())!,path,times,data)
      }
    }
  }
}
