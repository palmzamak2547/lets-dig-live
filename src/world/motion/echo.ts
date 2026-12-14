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
  private readonly hand = vec()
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
    const strike = f.swing
    const lift = rise(.015,.259,strike)*(1-rise(.265,.46,strike))
    const drive = rise(.245,.465,strike)*(1-rise(.54,.933,strike))
    const face = f.facing*(f.preview ? 0 : .322)
    this.yaw += (face-this.yaw)*(this.first || still || f.preview ? 1 : 1-Math.exp(-dt*9.7))
    center.rotation.y = this.yaw
    this.frame.children[0].position.y = 0
    this.footing.update(motion.active,motion.phase,motion.stride,!!f.preview)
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
      this.hands[i].getWorldPosition(this.point)
      const local = this.point.sub(body.position).applyQuaternion(this.inverse.copy(body.quaternion).invert())
      local.divide(body.scale)
      // Keep the mitten outside the fur at the inside of a two-handed turn.
      const sign = i ? 1 : -1
      local.x = sign*Math.max(.67,sign*local.x)
      if (strike > 0 && i) {
        local.y -= .144*drive
        local.z += .111*drive
      }
      local.sub(g.position)
      const length = Math.max(.272,Math.min(.668,local.length()))
      g.quaternion.setFromUnitVectors(front,local.normalize())
      g.scale.z = length/.395
      if (i) {
        this.hand.copy(local).multiplyScalar(length*.829).add(g.position)
        this.hand.multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
      }
    }
    tool.visible = strike > 0
    if (tool.visible) {
      const size = .789*rise(.001,.081,strike)*(1-rise(.857,.998,strike))
      tool.position.copy(this.hand)
      tool.scale.setScalar(size)
      const angle = Math.atan2(edge[1],edge[0])
      const radius = Math.hypot(edge[0],edge[1])*Math.max(size,.01)
      const contact = Math.asin(Math.min(1,Math.max(-1,(.19-this.hand.y)/radius)))-angle
      const roll = -.273+lift*1.227
      tool.rotation.set(0,-.39,roll+(contact-roll)*drive,'YXZ')
    }
  }
}
