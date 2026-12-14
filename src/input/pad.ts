export type Direction='left'|'right'|'up'|'down'
export type Control=Direction|'confirm'|'back'|'ping'|'ascend'|'prev'|'next'|'strike'|'language'|'pause'|'mute'|'radio'
const keys:readonly (Control|undefined)[]=['confirm','back','ping','ascend','prev','next','ping','strike','language','pause','radio','mute']
export const direction=(c:Control):c is Direction=>c==='up'||c==='down'||c==='left'||c==='right'
type Snapshot={axes:ReadonlyArray<number>;buttons:ReadonlyArray<{pressed:boolean;value:number}>}

/** Standard gamepad mapping. A held stick may keep digging, but held face
 * buttons must never buy multiple upgrades or skip the next scene. */
export class PadReader {
  private old=0
  private stick?:Direction
  private next=0
  reset(){
    this.old=0
    this.stick=undefined
    this.next=0
  }
  read(s:Snapshot,now:number,press:(control:Control,repeat?:boolean)=>void){
    let mask=0
    for(let i=0;i<16;i++){
      const b=s.buttons[i]
      if(b&&(b.pressed||b.value>.58))mask|=1<<i
    }
    const start=mask&~this.old
    this.old=mask
    const x=s.axes[0]||0,y=s.axes[1]||0
    const dead=this.stick?.36:.56
    const axis=Math.max(Math.abs(x),Math.abs(y))<dead?undefined:
      Math.abs(x)>Math.abs(y)?x<0?'left':'right':y<0?'up':'down'
    const dir:Direction|undefined=mask&4096?'up':mask&8192?'down':mask&16384?'left':mask&32768?'right':axis
    if(start&4095){
      // One edge per poll prevents a chord from confirming on two scenes.
      for(let i=0;i<keys.length;i++)if(start&(1<<i)){
        this.stick=dir
        this.next=now+310
        press(keys[i]!)
        return
      }
    }
    if(dir&&(this.stick!==dir||now>=this.next)){
      const repeat=this.stick===dir
      this.next=now+(repeat?154:327)
      this.stick=dir
      press(dir,repeat)
    }
    this.stick=dir
  }
}

type Option=HTMLElement & {disabled?:boolean}
const code=(item:Option)=>item.dataset.do??item.dataset.var??item.dataset.ask
const initial:Record<string,string[]>={camp:['dive'],birth:['dive'],shop:['sell','forge'],forge:['fire','audition'],
  geode:['shake','strike','forge'],hall:['play-0','first-0','archive','picks'],pause:['resume'],radio:['ping','memory']}
const select='button[data-do]:enabled,input[data-var]:enabled,select[data-var]:enabled'

/** Focus is retained by action name, not element identity. Reading a new Hall
 * page or changing an alloy replaces nodes while the controller is active. */
export class PadMenu {
  private name=''
  private active?:Option
  private scene=''
  private list(){
    const root=document.getElementById(this.scene==='pause'?'options':this.scene==='radio'?'radio':'panel')
    const warning=root?.querySelector('.caution')
    if(warning)return Array.from(warning.querySelectorAll<Option>(select))
    const items=this.scene==='radio'?'button[data-ask]':select
    const controls=Array.from(root?.querySelectorAll<Option>(items)??[])
    // The optional update sits in the camp toolbar. It must never steal
    // initial focus or become the default action on a controller.
    if(this.scene==='camp'){
      const update=document.querySelector<Option>('#bar [data-do="update"]:enabled')
      if(update)controls.push(update)
    }
    return controls.filter(el=>
      !el.classList.contains('ore-name')&&el.offsetWidth&&el.offsetHeight&&getComputedStyle(el).visibility==='visible')
  }
  private set(el?:Option){
    if(el===this.active)return
    this.active?.classList.remove('pad-focus')
    this.active=el
    if(!el)return
    this.name=code(el)??''
    el.classList.add('pad-focus')
    el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  clear(){
    this.set()
    this.scene=this.name=''
  }
  paint(scene:string){
    if(this.scene!==scene){
      this.clear()
      this.scene=scene
    }
    if(!(scene in initial)||this.active?.isConnected&&!this.active.disabled)return
    const items=this.list()
    if(!items.length)return
    const names=[this.name,...initial[scene]]
    this.set(names.map(k=>items.find(e=>code(e)===k)).find(Boolean)??items[0])
  }
  choose(){
    return this.active?.dataset.do
  }
  ask(){
    // Radio shortcuts never reach its separate microphone consent button.
    if(this.scene==='radio'&&this.active?.isConnected&&this.active.dataset.ask)this.active.click()
  }
  move(c:Control){
    const el=this.active
    if(!el)return
    if(c==='prev'||c==='next'){
      const list=this.list(),i=list.indexOf(el)
      if(i>=0)this.set(list[(i+(c==='next'?1:-1)+list.length)%list.length])
      return
    }
    if(!direction(c))return
    const horizontal=c==='left'||c==='right'
    const sign=c==='down'||c==='right'?1:-1
    if(horizontal&&el instanceof HTMLInputElement){
      const by=el.dataset.var==='latency'?10:5
      if(sign>0)el.stepUp(by)
      else el.stepDown(by)
      el.dispatchEvent(new Event('input',{bubbles:true}))
      return
    }
    if(horizontal&&el instanceof HTMLSelectElement){
      el.selectedIndex=(el.selectedIndex+el.length+sign)%el.length
      el.dispatchEvent(new Event('input',{bubbles:true}))
      return
    }
    const origin=el.getBoundingClientRect()
    let best:Option|undefined,min=Infinity
    for(const b of this.list()){
      if(b===el)continue
      const r=b.getBoundingClientRect()
      const dx=(r.left+r.right-origin.left-origin.right)/2
      const dy=(r.top+r.bottom-origin.top-origin.bottom)/2
      const forward=(horizontal?dx:dy)*sign
      if(forward<=3)continue
      const side=Math.abs(horizontal?dy:dx)
      const excess=Math.max(0,side-(horizontal?r.height+origin.height:r.width+origin.width)*.44)
      const cost=forward+side*.42+excess*2.8
      if(cost<min){min=cost;best=b}
    }
    if(best)this.set(best)
  }
}

export function boundControl(button:Control,map:Record<Control,Control>):Control{
  for(const key in map)if(map[key as Control]===button)return key as Control
  return button
}

// Keep one edge detector for the loading stamp and the 3D game. A held
// button must not generate another press when the second handler takes over.
export function pollPads(){
  const reader=new PadReader()
  let enabled=false,index=-1,blocked=false
  function listen(){
    if(blocked||!navigator.getGamepads)return
    try{
      const pads=navigator.getGamepads()
      enabled=false
      for(const p of pads)if(p?.connected&&p.mapping==='standard'){enabled=true;break}
    }catch{blocked=true}
  }
  listen()
  window.addEventListener('gamepadconnected',listen)
  window.addEventListener('gamepaddisconnected',()=>{reader.reset();index=-1;listen()})
  return (now:number,press:(key:Control,repeat?:boolean)=>void)=>{
    if(!enabled||blocked||document.hidden||!document.hasFocus())return
    let pads:ReturnType<typeof navigator.getGamepads>
    try{pads=navigator.getGamepads()}catch{blocked=true;return}
    for(const p of pads){
      if(!p?.connected||p.mapping!=='standard')continue
      if(p.index!==index){
        if(!p.buttons.some(b=>b.pressed)&&!p.axes.slice(0,2).some(n=>Math.abs(n)>.58))continue
        reader.reset()
        index=p.index
      }
      reader.read(p,now,press)
      return
    }
  }
}
