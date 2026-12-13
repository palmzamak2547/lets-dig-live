import assert from 'node:assert/strict'
import test from 'node:test'
import { DigGame, CLIMB, TANK_PRICES, LINK_COSTS } from '../src/core/game.ts'
import { blank, fresh, restore, validProfile } from '../src/core/profile.ts'
import { BEAT } from '../src/core/beat.ts'
import { at, BOTTOM, CHIME_END, EDGE, EMPTY, SEAL, SEALS, ROWS, capacity, tankRate, coreSample, echoPeriod, pingReach, voiceFloor, requiredPower } from '../src/core/mine.ts'
import { ORES, FORMS, chord, firstWords, nameOf, stats, sum, type DNA } from '../src/core/dna.ts'
import { journey } from '../scripts/descent.ts'

function pure(id:number,form=0,grade=5,seed=3):DNA {
  const alloy=blank()
  alloy[id]=16
  return {alloy,form,grade,seed,version:2}
}
function pit(form:number,seals=0,ore=11){
  const p=fresh(246)
  p.met=true;p.seals=seals;p.opened=seals>0;p.tank=4
  p.picks.push({dna:pure(ore,form),reroll:0})
  p.equipped=0
  const game=new DigGame(p)
  game.phaseTo('camp')
  game.dive()
  return game
}

test('v1 profiles keep rerolled names, mines and kit. Damaged extended saves cannot crash boot',()=>{
  const p=fresh(431)
  const dna:DNA={version:1,grade:2,form:0,seed:4294967295,alloy:[1,2,11,2]}
  const old={...p,seals:undefined,opened:true,met:true,picks:[{dna,reroll:32}],equipped:0,
    tank:1,helper:1,stock:[1,2,3,4],flawless:[1,2,1,0],cleared:[at(0,6)]}
  const result=restore(JSON.stringify(old),77)
  assert.ok(validProfile(result))
  assert.equal(result.seed,431)
  assert.equal(result.seals,1)
  assert.equal(sum(result.stock),10)
  assert.equal(result.stock.length,12)
  assert.equal(result.stock[11],0)
  assert.deepEqual(result.picks,old.picks)
  const game=new DigGame(result)
  assert.equal(game.get(0,6),EMPTY)
  assert.equal(game.get(0,CHIME_END),EMPTY)
  assert.equal(game.get(0,SEALS[1]),SEAL)
  assert.deepEqual(game.tool,stats(dna))
  for(const bad of [{seals:5},{opened:false},{stock:[1,2,3,4]},{tank:4.5},{helper:-1},{cleared:[-1]}]){
    assert.deepEqual(restore(JSON.stringify({...result,...bad}),77),fresh(77))
  }
})

test('all ore tones are distinct and concert pitched. All 12 × 3 forms have bilingual identities',()=>{
  assert.equal(new Set(ORES.map(o=>(o.pitch+12)%12)).size,12)
  for(const [i,ore] of ORES.entries()){
    assert.ok(Math.abs(ore.frequency-440*2**((ore.pitch-9)/12))<.001)
    for(const form of FORMS.keys()){
      const d=pure(i,form)
      assert.equal(chord(d.alloy),'purity')
      for(const line of [ore,nameOf(d),firstWords(d)]){
        assert.match(line.th,/[ก-๙]/u)
        assert.match(line.en,/[a-z]/i)
      }
    }
  }
  for(let i=0;i<12;i++)for(let j=i+1;j<12;j++){
    const w=blank();w[i]=8;w[j]=8
    const interval=Math.abs(ORES[i].pitch-ORES[j].pitch)%12
    assert.equal(chord(w),[3,4,5,7,8,9].includes(interval)?'harmony':'discord')
  }
})

test('pick, drill and hammer cut one, two and three tiles. A seal always needs its own beat',()=>{
  for(const form of [0,1,2]){
    const g=pit(form)
    g.dig(0,1)
    assert.equal(g.y,form===1?2:1)
    assert.equal(g.get(0,1),EMPTY)
    assert.equal(g.get(0,2)===EMPTY,form===1)
    for(const x of [-1,1])assert.equal(g.get(x,1)===EMPTY,form===2)
    assert.equal(g.events.filter(e=>e.type==='impact'&&e.broke).length,form+1)
    if(form!==0)assert.ok(g.cap-g.air>g.tool.strikeAir*tankRate(4)*1.5)
    for(let zone=0;zone<3;zone++){
      const near=pit(form,zone)
      const seal=SEALS[zone]
      near.y=seal-2
      near.dig(0,1)
      assert.equal(near.y,seal-1)
      assert.ok(near.atBoss)
      assert.equal(near.bossHits,0)
      assert.equal(near.get(0,seal+1),EDGE)
      near.dig(0,1)
      assert.equal(near.bossHits,0)
      near.tick(BEAT)
      near.dig(0,1)
      assert.equal(near.bossHits,1)
      near.tick(.3)
      const air=near.air
      near.dig(0,1)
      assert.equal(near.bossHits,1)
      assert.ok(near.air<air-near.tool.strikeAir*tankRate(4))
      near.air=.03
      near.tick(.12)
      assert.equal(near.phase,'collapse')
      assert.equal(near.bossHits,0)
      assert.equal(near.p.seals,zone)
      near.tick(2)
      assert.equal(near.p.marks[0].y,seal-1)
    }
  }
})

