import { hash } from './dna.ts'

export const WIDTH = 11
export const SIDE = (WIDTH - 1) / 2
export const ROWS = 6
export const CHIME_FLOORS = 6
export const BRASS_FLOORS = 20
export const FLOORS = 36
export const CHIME_END = CHIME_FLOORS * ROWS
export const BRASS_END = BRASS_FLOORS * ROWS
export const BOTTOM = FLOORS * ROWS
export const SEALS = [CHIME_END,BRASS_END,BOTTOM] as const
export const BOSS_HITS = 6
export const LODE_HITS = [BOSS_HITS,8,10] as const
export type Stratum = 0 | 1 | 2
export const stratumAt = (row:number):Stratum => row < CHIME_END?0:row < BRASS_END?1:2
export const zoneStart = (zone:Stratum) => zone===0?0:SEALS[zone-1]
export const MAX_LEVEL = 4
export const ROCK = -1
export const EMPTY = -2
export const SEAL = -3
export const EDGE = -4
export const RUBBLE = -5
export const RIDGE = -6
export const floorAt = (row: number) => Math.min(FLOORS, Math.floor(Math.max(row, 0) / ROWS) + 1)
export const at = (x: number, y: number) => y * WIDTH + x + SIDE
export const capacity = (level: number) => [52,80,110,144,182][level]
export const tankRate = (level: number) => [1,.78,.737,.66,.566][level]
// The gold needle is advice about strike and shade risk, never a lift fare.
export const returnMargin = (row: number, tank: number) =>
  Math.min(Math.floor(capacity(tank)*.14),Math.ceil((2 + Math.max(0, row) * .55) * tankRate(tank)))
export const drainRate = (row: number, tank: number) => (.88 + floorAt(row) * .12) * tankRate(tank)
export const hardness = (row: number) => row <= ROWS ? 1 : row <= 10 ? 1.48 :
  row <= CHIME_END ? 1.65 + row * .043 : row<=BRASS_END?3.55+(row-CHIME_END)*.108:13+(row-BRASS_END)*.119
// Standard rock costs four starter swings. Stronger picks cross real hit thresholds.
// Dense side veins and the later biomes retain their own strength curve.
export function seamStrength(row:number,tile:number){
  if(tile===RUBBLE)return 1
  const base=hardness(row)*(row<=10?1:row<CHIME_END?1.08:row<BRASS_END?1.14:1.18)
  const dense=row>=ROWS&&tile>=0&&tile%4!==0
  return Math.max(base,dense?(row<=10?5:5.5):4)
}
// The first few rows of each band contain enough ore to clear its next gate.
export const requiredPower=(row:number)=>row<=10?1:row<=48?2.15:row<=69?3.7:row<=90?5:
  row<=108?6:row<=132?6.65:row<=156?7.65:row<=177?8.9:row<=198?9.85:10.8
/** A small loose core from an impassable seam. The blocked row remains solid.
 * Even a minimum-grade pure recipe is strong enough. No Last Light source here. */
