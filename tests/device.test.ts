import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scan } from '../src/ui/scan.ts'
import { canvasExtent, FramePolicy, type Device } from '../src/ui/device.ts'
import { defaults, applyStored, remap, keyCodes, deviceLang } from '../src/ui/settings.ts'
const laptop=()=>({refresh:144,renderer:'Intel integrated UHD graphics',ram:8,cores:8,touch:false,narrow:false,lowPower:false} as Device)
const english=()=>defaults(false,'en-US',true,false)
test('touch graphics preserve the whole drawing budget when rotated, from small phones to large tablets',()=>{
  for(const [width,height,dpr] of [[360,640,2],[390,844,3],[820,1180,2],[1024,1366,2]]){
    const d={...laptop(),touch:true,narrow:width<610,dpr,portrait:true}
    const q=new FramePolicy(d,english(),()=>{})
    let last=0
    for(const quality of ['low','medium','high','ultra']){
      q.set('quality',quality)
      const frame=canvasExtent(width,height,dpr,q.touchEdge)
      const rotated=canvasExtent(height,width,dpr,q.touchEdge)
      assert.deepEqual([frame.width,frame.height],[rotated.height,rotated.width])
      assert.ok(frame.width<=width*dpr&&frame.height<=height*dpr)
      assert.ok(frame.height<=1920&&frame.height*frame.width<=1920*1080+1920)
      const samples=Math.round(frame.width*q.scale)
      assert.ok(samples>=width*.86 && (quality==='ultra'?samples===last:samples>last))
      if(quality==='low' && width<=820)assert.ok(samples>=width)
      if(quality==='medium')assert.ok(samples>=width)
      last=samples
    }
  }
})

test('attaching a trackpad keeps the tablet rendering budget without forcing touch controls',()=>{
  const d={...laptop(),touch:false,hover:true,pointers:5,dpr:2,portrait:true}
  const q=new FramePolicy(d,english(),()=>{})
  q.set('quality','low')
  assert.equal(q.touchEdge,1600)
  assert.equal(q.limit,60)
  assert.equal(q.smoothEdges,true)
  assert.equal(d.touch,false)
  q.set('preset','saver')
  assert.equal(q.smoothEdges,false)
  assert.equal(q.limit,30)
})

test('high refresh phones respect the gameplay budget even before the display scan or with a stale reading',()=>{
  for(const refresh of [0,60,90,120,144,165]){
    const d={...laptop(),touch:true,narrow:true,dpr:3,refresh}
    const q=new FramePolicy(d,english(),()=>{})
    const panel=Math.max(120,refresh)
    assert.equal(q.limit,60)
    let draws=0
    for(let i=1;i<=panel*10;i++)if(q.tick(i*1000/panel))draws++
    assert.ok(Math.abs(draws-600)<=1,refresh+' Hz estimate, '+draws+' draws')
    assert.equal(q.scale,.75)
    d.lowPower=true
    q.configure()
    assert.equal(q.limit,30)
  }
})

test('a paused phone rests at 30 without reducing quality, biasing samples or erasing a manual override',()=>{
  const d={...laptop(),touch:true,narrow:true,dpr:3,refresh:120}
  const p=english(),q=new FramePolicy(d,p,()=>assert.fail('rollback'))
  let frame=0
  function run(seconds:number,paused:boolean){
    let count=0
    for(let i=0;i<seconds*120;i++){
      const at=++frame*1000/120
      if(q.tick(at,false,paused)){q.sample(at,true);count++}
    }
    return count
  }
  assert.equal(run(4,false),240)
  const initial=q.scale
  assert.equal(run(40,true),1200)
  assert.equal(q.fps,30)
  assert.equal(q.samples[0],60)
  assert.equal(q.scale,initial)
  assert.equal(q.changes,0)
  q.set('fps','120')
  assert.equal(q.baseline,60)
  assert.equal(q.limit,120)
  assert.equal(q.autoLimit,60)
  assert.equal(run(2,true),240,'preview at the selected rate')
  run(10,true)
  assert.equal(q.seconds,0)
  assert.equal(run(2,true),60)
  assert.ok(q.tick((frame+.1)*1000/120,true,true),'respond immediately to a tap')
  assert.equal(run(2,false),240)
  assert.equal(p.fps,'120')
  q.set('preset','saver')
  assert.equal(run(2,false),60)
})

