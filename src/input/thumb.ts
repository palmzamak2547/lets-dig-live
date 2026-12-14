export type ThumbDirection = '' | 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'

// Work in units of one visible grid cell. The middle cap is one cell wide.
// Both the pointer and the pad bounds are in viewport coordinates, even
// with a high pixel ratio, a safe area or a scaled parent.
export function thumbPoint(box: Pick<DOMRect,'left'|'top'|'width'|'height'>, x:number, y:number, previous:ThumbDirection=''){
  const dx=3*((x-box.left)/box.width-.5), dy=3*((y-box.top)/box.height-.5)
  const distance=Math.hypot(dx,dy)
  const outside=!Number.isFinite(distance)||distance>2.22
  const center=distance < (previous ? .39 : .5)
  let direction:ThumbDirection=''
  if(!outside&&!center){
    const horizontal=Math.abs(dx)-Math.abs(dy)
    // Keep the selected axis through small diagonal jitters.
    const alongX=previous && Math.abs(horizontal)<.14
      ? previous==='ArrowLeft'||previous==='ArrowRight' : horizontal>0
    direction=alongX?dx<0?'ArrowLeft':'ArrowRight':dy<0?'ArrowUp':'ArrowDown'
  }
  const radius=Math.max(1,distance)
  return {direction,center:!outside&&center,x:outside?0:dx/radius,y:outside?0:dy/radius}
}