test('each seal pays once. Only the earlier two turn into an open shaft',()=>{
  const g=pit(1)
  for(const [z,y] of SEALS.entries()){
    g.y=y-1
    g.mob=null
    g.time=Math.ceil(g.time/BEAT)*BEAT
    for(let i=0;i<6+2*z;i++){g.dig(0,1);g.tick(BEAT)}
    assert.equal(g.phase,'vista')
    assert.equal(g.p.seals,z+1)
    assert.equal(g.bag[4*z+3],3)
    assert.equal(g.gems[4*z+3],1)
    g.climb()
    g.tick(CLIMB+.1)
    g.dive()
    assert.equal(g.get(0,y),z===2?SEAL:EMPTY)
  }
  g.y=BOTTOM-1;g.time=Math.ceil(g.time/BEAT)*BEAT
  for(let i=0;i<10;i++){g.dig(0,1);g.tick(BEAT)}
  assert.equal(g.phase,'vista')
  assert.equal(g.bag[11],0)
})

test('the escape sample is a once-per-dive hint, strong enough for each locked gate at grade I',()=>{
  for(let y=CHIME_END+1;y<BOTTOM;y++){
    const id=coreSample(y)
    assert.ok(id<11)
    for(let seed=1;seed<=16;seed++){
      assert.ok(stats(pure(id,0,1,seed)).power>=requiredPower(y),'row '+y)
    }
  }
  const g=pit(2,2,0)
  g.y=BOTTOM-3
  const before=g.get(0,g.y+1)
  g.dig(0,1)
  assert.ok(g.hard)
  assert.equal(g.sampled,10)
  assert.equal(g.bag[10],2)
  g.tick(BEAT)
  g.dig(0,1)
  assert.equal(g.bag[10],2)
  assert.equal(g.get(0,g.y+1),before)
  assert.equal(g.y,BOTTOM-3)
  assert.equal(g.bag[11],0)
})

test('surplus sale protects all four Echo bills, flawless ore and a viable endgame recipe',()=>{
  const g=pit(0,2)
  g.climb();g.tick(CLIMB+.1)
  g.p.stock.fill(33)
  g.p.flawless[5]=6
  g.p.tank=0
  g.shop()
  g.sell()
  assert.equal(g.p.stock[5],6)
  assert.equal(g.p.stock[11],3)
  const p=g.p
  p.coins=sum([...TANK_PRICES])
  for(const [level,[id,cost]] of LINK_COSTS.entries()){
    assert.equal(g.nextTank,TANK_PRICES[level])
    assert.equal(p.stock[id],cost)
    assert.equal(p.helper,level)
    assert.equal(p.tank,level)
    g.upgrade('helper')
    g.upgrade('tank')
    assert.equal(g.cap,capacity(level+1))
    assert.ok(g.cap>capacity(level))
    assert.ok(tankRate(level+1)<tankRate(level))
    assert.ok(g.range>pingReach(level))
    assert.ok(voiceFloor(level+1)>voiceFloor(level))
    assert.ok(echoPeriod(level+1)<echoPeriod(level))
  }
  assert.equal(p.coins,0)
  g.upgrade('tank');g.upgrade('helper')
  assert.equal(p.tank,4)
  assert.equal(p.helper,4)
  assert.ok(validProfile(p))
  g.forge()
  assert.equal(g.mix[11],3)
  assert.equal(g.orePage,2)
  g.selectForm(2);g.selectForm(-1)
  assert.equal(g.form,2)
})

test('unobstructed shafts take the same time with 30, 60 or 165 steps per second',()=>{
  const rows=[30,60,165].map(hz=>{
    const g=pit(0,2)
    for(let y=1;y<=140;y++)g.grid[at(0,y)]=EMPTY
    for(let k=0;k<hz*8;k++)g.tick(1/hz)
    assert.ok(g.y>ROWS*10)
    return g.y
  })
  assert.equal(new Set(rows).size,1)
})

test('three timing profiles by three tool preferences reach the last chord using earned resources',()=>{
  for(let i=0;i<9;i++){
    const r=journey(2+i,[.51,.69,.86][Math.floor(i/3)],i%3)
    assert.ok(r.success)
    assert.ok(r.first<r.second && r.second<r.elapsed)
    assert.ok(r.birth>0 && r.birth<60)
    assert.equal(r.max,BOTTOM-1)
    assert.equal(r.tank,4)
  }
})
