import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Manifest } from '../../scripts/bake/bake.ts'
import { budgetPlan, cues, detailedMusic, fingerprints } from '../../scripts/bake/plan.ts'
import { hash } from '../../server/audio/files.ts'
import { LINES } from '../../src/core/lines.ts'
import { ORES } from '../../src/core/dna.ts'

test('the three strata match the catalog, credits, script checks and single-pass estimate', async () => {
  const manifest = JSON.parse(await readFile('public/audio/manifest.json', 'utf8')) as Manifest
  const list = cues()
  const actual = Object.values(manifest.assets)
  const voices = actual.filter(item => item.bus === 'voice')
  assert.equal(new Set(list.map(cue => cue.id)).size, list.length)
  assert.equal(voices.length, Object.keys(LINES).length * 2)
  assert.equal(manifest.transcriptionModel, 'scribe_v3')
  assert.deepEqual(manifest.discrepancies, voices.filter(x => x.check === 'review').map(x => x.id))
  assert.deepEqual(manifest.unverifiedLines, voices.filter(x => x.check === 'unverified').map(x => x.id))
  assert.deepEqual(manifest.estimatedSinglePass, budgetPlan(list))
  assert.equal(manifest.credits, actual.reduce((sum, x) => sum + x.credits, 0) +
    manifest.designs.reduce((sum, x) => sum + x.credits, 0))
  assert.equal(manifest.fallback, actual.filter(x => x.fallback).length)
  assert.deepEqual(list.filter(detailedMusic).map(cue => cue.id).sort(), ['bossBed', 'brassBossBed', 'hushBossBed'])
  for (const id of ['mineBed', 'brassBed', 'hushBed', 'forgeBed', 'surfaceBed']) {
    assert.equal(manifest.assets[id]?.bus, 'music')
    assert.equal(manifest.assets[id]?.loop, true)
  }
  for (const id of ['cave', 'foundry', 'brassCave', 'hushCave']) {
    assert.equal(manifest.assets[id]?.bus, 'ambience')
    assert.equal(manifest.assets[id]?.loop, true)
  }
})

test('all packaged clips match their prompts, checksums, loudness, beat grid and tuning', async () => {
  const manifest = JSON.parse(await readFile('public/audio/manifest.json', 'utf8')) as Manifest
  const list = cues()
  assert.equal(Object.keys(manifest.assets).length, list.length)
  const key = await fingerprints()
  for (const cue of list) {
    const asset = manifest.assets[cue.id]
    assert.ok(asset, cue.id)
    assert.equal(asset.key, key(cue, asset.fallback), cue.id + ' requires npm run bake')
    assert.equal(asset.prompt, cue.prompt)
    assert.ok(asset.duration > .035 && asset.lufs > -65 && asset.truePeak <= -.3)
    assert.ok(Number.isFinite(asset.spectralCentroidHz))
    if (asset.fallback) assert.ok(asset.fallbackReason)
    assert.equal(asset.url, '/audio/' + asset.id + '.' + asset.sha256.slice(0, 16) + (asset.loop ? '.flac' : '.ogg'))
    const file = await readFile(join('public', asset.url))
    assert.equal(file.byteLength, asset.bytes)
    assert.equal(file.subarray(0, 4).toString(), asset.loop ? 'fLaC' : 'OggS')
    assert.equal(hash(file), asset.sha256)
    if (asset.loop) {
      assert.equal(asset.loopFrames, asset.seconds * 48000)
      assert.ok(Number.isInteger(Math.round(asset.seconds * 1000) / 600))
      assert.ok(asset.seamCorrelation! > .8)
      assert.ok(asset.seamJump! <= .005 || asset.seamStepRmsRatio! <= 8)
    }
    if (asset.bus === 'voice') {
      assert.equal(LINES[asset.line][asset.lang], asset.text)
      assert.ok(asset.check)
      if (asset.fallback) assert.equal(asset.check, 'unverified')
      if (asset.check !== 'unverified') assert.equal(typeof asset.transcription, 'string')
      if (asset.check === 'review') assert.ok(manifest.discrepancies.includes(asset.id))
    }
  }
  assert.equal(new Set(ORES.map(item => (item.pitch + 12) % 12)).size, 12)
  ORES.forEach((ore, i) => {
    const clip = manifest.assets['ore' + i]
    assert.equal(clip.bus, 'effects')
    assert.ok(Math.abs(1200 * Math.log2(clip.measuredHz! / ore.frequency)) < 8)
  })
})
