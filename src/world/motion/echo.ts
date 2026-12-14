import { Group, Object3D, Quaternion, Vector3, type AnimationClip } from 'three'
import { Footing } from './contact.ts'
import { Performance, type HeroFrame } from './perform.ts'
import { Player } from './player.ts'

const vec = () => new Vector3()
const q = () => new Quaternion()
const front = vec().set(0,0,1)
const sat = (n:number) => Math.max(0,Math.min(1,n))
const rise = (a:number,b:number,x:number) => {
  const f = sat((x-a)/(b-a))
  return f*f*(3-2*f)
}
type Limb = {g:Object3D; foot:Object3D}

/** The costume uses the same animated SmartRig as the full export. Its fur and
 * optical discs stay independent of the welded areas of the reference mesh. */
export class EchoRig {
  private readonly frame = new Group()
  private readonly center = new Group()
  private readonly hands = [new Group(),new Group()]
  private readonly bank:Player
  private readonly motion:Performance
  private readonly footing:Footing
  private readonly inverse = q()
  private readonly point = vec()
  private readonly palms = [vec(),vec()]
  private readonly grip = vec()
  private readonly shaft = vec()
  private readonly axis = q()
  private readonly h = vec()
  private previousY = .972
  private speed = 0
  private yaw = .31
  private first = true
  follow = 0
  hop = 0

  constructor(readonly pivot:Object3D,scene:Object3D,clips:AnimationClip[]) {
    // This tree has no drawable mesh. Attachments sample the armature in
    // model space, keeping fur shells out of the skinned mesh shader.
    this.frame.add(scene)
    this.bank = new Player(scene,clips,'echo')
    this.motion = new Performance(this.bank,pivot)
    this.footing = new Footing(this.frame,scene,this.bank)
    this.center.position.set(0,.972,0)
    scene.add(this.center)
    this.bank.bones[20].node.attach(this.center)
    for (let i=0;i<2;i++) {
      const hand = this.hands[i]
      hand.position.set(i ? 1.032 : -1.032,1.358,.142)
      scene.add(hand)
      this.bank.bones[i?16:12].node.attach(hand)
    }
  }

  update(f:HeroFrame,center:Object3D,body:Object3D,arms:Limb[],tool:Object3D,edge:number[]) {
    this.motion.update(f,0)
    const still = f.motion === false, motion = this.motion, dt=motion.dt
    const contact = f.preview && f.preview!=='dig' ? .54 : .465
    const strike = f.swing<contact ? .465*f.swing/contact : .465+(f.swing-contact)*.535/(1-contact)
    const frontGrip = !f.preview || f.preview==='dig' || f.preview.startsWith('strike')
    const brace = frontGrip ? rise(.032,.243,strike)*(1-rise(.707,.925,strike)) : 0
    const lift = rise(.015,.259,strike)*(1-rise(.265,.46,strike))
    const drive = rise(.245,.465,strike)*(1-rise(.54,.933,strike))
    const face = f.facing*(f.preview ? 0 : .322)
    this.yaw += (face-this.yaw)*(this.first || still || f.preview ? 1 : 1-Math.exp(-dt*9.7))
    center.rotation.y = this.yaw
    this.frame.children[0].position.y = 0
    this.footing.update(motion.active,motion.phase,motion.stride,!!f.preview,dt)
    this.center.getWorldPosition(this.h)
    const speed = this.first || still || f.preview || dt<=0 || dt>.15 ? 0 :
      Math.max(-2.1,Math.min(2.1,(this.h.y-this.previousY)/dt))
    this.first = false
    this.previousY = this.h.y
    this.speed += (speed-this.speed)*(1-Math.exp(-dt*14))
    this.follow += (this.speed-this.follow)*(1-Math.exp(-dt*8.4))
    if (still || f.preview) this.follow = this.speed = 0
    this.hop = Math.max(0,this.h.y-.989)
    const breath = still ? 0 : .017*Math.sin(3.132*f.t)
    const stretch = this.speed*.027+breath-.052*drive+.041*lift+.018*f.voice
    body.position.copy(this.h)
    body.position.y += .017+stretch*.52
    body.scale.set(1-.493*stretch,1+stretch,1-.437*stretch)
    this.center.getWorldQuaternion(body.quaternion)
    this.axis.set(0,0,0,1)
    body.quaternion.slerp(this.axis,.146)


    for (let i=0;i<2;i++) {
      const {g,foot} = arms[i]
      const ankle = this.bank.bones[i ? 9 : 5].node
      ankle.getWorldPosition(foot.position)
      foot.position.y -= .069
      foot.position.z += .155
      g.position.z=.078+brace*.201
      g.position.y=-.192-brace*.244
      g.position.x=(i?1:-1)*(.589-.199*brace)
      this.hands[i].getWorldPosition(this.point)
      const local = this.point.sub(body.position).applyQuaternion(this.inverse.copy(body.quaternion).invert())
      local.divide(body.scale)
      const sign = i ? 1 : -1
      local.x = sign*Math.max(.67,sign*local.x)
      if (strike > 0 && i) {
        local.y -= .144*drive
        local.z += .111*drive
      }
      local.sub(g.position)
      local.setLength(Math.max(.272,Math.min(.668,local.length()))*.829).add(g.position)
      this.palms[i].copy(local).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
    }

    tool.visible = strike > 0
    if (tool.visible) {
      const size = .789*rise(.001,.081,strike)*(1-rise(.857,.998,strike))
      const drop=.138*size*brace
      const x=edge[0]*size,y=edge[1]*size+drop
      const angle=Math.atan2(y,x)
      const pitch=.373*lift+.121*drive
      const radius=Math.max(.005,Math.hypot(x,y)*Math.cos(pitch))
      this.grip.set(.089+.127*lift,.451+.122*lift,.748+.093*lift)
      this.grip.lerp(this.palms[1],1-brace)
      const contactRoll = Math.asin(Math.min(1,Math.max(-1,(.19-this.grip.y)/radius)))-angle
      const roll = -.367+lift*(1.052-1.223*brace)
      tool.rotation.set(pitch,-.39+.49*brace,roll+(contactRoll-roll)*drive,'YXZ')
      tool.scale.setScalar(size)
      this.shaft.set(0,1,0).applyQuaternion(tool.quaternion)
      tool.position.copy(this.grip).addScaledVector(this.shaft,drop)
      // A single shaft connects the pads of both mittens through the blow.
      this.palms[1].copy(this.grip).addScaledVector(this.shaft,.147*brace)
      this.point.copy(this.grip).addScaledVector(this.shaft,-.139)
      this.palms[0].lerp(this.point,brace)
    }
    for(let i=0;i<2;i++){
      const {g}=arms[i]
      const local=this.point.copy(this.palms[i]).sub(body.position).applyQuaternion(this.inverse)
      local.divide(body.scale).sub(g.position)
      g.scale.z=local.length()/(.327+.039*brace)
      g.quaternion.setFromUnitVectors(front,local.normalize())
    }
  }
}
