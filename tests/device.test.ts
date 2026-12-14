import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scan } from '../src/ui/scan.ts'
import { FramePolicy, type Device } from '../src/ui/device.ts'
import { defaults, applyStored, remap, keyCodes, deviceLang } from '../src/ui/settings.ts'
const laptop=()=>({refresh:144,renderer:'Intel integrated UHD graphics',ram:8,cores:8,touch:false,narrow:false,lowPower:false} as Device)
const english=()=>defaults(false,'en-US',true,false)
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
