import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mainRecording} from '../src/chain/main-song.ts'
import {cardURL} from '../src/ui/song-card.ts'
import type {DuetProof} from '../src/chain/duet.ts'

const origin='https://example.org'
const ref=origin+'/?song=k37888936-s481659466-u'

test('a free card carries only the pinned challenge and language',()=>{
  assert.equal(cardURL(origin, mainRecording,'th'),ref+'&lang=th')
  assert.equal(cardURL(origin, {...mainRecording,slotSource:'cache'},'en'),ref+'&lang=en')
  assert.equal(cardURL(origin, {...mainRecording,solana:undefined,transfer:undefined},'en'),
    origin+'/?song=k37888936&lang=en')
})

test('a signed duet adds the receipt without including wallet details or the answer',()=>{
  const account='0x0000000000000000000000000000000000000001'
  const proof:DuetProof={contract:account,miner:account,first:account,count:1n,tx:`0x${'a'.repeat(64)}`}
  assert.equal(cardURL(origin,mainRecording,'th',proof),ref+'&duet='+proof.tx+'&lang=th')
})
