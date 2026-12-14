import assert from 'node:assert/strict'
import test from 'node:test'
import { ORES } from '../../src/core/dna.ts'
import { CLIMB, DigGame } from '../../src/core/game.ts'
import { fresh } from '../../src/core/profile.ts'
import { effectNotes, sequence, strikesAt, type Note, type SoundFrame } from '../../src/audio/score.ts'
import { melody, musicGain } from '../../src/audio/theme.ts'

const mine:SoundFrame={scene:'mine',time:0,air:1,depth:1}
const phrase=(f:SoundFrame,first=0)=>Array.from({length:32},(_,i)=>melody(f,first+i)).flat()
const regions=[1,7,21]
const semitone=(n:Note)=>ORES[Number(n.id.slice(3))].pitch+Math.round(12*Math.log2(n.rate))
const playable=(n:Note)=>n.bus==='music'&&n.rate>=.25&&n.rate<=4&&n.gain>0&&n.gain<=.4

test('each region answers a different phrase, builds a combo and quickens in pursuit',()=>{
  for(const [zone,depth] of regions.entries()){
    const frame={...mine,depth}
    const walk=phrase(frame),answer=phrase(frame,32)
    const combo=phrase({...frame,combo:4}),chase=phrase({...frame,threat:.7})
    const boss={...frame,scene:'boss' as const}
    const finish=phrase({...boss,layers:strikesAt(depth)-2})
    assert.notDeepEqual(walk.map(semitone),answer.map(semitone))
    assert.deepEqual(walk,phrase(frame,64))
    assert.ok(combo.length>walk.length && chase.length>walk.length && finish.length>phrase(boss).length)
    assert.ok([...walk,...answer,...combo,...chase,...finish].every(n=>playable(n)&&Math.floor(Number(n.id.slice(3))/4)===zone))
  }
  assert.notDeepEqual(phrase({...mine,scene:'shop'}).map(semitone),phrase(mine).map(semitone))
})

test('sonar, forge timing, story and inspection leave the lead silent',()=>{
  for(const scene of ['cold','forge','hall','birth','surface','vista'] as const)
    assert.deepEqual(phrase({...mine,scene}),[])
  for(const quiet of [{paused:true},{listening:true},{ascending:true},{air:0}])
    assert.deepEqual(phrase({...mine,...quiet,combo:6,threat:1}),[])
  assert.equal(musicGain(mine),1)
  assert.ok(musicGain({...mine,listening:true})<.5)
  assert.ok(musicGain({...mine,air:.1})<musicGain({...mine,air:.3}))
  assert.ok(sequence({...mine,air:.1},0).some(n=>n.id==='low'&&n.bus==='effects'))
  assert.deepEqual(sequence({...mine,air:.1,ascending:true},0),[])
})

test('each possible trio can sing the return at pitch without clipping playback rate',()=>{
  for(let i=0;i<10;i++)for(let j=i+1;j<11;j++)for(let k=j+1;k<12;k++){
    const bag=ORES.map((_,id)=>Number([i,j,k].includes(id)))
    const [whoosh,...notes]=effectNotes('return',0,{...mine,ascending:true,homeSong:true,bag})
    assert.equal(whoosh.id,'whoosh')
    assert.notEqual(whoosh.bus,'music')
    assert.deepEqual(notes.map(semitone),[0,4,7,12,16,19,12])
    assert.deepEqual(new Set(notes.map(n=>n.id)),new Set([i,j,k].map(id=>'ore'+id)))
    assert.ok(notes.every((n,p)=>playable(n)&&n.delay<CLIMB&&n.delay>(notes[p-1]?.delay??0)))
  }
})

test('only a boarded lift with a core and three kinds of ore unlocks the extended return',()=>{
  for(const count of [2,3,4])for(const shadow of [0,1]){
    const game=new DigGame(fresh(482))
    game.phaseTo('camp')
    game.dive()
    game.bag.fill(3,0,count)
    game.shadow=shadow
    assert.equal(game.homeSong,false)
    game.climb()
    game.climb()
    const secret=count>=3&&shadow>0
    assert.equal(game.homeSong,secret)
    assert.equal(game.events.filter(e=>e.type==='fx'&&e.id==='return').length,1)
    const notes=effectNotes('return',0,{...mine,ascending:true,homeSong:game.homeSong,bag:game.bag})
    assert.equal(notes.length,secret?8:4)
    game.tick(CLIMB+.01)
    assert.equal(game.homeSong,false)
    assert.equal(game.p.shadows,shadow)
  }
})
