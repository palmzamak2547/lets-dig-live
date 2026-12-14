import { asset } from '../../assets.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeEcho, makeKubit } from '../heroes.ts'
import { group, PI, sat, T } from '../kit.ts'
import { actions, states, type State } from './actions.ts'
import { plinth, setBooth } from './booth.ts'
import { Player, type Character } from './player.ts'
import { labels, poseFrame, samples } from './study.ts'

const q=new URLSearchParams(location.search)
const find=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E
const button=(id:string)=>find<HTMLButtonElement>(id)
const field=(id:string)=>find<HTMLInputElement>(id)
const take=find<HTMLSelectElement>('take')
const list=find('list')
const canvas=find<HTMLCanvasElement>('stage')
const marker=find('marker')
const loader=find('load')
const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)')
const actors=['kubit','echo','both'] as const
type Actor=typeof actors[number]
type View=ReturnType<typeof plinth>
type Raw={model:T.Group;bank:Player}
let lang=q.get('lang')==='en'?1:0
let actor:Actor=actors.find(id=>id===q.get('actor'))??(innerWidth<580?'kubit':'both')
let state:State=states.find(id=>id===q.get('clip'))??'walk'
let angle=Math.max(-180,Math.min(180,Math.round(Number(q.get('angle'))||0)))
let p=sat(Number(q.get('time'))||0)
let playing=!q.has('time')&&!prefersReduced.matches
let raw=q.get('view')==='rig'
let ready=false
let frame=0,previous=0
let render:()=>void=()=>{}
const tr=(th:string,en:string)=>lang?en:th
const index=(n:number)=>String(n).padStart(2,'0')
const pressed=(id:string,value:boolean)=>button(id).setAttribute('aria-pressed',String(value))
const accessible=(id:string,th:string,en:string)=>{
  const s=tr(th,en)
  find(id).setAttribute('aria-label',s)
  find(id).title=s
}

