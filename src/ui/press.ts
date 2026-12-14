// A stroke compresses the spring, the lever rebounds, then settles.
// Only translate, scale, rotation and opacity change on a moving plate.
// The incoming panel accepts input at its destination from the first frame.
let pointerX=.5,pointerY=.75,last=-Infinity
const anchors=new WeakMap<HTMLElement, {x:number;y:number}>()
export function pressAt(x:number,y:number){
  pointerX=x/innerWidth;pointerY=y/innerHeight;last=performance.now()
}
function body(el:HTMLElement){
  return el.querySelector<HTMLElement>('.shop-panel,.forge-panel,.hall.panel,.settings,.geode-panel,.collapse-title,.birth-title,.camp-label')
}
// Portrait sheets can occupy the full width of the screen. Move inside
// each plate's own footprint, including the rebound and the exit.
// At full travel the scale leaves 42% on each side. Limit translation to 30%
// so even the rotated corners of a tall sheet fit inside the remaining space.
export function platePose(x:number,y:number,k:number){
  const shift=(v:number)=>Math.max(-.30,Math.min(.30,v))
  return {
    translate:(shift(x)*100*k)+'% '+(shift(y)*100*k)+'%',
    rotate:(shift(x)*8*k)+'deg',
    scale:1-.84*Math.abs(k),
  }
}
function travel(el:HTMLElement,reverse:boolean){
  const mark=anchors.get(el)
  if(!mark||!el.animate)return
  const right=el.matches('.shop-panel,.forge-panel,.geode-panel,.settings')
  const destX=right&&innerWidth>innerHeight?.75:.5
  const destY=right&&innerHeight>innerWidth?.698:el.matches('.camp-label,.birth-title')?.21:.5
  const frame=(k:number,opacity:number,offset:number)=>{
    const {translate,rotate,scale}=platePose(mark.x-destX,mark.y-destY,k)
    return {transform:'translate('+translate.replace(' ',',')+') rotate('+rotate+') scale('+scale+')',opacity,offset}
  }
  const frames=reverse?[frame(0,1,0),frame(.09,.8,.41),frame(.81,0,1)]:
    [frame(.54,.18,0),frame(.055,.98,.28),frame(-.016,1,.465),frame(.005,1,.717),frame(0,1,1)]
  const duration=reverse?116:151
  // Compose inside the existing CSS transform. Individual scale and rotate
  // properties would also move the half-width offset used for centring.
  el.animate(frames.map(({transform,offset})=>({transform,offset})),{duration,composite:'add'})
  return el.animate(frames.map(({opacity,offset})=>({opacity,offset})),{duration})
}
export function setPlate(root:HTMLElement,animate:boolean,opening=true){
  const el=body(root)
  if(!el||!animate)return
  // Keep the same hinge when the contents change on a purchase or translation.
  if(opening||!anchors.has(root))anchors.set(root,performance.now()-last>450?{x:.5,y:.65}:{x:pointerX,y:pointerY})
  anchors.set(el,anchors.get(root)!)
  if(opening)travel(el,false)
}
export function liftPlate(root:HTMLElement,animate:boolean){
  if(!animate)return
  const el=body(root)
  if(!el||!anchors.has(el)||el.classList.contains('camp-label'))return
  // Remove all interactive descendants from navigation immediately. There is
  // only one outgoing plate and it is never part of the incoming hit area.
  const f=travel(el,true)
  if(!f)return
  const old=document.querySelector('.retired')
  if(old)old.remove()
  el.classList.add('retired')
  el.inert=true
  el.setAttribute('aria-hidden','true')
  el.querySelectorAll('[id],[data-do]').forEach(c=>{c.removeAttribute('id');c.removeAttribute('data-do')})
  document.getElementById('hud')!.append(el)
  f.onfinish=f.oncancel=()=>el.remove()
}

// A purchase changes the stamped amounts, not the control under the key
// or pointer. Compare inert markup only on the local, text-entry-free panels.
// Keep the live receipt (owned by messages), focus, scroll and unmodified SVG.
function reconcile(parent:Node,fresh:Node){
  let next=parent.firstChild
  for(const want of Array.from(fresh.childNodes)){
    if(!next){parent.appendChild(want);continue}
    const here=next
    next=here.nextSibling
    if(here.isEqualNode(want))continue
    if(here.nodeName!==want.nodeName||here instanceof Element&&want instanceof Element&&here.getAttribute('data-do')!==want.getAttribute('data-do')){
      parent.replaceChild(want,here)
    }else if(here instanceof Element&&want instanceof Element){
      if(here.id==='purchase'&&want.id==='purchase'||here.hasAttribute('data-read')&&here.getAttribute('data-read')===want.getAttribute('data-read'))continue
      for(const a of Array.from(here.attributes))if(!want.hasAttribute(a.name))here.removeAttribute(a.name)
      for(const a of Array.from(want.attributes))if(here.getAttribute(a.name)!==a.value)here.setAttribute(a.name,a.value)
      reconcile(here,want)
      if(here instanceof HTMLSelectElement&&want instanceof HTMLSelectElement&&here.value!==want.value)here.value=want.value
    }else here.nodeValue=want.nodeValue
  }
  while(next){const old=next;next=old.nextSibling;old.remove()}
}
export function refreshMetal(root:HTMLElement,markup:string){
  const fragment=document.createElement('template')
  fragment.innerHTML=markup
  reconcile(root,fragment.content)
}

const rolls=new WeakMap<HTMLElement,number>()
const metals=new Map<string,number>()
export function rollValues(root:HTMLElement,motion:boolean){
  root.querySelectorAll<HTMLElement>('[data-value]').forEach(label=>{
    const id=label.dataset.value!,end=Number(label.textContent)
    const start=label.hasAttribute('data-start')?0:metals.get(id)
    metals.set(id,end)
    const run=(rolls.get(label)??0)+1
    rolls.set(label,run)
    if(!motion||start===undefined||start===end||!Number.isSafeInteger(end))return
    const born=performance.now()
    const step=(now:number)=>{
      if(!label.isConnected||rolls.get(label)!==run)return
      const t=Math.min(1,Math.max(0,(now-born)/190))
      const value=Math.round(end+(start-end)*(1-t)**3)
      if(label.textContent!==String(value))label.textContent=String(value)
      if(t<1)requestAnimationFrame(step)
    }
    if(Math.abs(end-start)>1)requestAnimationFrame(step)
    label.animate?.([{translate:'0 2px'},{translate:'0 -2px',offset:.32},{translate:'0 0'}],{duration:175})
  })
}