test('adaptive touch scaling can still retreat on sustained overload, then recover without changing a pinned setting',()=>{
  const d={...laptop(),touch:true,narrow:true,dpr:3,refresh:60}
  const q=new FramePolicy(d,english(),()=>{})
  assert.equal(q.tier,0)
  const scale=q.scale
  let t=1
  const feed=(frames:number,hz:number)=>{for(let i=0;i<frames;i++)q.sample(t+=1000/hz,true)}
  feed(480,22)
  assert.ok(q.scale<.55 && q.scale>=.49)
  assert.equal(q.smoothEdges,false)
  feed(3700,60)
  assert.ok(q.scale>=scale)
  assert.ok(q.smoothEdges)
  d.lowPower=true
  q.configure()
  assert.equal(q.touchEdge,1280)
  assert.equal(q.limit,30)
  q.set('preset','saver')
  assert.equal(q.scale,.56)
  d.lowPower=false
  q.set('quality','medium')
  q.set('resolution','85')
  feed(240,44)
  assert.equal(q.scale,.85)
  assert.equal(q.tier,1)
})

test('a struggling phone rechecks its gameplay budget after a sustained recovery',()=>{
  for(const refresh of [60,120]){
    const d={...laptop(),touch:true,narrow:true,dpr:3,refresh}
    const q=new FramePolicy(d,english(),()=>{})
    let now=1
    const run=(hz:number,seconds:number)=>{
      for(let i=0;i<hz*seconds;i++){
        now+=1000/hz
        if(q.tick(now))q.sample(now,true)
      }
    }
    run(19,48)
    assert.equal(q.limit,30)
    run(refresh,5)
    assert.equal(q.limit,30,'avoid repeated bursts as soon as the load falls')
    run(refresh,90)
    assert.equal(q.limit,60)
    assert.ok(q.scale>=.75)
  }
})