export const coreSample=(row:number)=>row<=CHIME_END?0:row<=90?4:row<=132?7:row<=156?8:row<=177?9:10
export const pingReach = (helper: number) => [6,10,13,16,19][helper]
export const echoPeriod = (helper: number) => [9,5.5,4.6,3.8,3.15][helper]
export const voiceFloor = (helper:number) => [2,7,15,24,36][helper]
// A reply only lights the tile once the sound actually arrives. Keep the
// final note visible for as long as its bearing, even outside the lamp.
export function visibleOre(dx:number,dy:number,sinceReply:number){
  return dx*dx+dy*dy<=5 || (sinceReply>=0 && sinceReply<=2.5)
}
function veinSide(seed:number,y:number){
  return hash(seed ^ (y * 17041))&1 ? 1 : -1
}
function deepTile(seed:number,x:number,y:number) {
  const zone=stratumAt(y)
  const row=y-zoneStart(zone),lo=4*zone,end=SEALS[zone]
  if(y===end-1 || row===1)return EMPTY
  if(y===end-2 && Math.abs(x)<=3)return lo+(x===2*veinSide(seed,y)?3:x===0?1:2)
  // A side vein is always reachable from the first stop under a newly broken bell.
  if(row<=5 && Math.abs(x)<=2)return lo+Number((x+row)%3===0)
  if(requiredPower(y+1)>requiredPower(y) && Math.abs(x)<=3 && x!==0){
    return Math.abs(x)<=2 ? coreSample(y+1) : lo+1
  }
  const d=end-zoneStart(zone)
  const r=hash(seed ^ at(x,y)*91997 ^ (zone<<28))
  if((row%13===6 && Math.abs(x)<5) || (r%13===0 && row>6))return EMPTY
  const rank=row<d*.22?1:row<d*.47?2:row<d*.73?3:4
  if(x===0 && row%6===3)return lo+Math.min(rank-1,1)
  const lateral=x*veinSide(seed,y)
  if(row%9===5 && (lateral===2 || lateral===3))return lo+rank-1
  if((r>>>6)%100>=(x===0?34:Math.abs(x)<3?54:61))return ROCK
  const q=(r>>>15)%100
  if(x!==0 && rank===4 && q>(zone===2?95:86))return lo+3
  if(rank>=3 && q>(x===0?83:62))return lo+2
  if(rank>=2 && q>26)return lo+1
  return lo
}
export function tile(seed: number, x: number, y: number, dives: number) {
  if (Math.abs(x) > SIDE || y < 0 || y > BOTTOM) return EDGE
  if (!y) return EMPTY
  if (y === CHIME_END || y === BRASS_END || y === BOTTOM) return SEAL
  if (y > CHIME_END) return deepTile(seed,x,y)
  if (y === CHIME_END - 1) return EMPTY
  const f = floorAt(y)
  // This seam guarantees a first tool, a second sound and an escape from a poor haul.
  if (x === 0 && y < 7) return [EMPTY, 0, 1, ROCK, 0, 1, 0][y]
  if (y <= 3 && Math.abs(x) === 1) return (x + y + 1) % 2
  // The first optional pearl is one step beyond the guaranteed starter.
  // Keep natural gaps in the same places so an old dive can resume in one.
  if (y===ROWS && x===veinSide(seed,y))return 2
  if (y === CHIME_END - 2 && Math.abs(x) < 3) return Math.abs(x)===2?3:1
  if (x === 0 && [15, 25, 31].includes(y)) return y === 15 ? 2 : 1
  const r = hash(seed ^ (at(x, y) * 91771) ^ (y < ROWS ? 13 * dives : 0))
  if ((y === 8 || y === 17 || y === 26) && Math.abs(x) < 5) return EMPTY
  if (y > 6 && r % 11 === 0) return EMPTY
  if(y>ROWS && y%ROWS===3 && x===veinSide(seed,y)*2)return f>=5?3:2
  if ((r >>> 7) % 100 >= (y<ROWS?44:x===0?30:51)) return ROCK
  const n = (r >>> 15) % 100
  return x!==0 && f >= 5 && n > 84 ? 3 : f >= 3 && n > (x===0?89:62) ? 2 : n > 33 ? 1 : 0
}

