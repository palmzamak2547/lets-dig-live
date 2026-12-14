import { Batch,T,mesh } from './kit.ts'

/** The hem catches a delayed gust. Both festival banners share one draw.
 * Folds and the embroidery travel with the cloth in its rest coordinates. */
export function pennants(parent:T.Group){
  const fabric=new Batch()
  for(const side of [-1,1]){
    const sheet=new T.PlaneGeometry(.89,2.1,14,24),p=sheet.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),v=(1.05-p.getY(i))/2.1
      p.setY(i,p.getY(i)-v**4*(.43-Math.abs(x)*.89))
      p.setZ(i,(.035+.03*v)*Math.sin(x*19+v*1.56))
    }
    sheet.computeVertexNormals()
    fabric.add(sheet,0x087275,4.66*side,4.271,-2.79)
  }
  const material=new T.MeshLambertMaterial({vertexColors:true})
  const time={value:0}
  material.customProgramCacheKey=()=> 'woven-brass-1'
  material.onBeforeCompile=s=>{
    s.uniforms.draft=time
    s.vertexShader='varying vec2 thread; uniform float draft;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float hang=5.321-position.y;
      float side=sign(position.x);
      thread=vec2(abs(position.x)-4.66,hang);
      float fold=hang*1.755-draft*2.27+position.x*2.61;
      transformed.x+=hang*(.026*sin(fold*.51)+.019*sin(draft*1.29+side));
      transformed.z+=hang*(.089+.076*cos(fold)+.046*sin(fold*1.75));
    `)
    s.fragmentShader='varying vec2 thread;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float x=abs(thread.x), y=abs(thread.y-1.57);
      float outline=min(abs(x-.376)-.009,abs(x+y-.337)-.024);
      float sigil=min(outline,x+y-.142);
      float edge=max(.002,.6*fwidth(sigil));
      vec3 braid=vec3(.888,.402,.097)*(1.-.18*smoothstep(.08,.13,y));
      diffuseColor.rgb=mix(braid,diffuseColor.rgb,smoothstep(-edge,edge,sigil));
    `)
  }
  mesh(parent,fabric.geom(),material)
  return time
}
