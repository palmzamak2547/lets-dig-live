import type { Actor } from './rig.ts'
import { gait, mining, type State } from '../../src/world/motion/actions.ts'

type Key = [time:number,value:number]
type Curve = Key[]
const tau = 2*Math.PI
export const sat = (x:number) => Math.min(1,Math.max(0,x))
export const ease = (x:number) => sat(x)**2*(3-2*sat(x))

// Shape-preserving cubic Hermite. Stop smoothly at keys where the direction
// reverses. This keeps fingers, shoulders and the impact arc inside the block.
export function curve(keys:Curve, t:number) {
  const last = keys.length - 1
  const slope = (i:number) => (keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0])
  const tangent = (i:number) => {
    if (i === 0 || i === last) return 0
    const a = slope(i-1), b = slope(i)
    return a*b <= 0 ? 0 : 2*a*b/(a+b)
  }
  if (t <= keys[0][0]) return keys[0][1]
  if (t >= keys[last][0]) return keys[last][1]
  let i = 0
  while (keys[i+1][0] < t) i++
  const d = keys[i+1][0]-keys[i][0], f = (t-keys[i][0])/d, h = ease(f)
  return keys[i][1]*(1-h) + keys[i+1][1]*h + d*f*(1-f)*((1-f)*tangent(i)-f*tangent(i+1))
}

type Arm = [out:number,up:number,forward:number]
type Step = [out:number,up:number,forward:number]

const wind:Curve = [[0,0],[.084,-.078],[.301,1],[.367,.94],[.53,0],[1,0]]
const bore:Curve = [[0,0],[.116,-.16],[.282,.74],[.355,.66],[.512,0],[1,0]]
const hammer:Curve = [[0,0],[.088,-.17],[.33,1.17],[.391,1.09],[.539,0],[1,0]]
const strike:Curve = [[0,0],[.328,0],[.402,.1],[.502,.8],[.54,1],[.608,1.048],[.694,.79],[.898,.032],[.956,-.02],[1,0]]
const kick:Curve = [[0,0],[.54,0],[.59,1],[.665,-.26],[.716,.14],[.815,0],[1,0]]
const hop:Curve = [[0,0],[.108,-.064],[.183,-.059],[.313,.151],[.467,.257],[.618,.171],[.762,0],[.802,-.075],[.904,.011],[1,0]]
const wave:Curve = [[0,0],[.08,-.06],[.29,1],[.396,.73],[.508,1.066],[.6,.8],[.692,.985],[.823,.53],[.95,-.026],[1,0]]
const breathe:Curve = [[0,0],[.108,-.18],[.357,1],[.423,.976],[.564,.454],[.726,.366],[.851,-.089],[1,0]]
const look:Curve = [[0,0],[.087,.021],[.209,-.72],[.35,-.675],[.473,.15],[.544,.98],[.765,.885],[.89,-.091],[1,0]]
const stumble:Curve = [[0,0],[.105,.962],[.213,.817],[.384,.061],[.566,-.866],[.756,-.877],[.906,.11],[1,0]]
const buckle:Curve = [[0,0],[.105,-.09],[.238,.13],[.42,.225],[.59,.994],[.647,1],[.741,.905],[.882,1.021],[1,1]]
const squat:Curve = [[0,0],[.129,.313],[.23,1],[.314,.847],[.624,-.071],[.774,.064],[1,0]]
const pivot:Curve = [[0,0],[.14,-.079],[.466,.841],[.574,1.075],[.773,.226],[.906,-.056],[1,0]]

/** Authored pose controls in model units and radians. The positive-X hand leads.
 * Runtime reflection changes the working side without mirroring a logo. */
