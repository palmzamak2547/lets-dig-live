import { clamp } from '../core/dna.ts'
import { chamberAt, note, pitch, strikesAt, type Note, type SoundFrame } from './score.ts'

// A melody in half-beats. Each phrase leaves a bar of space for the
// bag, the strike and the room. Entries are step, ore and octave shift.
type Line = readonly (readonly [number,number,number])[]
const walk: readonly Line[] = [
  [[0,0,0],[3,2,0],[5,1,0],[8,2,0],[10,0,12],[14,2,0],[18,1,0],[21,0,0]],
  [[0,5,0],[3,4,0],[6,6,0],[8,5,0],[11,7,0],[14,4,0],[17,5,12],[20,4,0]],
  [[2,8,12],[7,10,0],[12,11,0],[18,9,0],[23,8,0]],
]
const answer: readonly Line[] = [
  [[1,2,0],[4,1,0],[7,0,0],[11,1,0],[14,2,0],[18,0,12],[20,2,0],[24,0,0]],
  [[0,4,0],[3,5,0],[6,4,0],[9,6,0],[12,7,0],[14,5,0],[16,4,0],[22,5,12]],
  [[0,8,0],[6,9,0],[9,10,0],[14,11,0],[20,8,12]],
]
const pursuit: readonly Line[] = [
  [[0,0,-12],[3,3,-12],[6,2,-12],[9,3,-12],[12,0,-12],[14,3,0]],
  [[0,5,-12],[2,7,-12],[5,4,-12],[8,5,-12],[11,7,-12],[14,4,0]],
  [[0,8,0],[3,9,0],[7,8,0],[8,8,0],[11,9,0],[14,11,0]],
]
const stall:Line=[[1,0,0],[4,1,0],[6,2,0],[9,1,0],[12,0,0],[20,2,-12],[22,0,0]]

export function melody(f:SoundFrame,step:number):Note[]{
  if(f.paused||f.ascending||f.air<=0||f.listening)return []
  const shop=f.scene==='shop',boss=f.scene==='boss'
  if(!shop&&!boss&&f.scene!=='mine')return []
  const z=shop?0:chamberAt(f.depth),threat=clamp(f.threat??0)
  const urgent=boss||threat>.15
  const place=step%(urgent?16:32)
  const line=shop?stall:urgent?pursuit[z]:(step%64<32?walk:answer)[z]
  const hit=line.find(([when])=>when===place)
  if(!hit)return []
  const [,ore,semitones]=hit
  const nearEnd=boss&&(f.layers??0)>=strikesAt(f.depth)-2
  const gain=shop?.155:boss?.22:urgent?.18+threat*.12:z===2?.18:.206
  const pan=(place%2?-.27:.27)*(urgent?.55:1)
  const main=note('ore'+ore,gain,pitch(semitones),pan,0,'music')
  main.shape=urgent?{hold:.052,release:.18,lowpass:3100}:{attack:.016,hold:.14,release:z===2?1.24:.55}
  const notes=[main]
  if((nearEnd||!urgent&&!shop&&(f.combo??0)>=4)&&step%4===0){
    const high=note(main.id,gain*.63,pitch(semitones+12),-pan,0,'music')
    high.shape={attack:.028,hold:.045,release:.37}
    notes.push(high)
  }
  return notes
}

// Fade the pitched line before the heart takes over. Its grid, the
// metronome and every effect stay on the original game clock.
export function musicGain(f:SoundFrame){
  if(f.ascending)return .28
  if(f.scene!=='mine'&&f.scene!=='boss')return 1
  return f.listening?.4:.32+.68*clamp((f.air-.14)/.28)
}
