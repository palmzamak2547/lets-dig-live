import { Group, Object3D, Quaternion, Vector3, type AnimationClip } from 'three'
import { Footing, Reach } from './contact.ts'
import { Performance, type HeroFrame } from './perform.ts'
import { Player } from './player.ts'

const v = () => new Vector3()
const yAxis = v().set(0,1,0)
const sat = (n:number) => Math.max(0,Math.min(1,n))
const blend = (a:number,b:number,n:number) => {
  const p = sat((n-a)/(b-a))
  return p*p*(3-2*p)
}
const asin = (n:number) => Math.asin(Math.max(-1,Math.min(1,n)))

/** Rig-local transforms for the skinned actor. Its hand centres never move off
 * the shaft. The last tool rotation is solved against the actual procedural head. */
export class KubitRig {
  readonly feet = new Group()
  readonly body = new Group()
  readonly grip = new Group()
  readonly tool = new Group()
  readonly positive = new Group()
  readonly negative = new Group()
  readonly bank:Player
  readonly motion:Performance
  readonly footing:Footing
  readonly edge = v()
  readonly position = v()
  private readonly reach = new Reach()
  private readonly basis = new Quaternion()
  private readonly handRotation = new Quaternion()
  private readonly goal = v()
  private readonly palm = v()
  private readonly other = v()
  private readonly scale = v()
  private readonly origin = v()
  private readonly shaft = v()
  private readonly twist = new Quaternion()
  private handoff = 1
  private previousSwing = 0
  private yaw = 0
  private first = true
  side = 1
  lift = 0
  jump = 0

  constructor(readonly pivot:Object3D,scene:Object3D,clips:AnimationClip[]) {
    pivot.add(this.feet)
    this.feet.add(this.body)
    this.body.add(scene)
    this.bank = new Player(scene,clips,'kubit')
    this.motion = new Performance(this.bank,pivot)
    this.footing = new Footing(pivot,this.body,this.bank)
    this.positive.position.set(.675,.66,.142)
    this.negative.position.set(-.675,.66,.142)
    scene.add(this.positive,this.negative)
    this.joint(10).attach(this.positive)
    this.joint(14).attach(this.negative)
    this.positive.add(this.grip)
    this.grip.add(this.tool)
  }

  joint(id:number) { return this.bank.bones[id].node }
  tip() { return this.tool.localToWorld(this.position.copy(this.edge)) }

  private arm(side:number, point:Vector3, amount:number) {
    this.reach.place(this.joint(side>0?12:16),this.joint(side>0?11:15),
      side>0?this.positive:this.negative,point,this.basis,side,true,amount)
  }

