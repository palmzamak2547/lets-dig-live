import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { controls, deposit, transaction } from '../../src/audio/interface.ts'
import { occlusion, replyNotes } from '../../src/audio/spatial.ts'
import { sequence, effectNotes, type Note } from '../../src/audio/score.ts'
import { EMPTY, ROCK } from '../../src/core/mine.ts'
import { ORES } from '../../src/core/dna.ts'

const assets=JSON.parse(readFileSync('public/audio/manifest.json','utf8')).assets
function valid(notes:Note[]){
  assert.ok(notes.length>0)
  for(const n of notes){
    assert.ok(assets[n.id],n.id)
    assert.ok(n.rate>=.25 && n.rate<=4 && Number.isFinite(n.rate))
    assert.ok(n.gain>0 && n.gain<1.45 && n.delay>=0 && Math.abs(n.pan)<=1)
    assert.ok((n.shape?.offset??0)<assets[n.id].duration)
  }
}

test('a single menu detent has one identity and a prompt dry attack',()=>{
  const actions=['settings','resume','back','language','mute','daily','wallet','radio','hum','photo',
    'zone-1','form-0','form-1','form-2','slider-music-70','slider-voice-40','toggle-motion',
    'shop','forge','hall','fire','quick','stones','gift','rename','etch','pick','add-0','sub-0',
    'geoprev','geonext','archive','picks','refresh','page-up','page-down','prev','next']
  const signatures=new Set<string>()
  for(const action of actions) {
    const notes=controls(action)
    valid(notes)
    assert.ok(notes.every(n=>n.bus==='interface'),action)
    assert.ok(notes.some(n=>n.delay===0),action)
    signatures.add(JSON.stringify(notes))
  }
  assert.equal(signatures.size,actions.length)
  for(const id of ['strike','ping','audition','sound-pick','guess-1','tank','helper','sell','sell-0'])assert.deepEqual(controls(id),[])
})

test('a larger haul drops more metal, a collapse skips the reward, sales differ from upgrades',()=>{
  const small=deposit({lost:false,count:1,bonus:0})
  const big=deposit({lost:false,count:16,bonus:1})
  const lost=deposit({lost:true,count:16,bonus:0})
  for(const notes of [small,big,lost])valid(notes)
  assert.ok(big.length>small.length)
  assert.ok(!lost.some(n=>n.id==='coin'||n.id.startsWith('ore')))
  assert.equal(new Set(['tank','helper','sell','sell-3','sell-4'].map(id=>{
    const notes=transaction(id,3)
    valid(notes)
    return JSON.stringify(notes)
  })).size,5)
})

test('the ray crosses the actual wall and ignores the source and ore cells',()=>{
  const wall = new Set(['0:0','4:2','0:4'])
  const listener={x:0,y:0,get:(x:number,y:number)=>wall.has(x+':'+y)?ROCK:EMPTY}
  assert.equal(occlusion(listener,0,4),0)
  assert.equal(occlusion(listener,4,2),0)
  wall.add('2:1')
  const one=occlusion(listener,4,2)
  assert.ok(one>0 && one<1)
  wall.add('1:1')
  assert.ok(occlusion(listener,4,2)>one)
  assert.equal(occlusion(listener,-4,2),0)
  wall.add('0:2')
  assert.equal(occlusion(listener,0,4),one)
  assert.equal(occlusion(listener,0,1),0)
})

test('a buried, distant vein has less edge, retaining its exact pitch, direction and first-frame timing',()=>{
  for(const [i] of ORES.entries()){
    const dry=replyNotes(i,-.37,0,0,0)
    const far=replyNotes(i,-.37,1,0,0)
    const behind=replyNotes(i,-.37,1,.91,0)
    for(const notes of [dry,far,behind]){
      valid(notes)
      assert.equal(notes[0].rate,1)
      assert.equal(notes[0].delay,0)
      assert.equal(notes[0].id,'ore'+i)
      assert.ok(notes.every(n=>n.pan===-.37))
    }
    assert.ok(dry[0].gain>far[0].gain && far[0].gain>behind[0].gain)
    assert.ok(far[0].shape!.lowpass!>behind[0].shape!.lowpass!)
    assert.ok(behind[0].shape!.lowpass!>2*ORES[i].frequency)
  }
})

test('iron and broken rock have a centre impact audible above the PA high-pass',()=>{
  const body=(n:Note)=>n.id==='beat' && n.rate>1.6 && n.rate<3 && n.delay<.04 && n.pan===0
  for(const id of ['rock','anvil','break'] as const)for(const depth of [6,20,36]){
    const notes=effectNotes(id,0,{scene:'boss',time:0,air:1,depth})
    valid(notes)
    assert.ok(notes.some(body),id+' at depth '+depth)
  }
  assert.ok(effectNotes('quench').some(n=>n.id==='brassBreak'))
})

test('recipe choice leaves space for the chord, bells stay on time during firing, the alarm exhales through a filter',()=>{
  const frame={time:0,air:1,scene:'forge'} as const
  const quiet=sequence({...frame,working:false},0)
  const working=sequence({...frame,working:true},0)
  const peak=(notes:Note[])=>Math.max(0,...notes.map(n=>n.gain))
  assert.ok(peak(quiet)<peak(working)/2)
  assert.ok(working.some(n=>n.id==='tick'&&n.delay===0))
  const warning=sequence({...frame,scene:'mine',air:.19},2)
  assert.ok(warning.some(n=>n.id==='breath'&&n.shape?.lowpass))
  assert.ok(warning.some(n=>n.id==='low'&&n.delay>.09))
})