export function pose(actor:Actor, state:State, p:number) {
  const soft = actor === 'echo', stride = gait(state)
  const wide = soft ? .147 : .317
  const a:Arm = [wide,-.302,soft ? .298 : .196]
  const b:Arm = [wide-.046,-.325,soft ? .246 : .115]
  const g = {
    x:0, y:0, z:0, pitch:0, twist:0, roll:0, nod:0, gaze:0, tilt:0, pelvis:0,
    reach:0, bounce:0, stride:stride ? 1 : 0, gaitTime:p, sourceTime:p, sourceWeight:1,
    hands:[a,b] as [Arm,Arm], steps:[[0,0,0],[0,0,0]] as [Step,Step]
  }
  const breath = curve(breathe,p)
  if (state === 'idle' || state === 'look') {
    g.nod = -.032*breath
    g.pitch = .013*breath
    g.gaze = state === 'idle' ? .042*Math.sin(p*tau) : .277*curve(look,p)
    g.tilt = .054*curve(look,p-.025)
    g.x = .015*Math.sin(p*tau)
    g.y = (soft ? .019 : .006)*breath
    g.roll = .018*Math.sin(p*tau)
    if (state === 'look') {
      b[1] += .095*breath
      b[2] += .08*breath
    }
  }
  if (state === 'start' || state === 'stop') {
    const start = state === 'start'
    g.stride = start ? ease(p) : 1-ease(p)
    g.gaitTime = g.sourceTime = start ? .5*p : .5+.5*p
    const push = curve(pivot,p)
    g.pitch = (start ? .18 : -.136)*push
    g.nod = (start ? -.098 : .082)*curve(pivot,p-.062)
    g.y = -.032*push
    g.z = (start ? .041 : -.032)*push
  }
  if (stride || state === 'start' || state === 'stop') {
    const r = g.gaitTime*tau
    g.x += g.stride*(soft ? .048 : .026)*Math.sin(r)
    g.roll -= g.stride*(soft ? .128 : .026)*Math.sin(r-.21)
    g.nod += g.stride*(soft ? .053 : .017)*Math.sin(2*r-.47)
    if (state === 'carry') {
      g.sourceWeight = .43
      g.y -= .028
      g.pitch += .135
      g.nod += .07
      b[1] += .137
      b[2] += .167
    }
  }
  if (state === 'turnLeft' || state === 'turnRight') {
    const side = state === 'turnRight' ? 1 : -1
    const weight = curve(pivot,p)
    g.gaze = side*.348*curve(pivot,p+.094)
    g.twist = side*.258*weight
    g.pelvis = side*.124*curve(pivot,p-.05)
    g.x = side*.058*weight
    g.roll = -.13*side*weight
    g.y = -.032*curve(pivot,p+.06)
    g.steps[side === 1 ? 1 : 0] = [.021*weight,.073*Math.max(0,weight),.071*weight]
    b[2] += .118*weight
  }
  if (mining(state)) {
    const drill = state.endsWith('Drill'), heavy = state.endsWith('Hammer')
    const braced = state.startsWith('strike')
    const up = heavy ? hammer : drill ? bore : wind
    const beat = state === 'dig' ? (p < .465 ? p*.54/.465 : .54+(p-.465)*.46/.535) : p
    const lift = curve(up,beat), drive = curve(strike,beat)
    const hip = curve(strike,beat+.085), brace = curve(up,beat+.068)
    const response = curve(kick,beat)
    const load = heavy ? 1.14 : drill ? .81 : 1
    g.x = (.054*hip-.033*brace)*load
    g.y = (.018*brace-.061*hip-.012*response)*load
    g.z = .027*hip-.022*brace
    g.pitch = (.198*drive-.13*brace-.036*response)*load
    g.pelvis = .11*brace-.136*hip
    g.twist = .202*lift-.262*drive
    g.roll = (.135*lift-.163*drive)*load
    g.nod = -.087*lift+.118*curve(strike,beat-.04)+.037*response
    g.gaze = -.084*drive
    g.tilt = .064*lift
    g.reach = Math.min(1, Math.max(0, .97*lift+drive))
    a[0] += (soft ? .179 : .046)*lift - .046*drive
    a[1] += (drill ? .28 : .456)*lift + (drill ? .21 : .04)*drive + .051*response
    a[2] += .132*lift + (drill ? .24 : .144)*drive-.034*response
    b[0] += .114*lift+.063*drive
    b[1] += .12*lift+.057*drive
    b[2] += .011*lift-.194*drive
    if (braced && !soft) {
      a[0] -= .433*g.reach
      b[0] -= .487*g.reach
      b[1] += .294*lift+.043*drive
      a[2] += .074*g.reach
      b[2] += .24*lift+.493*drive
    }
  }
  if (state === 'hit') {
    const recoil = curve([[0,0],[.112,.33],[.21,1],[.34,.8],[.735,-.098],[.842,.036],[1,0]],p)
    g.x = -.051*recoil
    g.pitch = -.107*recoil
    g.y = -.062*recoil
    g.roll = .14*recoil
    g.tilt = .103*curve(pivot,p)
    g.nod = .117*curve(pivot,p)
    b[1] += .16*recoil
    g.sourceWeight = .84
  }
  if (state === 'climb') {
    g.pitch = .112
    g.nod = -.298
    g.x = .043*Math.sin(p*tau-.2)
    g.y = -.012+.024*Math.sin(2*tau*p)
    for (let i=0;i<2;i++) {
      const climb = tau*(p+.5*i)
      g.hands[i] = [soft ? .108 : .041,.308*Math.sin(climb),.395-.046*Math.cos(climb)]
      g.steps[i] = [0,.081-.079*Math.sin(climb+.24),.052+.045*Math.cos(climb)]
    }
  }
  if (state === 'fall') {
    g.sourceWeight = .72
    g.nod = .231+.035*breath
    g.roll = .037*Math.sin(tau*p)
    g.x = .017*Math.cos(tau*p)
    a[1] += .246
    b[1] += .297
    g.steps = [[0,.088+.026*breath,.081],[0,.158-.011*breath,-.079]]
  }
  if (state === 'land') {
    const push = curve(squat,p)
    g.sourceWeight = .525
    g.pitch = .178*push
    g.nod = .152*curve(squat,p-.043)
    g.x = -.021*push
    g.y = -.069*push
    b[0] += .142*push
    b[2] += .147*push
  }
  if (state === 'tired') {
    g.pitch = .246+.031*breath
    g.nod = .243+.067*curve(breathe,p-.075)
    g.tilt = .036*curve(look,p)
    g.y = -.041+.024*breath
    g.roll = .058*Math.sin(tau*p)
    a[1] -= .111
    b[1] -= .123
    b[2] += .086*breath
  }
  if (state === 'hop' || state === 'cheer') {
    const leap = curve(hop,p)
    const joy = state === 'cheer'
    g.bounce = Math.max(0,leap)*(soft ? 1.18 : .87)
    g.y = Math.min(0,leap)
    g.nod = -.17*curve(hop,p-.03)/.26
    g.roll = .126*curve(stumble,p)
    const right = joy ? .88+.22*curve(wave,p) : 2.425*leap
    const left = joy ? .87+.24*curve(wave,p+.043) : 2.13*leap
    a[1] += .542*right
    b[1] += .604*left
    a[0] += (soft ? .167 : .034)*right
    b[0] += (soft ? .207 : .08)*left
    g.steps[0][1] = g.bounce*.215
  }
  if (state === 'dizzy') {
    const sway = curve(stumble,p)
    g.roll = -.209*sway
    g.x = .05*sway
    g.y = -.035-.019*Math.sin(p*tau*2)
    g.tilt = -.154*curve(stumble,p-.057)
    g.gaze = .224*curve(look,p)
    g.pitch = .139
    b[0] += .115
    b[1] += .138*(1+sway)
  }
  if (state === 'knockout') {
    const slack = curve(buckle,p), delay = curve(buckle,p-.066)
    // Sit back on the heels. The wide helmet must clear the ground.
    g.y = -(soft ? .112 : .22)*slack
    g.x = -.064*slack
    g.z = -.083*slack
    g.pitch = .252*delay
    g.nod = .322*curve(buckle,p-.143)
    g.roll = .237*slack
    g.tilt = .155*delay
    a[0] += .101*delay
    b[0] += .145*delay
    b[2] += .19*delay
    g.steps[0][2] = .158*slack
    g.steps[1][2] = .103*slack
  }
  if (state === 'wave' || state === 'shop') {
    const greet = curve(wave,p), offer = curve(pivot,p)
    const presenting = state === 'shop'
    g.x = -.034*greet
    g.y = .017*greet
    g.twist = -.125*offer
    g.tilt = .135*offer
    g.nod = .098*curve(breathe,p-.07)
    a[1] += presenting ? .297*offer : .579*greet
    a[0] += presenting ? -.033*offer : .075*greet + .062*Math.sin(tau*p*3)*greet
    a[2] += presenting ? .263*offer : .119*greet
    b[1] += .157*greet
  }
  return g
}
