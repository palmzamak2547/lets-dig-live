import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { AURAS, auraOf } from '../src/core/aura.ts'
import { hash } from '../src/core/dna.ts'
import { fresh } from '../src/core/profile.ts'
import { DigGame } from '../src/core/game.ts'
import { slots, BEAT } from '../src/core/beat.ts'
import { profileSlot } from '../src/core/day.ts'
import { snapshot, readSnapshot } from '../src/storage/snapshot.ts'
import { pickaxe } from '../src/world/tools.ts'
import { moveAura } from '../src/world/aura.ts'
import { disposeObject } from '../src/world/kit.ts'

const slot={key:profileSlot(false,''),stage:false,day:''}
const forge=(seed:number)=>{
  const g=new DigGame(fresh(seed))
  g.strikes=4
  g.p.stock[0]=6
  g.phaseTo('camp')
  g.forge()
  return g
}

test('Rare auras are exclusive for grades III to V with the displayed odds',()=>{
  const counts=[0,0,0,0]
  const dna=forge(12).dna(3)
  for(let seed=0;seed<100000;seed++){
    dna.seed=hash(seed)
    counts[auraOf(dna)?.level??0]++
  }
  assert.deepEqual(AURAS.map(a=>a.odds),[8,2,.5])
  assert.deepEqual(counts,[89405,8043,2045,507])
})

test('A quick forge never rolls a halo even if the seed would qualify',()=>{
  const g=forge(6)
  assert.equal(auraOf(g.dna(3))?.level,3)
  g.p.tuned=true
  g.startFire(true)
  assert.equal(auraOf(g.pick!.dna),undefined)
})

test('A perfect forge reveals the same aura after quench, rename, transfer and redisplay',()=>{
  for (const [level,seed] of [0,17,5,6].entries()){
    const g=forge(seed)
    g.startFire()
    for(const n of slots(g.heat)){
      g.tick(g.fireStart+n*BEAT-g.time)
      g.hammer()
    }
    g.tick(g.fireStart+15.1*BEAT-g.time)
    assert.equal(g.phase,'quench')
    assert.equal(g.pick!.dna.grade,4)
    assert.equal(g.p.coins,7)
    assert.equal(auraOf(g.pick!.dna)?.level??0,level)
    const saved=snapshot(g,slot)
    for (const transfer of [true,false]){
      const {game}=readSnapshot(saved,slot,transfer)
      game.tick(3)
      game.rename()
      assert.equal(game.pick!.reroll,1)
      assert.equal(auraOf(game.pick!.dna)?.level??0,level)
      for(const form of [0,1,2]){
        const projected=pickaxe(new Group(),{...game.pick!.dna,form},true)
        const halo=projected.getObjectByName('aura')
        assert.equal(!!halo,level!==0)
        moveAura(projected,1)
        if(halo)assert.ok(halo.rotation.z>0)
        moveAura(projected,0)
        if(halo)assert.equal(halo.rotation.z,0)
        disposeObject(projected)
      }
    }
  }
})
