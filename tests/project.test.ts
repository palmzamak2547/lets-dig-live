import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import Ajv from 'ajv'
import {duetNotes,factoryDuet} from '../src/chain/duet.ts'
import {mainKey,scanBonus,usdt,verifyMain} from '../src/chain/main-song.ts'

const file=(name:string)=>JSON.parse(readFileSync('public/'+name,'utf8'))
const project=file('project.json')
test('published references validate, reproduce offline and agree with the game',async()=>{
  const validate=new Ajv().compile(file('project.schema.json'))
  assert.equal(validate(project),true,JSON.stringify(validate.errors))
  assert.equal(validate({...project,mainnet:{...project.mainnet,chainId:25925}}),false)
  assert.equal(validate({...project,round:{...project.round,keys:[1,2,3,5]}}),false)
  assert.equal(project.mainnet.contract,factoryDuet)
  assert.equal(project.partners.usdt.token,usdt)
  const song=await verifyMain(project.round,project.round.key)
  assert.ok(song)
  assert.equal(mainKey(song),project.round.key)
  assert.equal(duetNotes(song),Number(project.round.keys.join('')))
  assert.equal(scanBonus(song),project.round.bonus)
  const out=JSON.parse(execFileSync(process.execPath,['scripts/check-project.mjs'],{encoding:'utf8'}))
  assert.equal(out.ok,true)
  assert.equal(out.receiptChecked,false)
  assert.deepEqual(out.keys,project.round.keys)
})