test('the desktop projector still uses the measured render heights',()=>{
  const q=new FramePolicy(laptop(),english(),()=>{})
  for(const [quality,height] of [['low',621],['medium',778],['high',1080],['ultra',1080]] as const){
    q.set('quality',quality)
    const frame=canvasExtent(1536,864,1.25,q.touchEdge)
    assert.deepEqual(frame,{width:1920,height:1080})
    assert.equal(Math.round(frame.height*q.scale),height)
  }
})
test('a stable refresh estimate survives upload gaps and supports unusual panel rates',()=>{
  for(const hz of [60,90,120,144,165]){
    const scan=new Scan()
    let t=1
    for(let i=0;i<210;i++){t+=i%13===0?118:1000/hz;scan.tick(t)}
    assert.equal(scan.fps,hz)
  }
})
test('Thai locales and live Auto use current capabilities without overriding a pinned setting',()=>{
  assert.equal(deviceLang('th-TH'),'th')
  assert.equal(deviceLang('en-TH'),'en')
  const auto=english()
  assert.equal(auto.lang,'en')
  const thai=defaults(false,'th-TH',false,true)
  assert.ok(!thai.motion&&thai.contrast)
  const recollected=applyStored(thai,JSON.parse(JSON.stringify(auto)))
  assert.equal(recollected.lang,'th')
  assert.equal(recollected.motion,false)
  auto.manual.lang=true
  auto.manual.flash=true
  const pinned=applyStored(defaults(false,'th',false,true),auto)
  assert.equal(pinned.lang,'en')
  assert.equal(pinned.flash,true)
  assert.equal(pinned.motion,false)
  const old=applyStored(english(),{lang:'th',motion:false,quality:'ultra'})
  assert.ok(old.manual.motion&&old.manual.lang)
  assert.equal(old.quality,'ultra')
})
test('rebinding swaps keys, rejects stored actions outside the supported set, and round trips',()=>{
  const s=english()
  remap(s.keys,'strike','KeyQ')
  assert.equal(s.keys.ping,'Space')
  assert.equal(s.keys.strike,'KeyQ')
  remap(s.pad,'ping','ascend')
  assert.equal(s.pad.ascend,'ping')
  const copy=applyStored(english(),JSON.parse(JSON.stringify(s)))
  assert.deepEqual(copy.keys,s.keys)
  assert.deepEqual(copy.pad,s.pad)
  copy.keys.up='Escape'
  assert.equal(applyStored(english(),copy).keys.up,keyCodes.up)
})
test('every manual tier stays fixed, except a real ten-second deficit returns to the previous choice',()=>{
  let reversions=0
  const s=english(),q=new FramePolicy(laptop(),s,()=>{reversions++})
  let t=1500
  const frames=(n:number,dt:number)=>{for(let i=0;i<n;i++)q.sample(t+=dt,true)}
  q.set('quality','medium')
  frames(920,13)
  assert.equal(q.seconds,0)
  q.set('quality','ultra')
  frames(108,50)
  assert.equal(reversions,0)
  frames(82,50)
  assert.equal(q.tier,3)
  assert.equal(reversions,0)
  frames(19,50)
  assert.equal(s.quality,'medium')
  assert.equal(q.tier,1)
  assert.equal(reversions,1)
  q.set('quality','high')
  frames(172,50)
  frames(650,16)
  assert.equal(s.quality,'high')
  assert.equal(q.seconds,0)
  assert.equal(reversions,1)
  q.set('quality','low')
  frames(2000,7)
  assert.equal(q.tier,0)
})
test('display pacing respects 30 to 165 Hz targets, force-draw for input, and heat recovery',()=>{
  const s=english(),d=laptop(),q=new FramePolicy(d,s,()=>{})
  for(const [hz,screen] of [[30,90],[60,120],[60,144],[120,120],[90,165],[144,165],[165,165]]){
    d.refresh=screen
    q.set('fps',String(hz))
    let n=0
    for(let i=1;i<screen*10;i++)if(q.tick(i*1000/screen))n++
    assert.ok(Math.abs(n-hz*10)<3,hz+' '+screen+' '+n)
    assert.ok(q.tick(10000,true))
  }
  q.set('preset','auto')
  const w=q.scale
  for(let i=0;i<92;i++)q.sample(100+i*41,true)
  assert.ok(q.scale<w)
  for(let i=0;i<4800;i++)q.sample(4020+i*6.1,true)
  assert.ok(q.tier>0&&q.scale>=w)
  d.lowPower=true
  q.configure()
  assert.equal(q.limit,30)
  assert.equal(q.tier,0)
  q.set('quality','high')
  assert.equal(q.tier,2)
})
test('auto pace reserves display time for a busy compositor without changing a pinned resolution',()=>{
  const d=laptop(),p=english()
  d.refresh=165
  p.resolution='100'
  p.quality='ultra'
  const q=new FramePolicy(d,p,()=>{})
  let now=100
  const deliver=(fps:number,seconds:number)=>{
    for(let i=0;i<fps*seconds;i++)q.sample(now+=1000/fps,true)
  }
  deliver(93,3)
  assert.ok(q.limit>=80&&q.limit<=85)
  assert.equal(q.scale,1)
  assert.equal(q.tier,3)
  deliver(81,8)
  assert.ok(q.limit>=80&&q.limit<=85,'a stable target does not oscillate back to 165')
  q.set('fps','120')
  deliver(73,4)
  assert.equal(q.limit,120)
  q.set('fps','auto')
  deliver(164,3)
  assert.equal(q.limit,165)
  deliver(63,4)
  assert.equal(q.limit,66,'use alternating two and three refresh intervals instead of an unstable 60 on a 165Hz display')
})