  update(f:HeroFrame,form:number,edge:number[]) {
    const swing = f.swing, facing = f.facing < 0 ? -1 : 1, still = f.motion === false
    // The baked clips omit wrist tracks. Start each procedural grip at bind
    // orientation so tiny idle offsets cannot accumulate across frames.
    this.joint(10).quaternion.copy(this.bank.bones[10].rest)
    this.joint(14).quaternion.copy(this.bank.bones[14].rest)
    this.motion.update(f,form)
    const dt = this.motion.dt, phase = this.motion.phase
    // Transfer at the front of the breastplate. At the handoff point both
    // gloves hold the same shaft, each on a different side of its centre.
    const snap = this.first || still || f.preview || f.forge || dt>.19
    const launch = swing>0 && (this.previousSwing<.54 || this.previousSwing>swing+.09)
    this.previousSwing = swing
    const direction = !launch && swing>=.54 && swing<.711 ? this.side : facing
    this.handoff = snap ? facing : direction*Math.min(1,direction*this.handoff+dt*7.2)
    if (launch) this.handoff = direction*Math.max(direction*this.handoff,2*blend(.129,.54,swing)-1)
    const turn = this.handoff*(1.5-.5*this.handoff**2)
    const sign = turn<0?-1:1
    const change = 1-Math.abs(turn)
    const pass = blend(.002,.789,change)
    const catchGrip = blend(.373,.922,change)
    const hand = sign > 0 ? this.positive : this.negative
    this.side = sign
    this.edge.fromArray(edge)
    const prepared = f.forge && f.twoHands
    const resting = (f.phase === 'camp' && !swing) || f.phase === 'forge'
    const load = form === 2 ? 1.104 : form === 1 ? .629 : 1
    const reach = f.twoHands ? blend(0,.286,swing)*(1-blend(.678,.977,swing)) : 0
    const brace = prepared ? 1 : reach
    const wind = blend(.023,.305,swing)*(1-blend(.313,.531,swing))
    this.lift = wind*load
    const drive = blend(.239,.535,swing)*(1-blend(.579,.959,swing))
    const bounce = blend(.545,.606,swing)*(1-blend(.606,.715,swing))
    const walk = still ? 0 : this.motion.stride
    const lean = prepared ? .15+.85*reach : 0
    const overhead=f.aimUp && !f.forge ? drive : 0
    const target = turn*(.297+.366*walk+.153*drive-.273*overhead+.696*lean)
    this.yaw += (target-this.yaw)*(this.first || still || !!f.preview ? 1 : 1-Math.exp(-dt*18))
    this.first = false
    this.feet.rotation.y = this.yaw+(target-this.yaw)*drive
    const step = prepared ? .289+1.33*Math.max(0,.986-this.pivot.scale.y) : 0
    this.feet.position.set(resting ? -.054 : step,0,prepared ? .16 : 0)
    this.body.position.set(0,0,0)
    // Lean from the bottom of the spine. Translating the whole torso would take
    // the boots off the dais on every hammer blow.
    if (this.motion.active === 'cheer' || this.motion.active === 'climb') this.bank.add(18,-.061,0,sign*.069)
    if (lean > 0) {
      this.bank.add(3,(form===2 ? .053 : .162)*lean,-.037*sign*lean,-.189*sign*lean)
      this.bank.add(18,-.234*lean,-.281*sign*lean,.202*sign*lean)
    }
    if (brace > 0) this.bank.add(sign > 0 ? 17 : 13,0,.685*brace*sign,.463*brace*sign)
    if (pass>0) {
      this.bank.add(13,0,-.851*pass,-.317*pass)
      this.bank.add(17,0,.851*pass,.317*pass)
    }
    if (!prepared && drive > 0) this.bank.add(18,-.109*drive,0,.046*sign*drive)
    // Counterbalance the raised arm so the handle clears the visor.
    if (overhead) this.bank.add(3,-.06*overhead,0,.36*sign*overhead)
    if (!f.twoHands && swing > 0) {
      this.bank.add(sign > 0 ? 13 : 17,0,0,-.312*sign*(drive+.713*wind))
      this.bank.add(18,-.068*wind,0,-.036*sign*drive)
    }
    this.footing.update(this.motion.active,phase,walk,!!f.preview,dt)
    this.jump = this.motion.active === 'cheer' || this.motion.active === 'hop'
      ? Math.max(0,this.joint(0).position.y-.443) : 0

    if (this.grip.parent !== hand) hand.add(this.grip)
    this.body.getWorldQuaternion(this.basis)
    if (resting) {
      const breath = still ? 0 : .022*Math.sin(f.t*2.18)
      this.body.localToWorld(this.goal.set(.671,.926+breath,.763))
      this.arm(1,this.goal,1)
      if (!f.cheer) {
        this.body.localToWorld(this.goal.set(-.53,.669-breath,.207))
        this.arm(-1,this.goal,1)
      }
    }
    if (brace > 0) {
      const y = prepared ? .894-.13*drive+.1*wind : .771+.222*wind
      const x = prepared ? .155-.061*drive+.058*wind : .189
      const z = prepared ? .688-.01*drive+.056*wind : .524
      this.body.localToWorld(this.goal.set(sign*x,y,z))
      this.arm(sign,this.goal,brace)
    }
    if(overhead){
      this.body.localToWorld(this.goal.set(sign*.91,1.32,.51))
      this.arm(sign,this.goal,overhead)
    }
    if (pass>0) {
      this.shaft.set(.092*turn,.498,.867).normalize()
      this.goal.set(.632*turn,.728-.003*pass,.399+.032*pass)
      this.goal.addScaledVector(this.shaft,sign*.086*catchGrip)
      this.body.localToWorld(this.goal)
      this.arm(sign,this.goal,pass)
    }

    hand.getWorldQuaternion(this.handRotation)
    this.grip.quaternion.copy(this.handRotation.invert()).multiply(this.basis)
    hand.getWorldPosition(this.palm)
    this.pivot.getWorldPosition(this.origin)
    const scale = this.pivot.getWorldScale(this.scale).y
    const drop = .246+(prepared ? .017 : -.011)*brace-sign*.086*catchGrip+.059*pass
    this.tool.scale.y = f.forge ? 1.291 : 1
    const x = edge[0], y = edge[1]*this.tool.scale.y+drop
    const angle = Math.atan2(y,x)
    const pitch = (resting ? .62 : .773)+(prepared ? -.184 : .128)*wind-drive*(prepared ? .18 : f.aimDown ? .553 : .152)-.57*overhead
    const radius = Math.hypot(x,y)*Math.cos(pitch)
    const floor = this.origin.y + scale*(form === 2 ? .11 : form === 1 ? .069 : .052)
    const strike = f.forge ? f.billet ? 1.994 : 1.86
      : f.aimDown ? floor : this.origin.y + scale*(form === 1 ? .446 : .34)
    const contact = overhead ? -.13 : asin(((strike-this.palm.y)/scale+edge[2]*Math.sin(pitch))/radius)-angle
    const rest = (resting ? -.234 : f.forge ? -.161 : -.693)
      + (still ? 0 : .043*Math.sin(f.t*2.673)) + wind*(prepared ? .666 : .848)*load
    const roll = Math.max(asin((floor-this.palm.y)/(scale*radius))-angle,
      rest+(contact-rest)*drive+.11*bounce*load)
    let yaw = (.365+.167*wind-drive*(f.aimDown?.212:.17))*sign
    if (prepared && drive > 0) {
      const along = x*Math.cos(roll)-y*Math.sin(roll)
      const forward = (x*Math.sin(roll)+y*Math.cos(roll))*Math.sin(pitch)+edge[2]*Math.cos(pitch)
      const targetYaw = Math.atan2(forward,along)+asin((this.palm.z-.515)/(scale*Math.hypot(along,forward)))
      yaw += (sign*targetYaw-this.feet.rotation.y-yaw)*drive
    }
    this.tool.rotation.set(pitch+(1.05-pitch)*pass,Math.abs(turn)*yaw,turn*roll,'YXZ')
    this.tool.quaternion.multiply(this.twist.setFromAxisAngle(yAxis,(turn-1)*Math.PI*.5))
    this.tool.position.set(0,drop,0).applyQuaternion(this.tool.quaternion)
    if (catchGrip>0) {
      this.tool.localToWorld(this.other.set(0,-drop-sign*.172,0))
      this.arm(-sign,this.other,catchGrip)
    } else if (brace > 0) {
      this.tool.localToWorld(this.other.set(0,-.345,0))
      this.arm(-sign,this.other,brace)
    }
  }
}
