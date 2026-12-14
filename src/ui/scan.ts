export const supportedHz=[30,60,75,90,100,120,144,165,180,200,240] as const
// A short census of display intervals. Use the fastest stable cluster,
// excluding startup frames consumed by uploads and shader compilation.
export class Scan {
  private intervals=new Float32Array(84)
  private count=0
  private start=0
  private last=0
  fps=0
  tick(now:number){
    const dt=now-this.last
    this.last=now
    if(dt<3.8||dt>41||this.count===this.intervals.length)return false
    this.intervals[this.count++]=dt
    if(!this.start)this.start=now
    if(this.count<84&&(this.count<24||now-this.start<1800))return false
    const sorted=this.intervals.subarray(0,this.count).sort()
    const value=1000/sorted[Math.floor(sorted.length*.24)]
    const closest=supportedHz.reduce<number>((a,b)=>Math.abs(a-value)<Math.abs(b-value)?a:b,60)
    this.fps=Math.abs(closest-value)<closest*.076?closest:Math.round(value)
    this.count=this.intervals.length
    return true
  }
}


export const scan=new Scan()
