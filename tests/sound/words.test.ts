import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { ORES } from '../../src/core/dna.ts'
import { LINK_COSTS } from '../../src/core/game.ts'
import { cueText, traits } from '../../src/ui/copy.ts'

test('stock cues distinguish reserved ore from a shortage and explain chance without a guarantee',()=>{
  const text=cueText(1)
  assert.match(text.reserve.en,/forging and upgrades/)
  assert.match(text.reserve.th,/ตีอีเต้อ.*อัปเกรด/)
  assert.equal(text.noOre.en,'Not enough of this ore')
  assert.equal(text.short.en,'Need 1 more piece of ore')
  assert.equal(cueText(3).short.en,'Need 3 more pieces of ore')
  assert.match(traits.purity.en,/chance/)
  assert.match(traits.purity.th,/โอกาส/)
})

test('every Echo upgrade names its remaining ore in both languages',()=>{
  for(const [id,cost] of LINK_COSTS){
    const ore=ORES[id]
    const cue=cueText(cost,id).echoOre
    assert.equal(cue.th,`ต้องใช้${ore.th}อีก ${cost} ชิ้น`)
    assert.equal(cue.en,`Need ${cost} more pieces of ${ore.en}`)
    assert.equal(cueText(1,id).echoOre.en,`Need 1 more piece of ${ore.en}`)
  }
  assert.equal(cueText(2).echoOre.en,'Need 2 more pieces of ore')
  assert.deepEqual(cueText(2,999).echoOre,cueText(2).echoOre)
})

test('one item, one coin and one second use singular forms, and cues fit the caption style',()=>{
  const one=cueText(1),many=cueText(2)
  assert.equal(one.saved.en,'Stored 1 item at camp')
  assert.equal(many.saved.en,'Stored 2 items at camp')
  assert.equal(one.trade.en,'Earned 1 coin')
  assert.equal(cueText(1234).trade.en,'Earned 1,234 coins')
  assert.equal(cueText(1234).trade.th,'ได้ 1,234 เหรียญ')
  assert.equal(one.tankCost.en,'Need 1 more coin')
  assert.equal(many.tankCost.en,'Need 2 more coins')
  assert.equal(one.cooldown.en,'Ping again in 1 second')
  assert.equal(many.cooldown.en,'Ping again in 2 seconds')
  assert.match(one.kill.en,/shade core$/)
  assert.match(many.kill.en,/shade cores$/)
  assert.match(cueText(2.15).hard.en,/2\.15/)
  for(const cues of [cueText(0),one,many])for(const words of Object.values(cues)){
    assert.doesNotMatch(words.en,/[!！]/)
    assert.doesNotMatch(words.th,/[!！]/)
  }
})
