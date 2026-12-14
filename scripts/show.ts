import { confirmForge } from './forge-preview.ts'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {player} from './player.ts'
import {BEAT,slots} from '../src/core/beat.ts'
// This is the walk-through from PITCH.md, paced in wall time. The isolated
// origin has neither a live Hall nor a provider. Inspect the queued state.
const lang=process.argv.includes('--en')?'en':'th'
const small=process.argv.includes('--projector')
const id='show-'+lang+(small?'-720':'')
const p=await player(id,small?{width:1280,height:720}:{})
const {state,open,wait,key,click,page,phase,capture,dir,startAudio,stopAudio}=p
const script:object[]=[]
let ok=false,start=0
const at=async(t:number)=>await wait(Math.max(1,start+t*1000-performance.now()))
const act=async(t:number,k:string)=>{await at(t);await key(k)}
const shot=async(t:number,n:string)=>{
  if(t)await at(t)
  const {time,phase,air,low,y,mob,grade,coins,tank,helper,boss,job,heat,audio}=await state()
  const real=+((performance.now()-start)/1000).toFixed(2)
  const off=await capture(n)
  const s={n,real,time:+time.toFixed(3),phase,air:Math.floor(air),low,y,mob:!!mob,grade,coins,tank,helper,boss,job:job?.status,heat:heat.results,off}
  console.log(JSON.stringify(s))
  script.push(s)
  assert.deepEqual(off,[])
  assert.deepEqual(audio.issues,[])
}
async function beat(k='Space',target?:number){
  await page.waitForFunction(({b,t})=>{
    const g=window.__dig.view()
    return t===null ? Math.abs((g.time+.014)/b-Math.round((g.time+.014)/b))<.057:g.time>=t-.022
  },{b:BEAT,t:target??null},{timeout:8000})
  await key(k)
}
try{
  await open(lang)
  const initial=await state()
  assert.ok(initial.stage && initial.strikes===0 && initial.network.status!=='online')
  await key('0',1040)
  await startAudio()
  start=performance.now()
  await act(.42,'Space');await act(1.02,'Space');await act(1.62,'Space');await act(2.22,'Space')
  await shot(4.6,'01-title')
  await act(8.1,'Space');await phase('mine')
  await shot(11.9,'02-echo')
  await act(14.15,'q')
  await shot(14.93,'03-ping')
  await at(19.4)
  for(let i=0;i<3;i++){await beat('s');await wait(360)}
  await shot(21.9,'04-shade')
  await act(23.4,'q')
  await wait(560);await beat()
  if((await state()).mob){await wait(314);await beat()}
  await shot(26.4,'05-win')
  assert.equal((await state()).mob,null)
  await act(36.1,'5')
  await shot(38.23,'06-alarm')
  assert.ok((await state()).low)
  await act(42,'r');await phase('camp')
  await shot(45.3,'07-home')
  assert.equal((await state()).history[0].lost,false)
  await act(51,'t')
  await shot(51.61,'08-counter')
  await act(54.2,'Space')
  await shot(55.97,'09-sold')
  await act(59.1,'u')
  await shot(60.34,'10-tank')
  const visit=(await state()).age
  await act(64.81,'6')
  assert.ok((await state()).age>=visit,'stay at the same counter without a new greeting')
  await act(67.2,'e')
  await shot(68,'11-ears')
  await act(71.2,'f');await phase('forge')
  await at(75.7);await click('audition')
  await at(80);await click('add-0')
  await shot(81.31,'12-alloy')
  await act(88.25,'Space');await phase('fire')
  await confirmForge(page)
  const s=await state()
  for(const n of slots(s.heat)){
    await beat('Space',s.heat.start+n*BEAT+s.latency)
    if(n===3)await shot(94.06,'13-call')
  }
  await phase('quench')
  await shot(99.85,'14-steam')
  await phase('birth')
  const born=await state()
  assert.ok(born.grade>=3 && born.dna)
  await shot(103,'15-birth')
  await at(109.1);await click('sound-pick')
  await act(113,'n')
  const named=await state()
  assert.notDeepEqual(born.name,named.name)
  assert.equal(named.dna,born.dna)
  await shot(114.1,'16-renamed')
  await act(120.5,'9')
  await shot(122.4,'17-seal')
  await at(124.2)
  for(let i=0;i<9&&(await state()).phase==='mine';i++){
    await beat();await wait(301)
  }
  await phase('vista')
  await shot(130.8,'18-city')
  await phase('camp')
  await shot(138.65,'19-banked')
  await act(145.2,'=')
  await phase('birth')
  assert.deepEqual((await state()).dna,named.dna)
  await act(148.1,'e')
  await shot(151.1,'20-queue')
  assert.equal((await state()).job?.status,'retry')
  assert.ok(!(await state()).job?.receipt)
  assert.equal(await page.locator('[data-qr]').count(),0)
  await act(164.2,'h');await phase('hall')
  await shot(166.4,'21-hall')
  assert.equal(await page.locator('.listening-stand').getAttribute('data-source'),'device')
  assert.equal(await page.locator('.stand-title h2').textContent(),named.name![lang])
  assert.equal(await page.locator('.hall-row,.rank,.qr').count(),0)
  await act(172,'q')
  await shot(172.45,'22-signature')
  await page.waitForSelector('.stand-notes .sounding',{timeout:2800})
  await shot(0,'23-answer')
  await at(176.8)
  const seconds=(performance.now()-start)/1000
  await stopAudio('mix')
  assert.ok(seconds<180)
  const h=await state()
  assert.equal(h.tank,1);assert.equal(h.helper,1)
  assert.ok(h.opened)
  assert.equal(h.network.hall?.totalDives??0,0)
  assert.equal(h.network.hall?.totalPicks??0,0)
  console.log('Completed',lang,seconds.toFixed(2),'s with',script.length,'frames. Grade',born.grade,'and both upgrades, no public calls or receipts.')
  ok=true
}finally{
  await writeFile(dir+'/checkpoints.json',JSON.stringify(script,null,2))
  await p.close(ok)
}