function play(enabled:boolean) {
  playing=enabled
  if (playing&&p===1) p=0
  previous=0
  const icon=button('play').querySelector('path')!
  icon.setAttribute('d',enabled?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 4v16l15-8z')
  if (enabled) accessible('play','หยุด','Pause')
  else accessible('play','เล่น','Play')
  refresh()
}

function updateTime() {
  const seconds=actions[state][0]
  field('time').value=String(Math.round(p*10000))
  const readout=(p*seconds).toFixed(3)+tr(' จาก ',' of ')+seconds.toFixed(3)
  if (find('seconds').textContent!==readout) {
    find('seconds').textContent=readout
    field('time').setAttribute('aria-valuetext',readout+tr(' วินาที',' seconds'))
  }
}

function refresh() {
  if (!ready||frame||document.hidden) return
  frame=requestAnimationFrame(t=>{
    frame=0
    if (playing&&previous>0) {
      const [duration,loop]=actions[state]
      p+=Math.min(100,t-previous)*Number(field('speed').value)/(duration*1000)
      if (p>=1) {
        if (loop) p%=1
        else {p=1;play(false)}
      }
    }
    previous=t
    updateTime()
    render()
    if (playing) refresh()
  })
}

function rotate(a:number) {
  angle=Math.round(a)
  if (angle>180||angle< -180) angle=((angle+180)%360+360)%360-180
  field('rotation').value=String(angle)
  find('degrees').textContent=angle+'°'
  pressed('front',angle===0)
  pressed('side',Math.abs(angle)===90)
  pressed('backview',Math.abs(angle)===180)
  refresh()
}

function choose(id:State,restart:boolean) {
  state=id
  if (restart) { p=0;previous=0 }
  take.value=id
  const contact=actions[state][3]
  marker.hidden=button('contact').hidden=!contact
  if (contact) marker.style.left='calc('+contact*100+'% + '+(7-16*contact)+'px)'
  let i=0
  for (const item of list.children) item.setAttribute('aria-current',String(states[i++]===id))
  find('count').textContent=index(states.indexOf(state)+1)+tr(' จาก ',' of ')+states.length
  list.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
  updateTime()
  refresh()
}

function localize() {
  document.documentElement.lang=lang?'en':'th'
  const text=(id:string,th:string,en:string)=>{find(id).textContent=tr(th,en)}
  text('title','แท่นหมุน','Turntable')
  document.title=tr('แท่นหมุนของ Let’s Dig','Let’s Dig Turntable')
  text('language','English','ไทย')
  button('language').lang=lang?'th':'en'
  text('take-label','ท่าที่','Action')
  text('both','ทั้งคู่','Both')
  text('raw','ดูโครงเดิม','Baked rig')
  text('front','หน้า','Front')
  text('side','ข้าง','Side')
  text('backview','หลัง','Back')
  text('contact','จังหวะโดน','Contact')
  accessible('actors','ตัวละคร','Character')
  accessible('list','ท่าทั้งหมด','All actions')
  accessible('angles','มุมกล้อง','Camera angle')
  accessible('rotation','หมุนแท่น','Rotate stage')
  accessible('speed','ความเร็ว','Speed')
  accessible('prev','ถอยทีละเฟรม','Back one frame')
  accessible('next','ขยับทีละเฟรม','Forward one frame')
  accessible('time','เลื่อนตามเวลา','Scrub time')
  accessible('stage','ลากหรือกดลูกศรซ้ายขวาเพื่อหมุน','Drag or use left and right arrows to rotate')
  accessible('raw','สลับระหว่างตัวในเกมกับโมเดลที่ฝังท่าทาง','Switch between game character and baked GLB')
  if (!ready) text('load','กำลังเปิดไฟ','Lighting the stage')
  list.replaceChildren()
  take.replaceChildren()
  states.forEach((id,i)=>{
    const option=document.createElement('option')
    option.value=id
    option.textContent=labels[id][lang]
    take.appendChild(option)
    const item=document.createElement('button')
    item.textContent=option.textContent
    item.dataset.id=index(i+1)
    item.onclick=()=>choose(id,true)
    list.appendChild(item)
  })
  choose(state,false)
  play(playing)
}

function seek(next:number) {
  p=sat(next)
  play(false)
  updateTime()
}
function step(n:number) { seek(p+n/(60*actions[state][0])) }
function controls() {
  localize()
  rotate(angle)
  for (const id of actors) {
    pressed(id,actor===id)
    button(id).onclick=()=>{
      actor=id
      for (const x of actors) pressed(x,x===actor)
      refresh()
    }
  }
  take.onchange=()=>choose(take.value as State,true)
  button('language').onclick=()=>{lang=1-lang;localize()}
  field('rotation').oninput=()=>rotate(field('rotation').valueAsNumber)
  field('time').oninput=()=>seek(field('time').valueAsNumber/10000)
  button('front').onclick=()=>rotate(0)
  button('side').onclick=()=>rotate(90)
  button('backview').onclick=()=>rotate(180)
  button('play').onclick=()=>play(!playing)
  button('prev').onclick=()=>step(-1)
  button('next').onclick=()=>step(1)
  button('contact').onclick=()=>seek(actions[state][3]??0)
  pressed('raw',raw)
  let pointer=-1,x=0,yaw=0
  canvas.onpointerdown=e=>{
    if (pointer!==-1||e.button!==0) return
    pointer=e.pointerId;x=e.clientX;yaw=angle
    canvas.setPointerCapture(pointer)
  }
  canvas.onpointermove=e=>{
    if (pointer===e.pointerId) rotate(yaw+(x-e.clientX)*360/Math.max(260,canvas.clientWidth*.78))
  }
  canvas.onlostpointercapture=()=>{ pointer=-1 }
  window.addEventListener('keydown',e=>{
    if (e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement) return
    if (e.code==='Space' && !(e.target instanceof HTMLButtonElement)) play(!playing)
    else if (e.key===',') step(-1)
    else if (e.key==='.') step(1)
    else if (e.key==='ArrowLeft') rotate(angle-5)
    else if (e.key==='ArrowRight') rotate(angle+5)
    else if (e.key==='ArrowUp'||e.key==='ArrowDown') {
      choose(states[(states.indexOf(state)+(e.key==='ArrowUp'?-1:1)+states.length)%states.length],true)
      if (list.contains(document.activeElement)) list.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus()
    } else return
    e.preventDefault()
  })
  prefersReduced.onchange=()=>{if(prefersReduced.matches) play(false)}
  document.addEventListener('visibilitychange',()=>{
    previous=0
    if (document.hidden) {cancelAnimationFrame(frame);frame=0}
    else refresh()
  })
}

async function baked(parent:T.Group,name:Character):Promise<Raw> {
  const {scene,animations}=await new GLTFLoader().loadAsync(asset('/models/'+name+'.glb'))
  const bank=new Player(scene,animations,name)
  scene.visible=false
  parent.add(scene)
  return {model:scene,bank}
}

async function setup() {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.outputColorSpace=T.SRGBColorSpace
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-3,3,1.6,-1.6,.02,44)
  camera.position.set(0,2.79,9)
  camera.lookAt(0,1,0)
  setBooth(scene)
  const left=plinth(scene,0xffc772),right=plinth(scene,0x7bfade)
  const k=group(left.dial),e=group(right.dial)
  const companion=makeEcho(e)
  const [robot]=await Promise.all([makeKubit(k),companion.ready])
  scene.add(robot.lamp)
  const rigs:Raw[]=[]
  async function requestRaw() {
    button('raw').disabled=true
    try {
      if (!rigs.length) rigs.push(...await Promise.all([baked(k,'kubit'),baked(e,'echo')]))
      raw=true
    } catch {
      raw=false
      loader.hidden=false
      loader.textContent=tr('เปิดโมเดลไม่ได้ ลองอีกครั้ง','Rig unavailable. Try again.')
    } finally {
      button('raw').disabled=false
      pressed('raw',raw)
      refresh()
    }
  }
  button('raw').onclick=()=>{
    loader.hidden=true
    if (!raw) void requestRaw()
    else {raw=false;pressed('raw',false);refresh()}
  }
  if (raw) {raw=false;await requestRaw()}
  let width=0,height=0
  const place=(view:View,which:Character,direction:number,stack:boolean)=>{
    view.shell.visible=actor===which||actor==='both'
    const sign=actor==='both'?direction:0
    view.shell.position.set(stack?0:1.64*sign,stack?-1.409*sign:0,0)
    view.dial.rotation.y=-angle*PI/180
  }
  render=()=>{
    const aspect=Math.max(.1,width/Math.max(1,height))
    const stack=aspect<1.064&&actor==='both'
    const wide=actor==='both'&&!stack?3.618:1.953
    const half=Math.max(stack?2.954:1.565,wide/aspect)
    camera.top=half;camera.bottom=-half;camera.left=-half*aspect;camera.right=half*aspect
    camera.updateProjectionMatrix()
    place(left,'kubit',-1,stack)
    place(right,'echo',1,stack)
    robot.root.visible=companion.root.visible=!raw
    robot.lamp.visible=!raw&&left.shell.visible
    for (const {model,bank} of rigs) {
      model.visible=raw
      if (!raw) continue
      bank.begin()
      bank.layer(state,p)
      bank.finish(state,0,38,true)
    }
    if (!raw) {
      const f=poseFrame(state,p)
      const form=state.endsWith('Hammer')?2:state.endsWith('Drill')?1:0
      if (left.shell.visible) robot.update(f,form?samples[form]:undefined)
      if (right.shell.visible) companion.update(f,form?samples[form]:undefined)
    }
    renderer.render(scene,camera)
  }
  function resize() {
    width=Math.max(1,canvas.clientWidth)
    height=Math.max(1,canvas.clientHeight)
    renderer.setPixelRatio(Math.min(2,devicePixelRatio||1,Math.sqrt(2_750_000/(width*height))))
    renderer.setSize(width,height,false)
    refresh()
  }
  new ResizeObserver(resize).observe(canvas)
  ready=true
  loader.hidden=true
  resize()
}
controls()
void setup().catch(()=>{
  loader.hidden=false
  loader.textContent=tr('เปิดแท่นหมุนไม่ได้ เช็ก WebGL แล้วลองใหม่','Check WebGL and reload the turntable.')
})