export type Pit = { seed: number; cleared: number[]; dives: number; opened: boolean; seals?:number }
// At the start of a dive, loose rock can settle on previously mined
// ledges in the active stratum. Cleared strata stay fast to cross.
export function ledge(y:number){
  const row=y-zoneStart(stratumAt(y))
  return row%(3*ROWS)===ROWS
}
export function settle(a:Int8Array,pit:Pit){
  const zone=pit.seals??Number(pit.opened)
  for(const i of pit.cleared){
    const y=Math.floor(i/WIDTH)
    if(stratumAt(y)===zone && ledge(y))a[i]=RUBBLE
  }
}
export function grid(pit: Pit) {
  const a = new Int8Array((BOTTOM + 1) * WIDTH)
  for (let y = 0; y <= BOTTOM; y++) for (let x = -SIDE; x <= SIDE; x++) {
    a[at(x, y)] = tile(pit.seed, x, y, pit.dives)
  }
  for (const index of pit.cleared) a[index] = EMPTY
  for(let k=0;k<SEALS.length;k++){
    const y=SEALS[k]
    const opened=k<(pit.seals??Number(pit.opened))
    for(let x=-SIDE;x<=SIDE;x++)a[at(x,y)]=opened && y!==BOTTOM?EMPTY:SEAL
  }
  return a
}

// Keep the player's original seed for geodes and daily identity. Only
// fresh descents remix the veins. A loaded pre-update shaft uses grid().
export type OreBlock={block:number;hash:string}
export function validOreBlock(value:unknown):value is OreBlock{
  const b=value as OreBlock|undefined
  return !!b&&Number.isSafeInteger(b.block)&&b.block>=10000000&&b.block<100000000000&&
    typeof b.hash==='string'&&/^0x[0-9a-f]{64}$/.test(b.hash)&&!/^0x0+$/.test(b.hash)
}
// All 32 bytes affect the shared vein map. Geodes and looted cells remain personal.
export function blockSeed(source:OreBlock){
  if(!validOreBlock(source))throw RangeError('Invalid ore block')
  let seed=96
  for(let i=2;i<66;i+=8)seed=hash(seed^parseInt(source.hash.slice(i,i+8),16))
  return seed
}
export function newShaft(pit:Pit,turn:number,landing:number,source?:OreBlock){
  if(source)pit={...pit,seed:blockSeed(source)}
  const seed=turn?hash(pit.seed ^ Math.imul(turn,0x9e3779b1)):pit.seed
  const a=grid({...pit,dives:turn,seed,cleared:[]})
  for(let y=1;y<ROWS;y++)for(let x=-SIDE;x<=SIDE;x++){
    a[at(x,y)]=tile(pit.seed,x,y,turn)
  }
  // Each shelf is a clear traverse with several gaps. Adjacent shelves
  // have disjoint gaps, including at the two outer walls.
  for(let z=0;z<SEALS.length;z++){
    const base=z?SEALS[z-1]:0,end=SEALS[z]
    // The first shelf below a lift never has a gap directly under it.
    const first=Math.max(0,Math.ceil((landing-base-9)/12))
    const count=Math.floor((end-base)/12)
    const gaps=new Array<number>(count)
    const anchor=Math.min(first,count-1)
    gaps[anchor]=1+((hash(pit.seed+z)+turn)%2)
    for(const dx of [-1,1])for(let i=anchor+dx;i>=0&&i<count;i+=dx){
      gaps[i]=(gaps[i-dx]+1+(hash(seed+base+i)&1))%3
    }
    for(let n=0;n<count;n++){
      const row=Math.min(base+10+12*n,end-4)
      const gap=gaps[n]
      for(let x=-SIDE;x<=SIDE;x++){
        a[at(x,row-1)]=EMPTY
        a[at(x,row)]=(x+6)%3===gap?EMPTY:RIDGE
      }
    }
  }
  // Last Light and geodes are finite even when an old cut fills back in.
  for(const i of pit.cleared)if(a[i]===11)a[i]=10
  if(landing>0)a[at(0,landing)]=EMPTY
  return a
}

export function bendAt(a:Int8Array,x:number,y:number){
  if(a[at(x,y+1)]!==RIDGE)return 0
  for(let d=1;d<=2;d++)for(const dx of [-1,1]){
    const col=x+d*dx
    if(Math.abs(col)<=SIDE&&a[at(col,y+1)]===EMPTY)return dx
  }
  return 0
}
