import { Batch,C,T,V,rng } from './kit.ts'

// All six casts share this perimeter. A cut can expose any side, while an
// uncut neighbour still meets it even after the world-space displacement.
const seam=[[-.5,-.5],[-.25,-.5],[0,-.5],[.25,-.5],[.5,-.5],[.5,-.25],[.5,0],[.5,.25],
  [.5,.5],[.25,.5],[0,.5],[-.25,.5],[-.5,.5],[-.5,.25],[-.5,0],[-.5,-.25]]
export function stone(id:number){
  const r=rng(2557+id), pos:number[]=[],colors:number[]=[]
  const tint=C([0x394c58,0x384857,0x42535f,0x384957,0x3e4f56,0x47545b][id])
  function tri(a:T.Vector3,b:T.Vector3,c:T.Vector3,k:number,slope=0){
    for(const p of [a,b,c]){
      pos.push(p.x,p.y,p.z)
      const k2=k+p.y*slope
      colors.push(tint.r*k2,tint.g*k2,tint.b*k2)
    }
  }
  const crest=V(r()*.45-.225,r()*.46-.23,.132+r()*.068)
  const front=seam.map(([x,y])=>V(x*(.78+.207*r()),y*(.81+.176*r()),.036+r()*.096))
  const mid=seam.map(([x,y])=>V(x,y,.001))
  const back=seam.map(([x,y])=>V(x,y,-1.236))
  for(let i=0;i<seam.length;i++){
    const j=(i+1)%seam.length
    const coat=.79+.34*r()
    tri(front[i],front[j],crest,coat,.15)
    tri(front[i],mid[i],mid[j],.667,.68)
    tri(front[i],mid[j],front[j],.814,.682)
    tri(back[i],back[j],mid[i],.48,.407)
    tri(mid[i],back[j],mid[j],.574,.31)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  const layer=new Batch().add(g,0xffffff)
  // Loose schist follows the inclination of the seam.
  for(let i=0;i<5;i++){
    const x=r()*.8-.4,y=r()*.82-.41
    const w=.037+.111*r()
    layer.add(new T.OctahedronGeometry(1),r()>.3?0x1c2936:0x697482,x,y,.131,r()*.42,r()*.26,.23+r()*.263,w,w*.25,.023)
  }
  return layer.geom()
}

let relief:T.Texture
let finished:Promise<void>
export function surfaceReady(){
  if(finished)return finished
  finished=new Promise(resolve=>{
    const done=()=>resolve()
    relief=new T.TextureLoader().load(new URL('./strata.webp',import.meta.url).href,done,undefined,done)
    relief.wrapS=relief.wrapT=T.RepeatWrapping
    relief.minFilter=T.LinearMipmapLinearFilter
  })
  return finished
}
const coordinates=`
varying vec3 vRock;
varying vec3 vRockNormal;
uniform sampler2D bed;
vec3 mineral(vec3 p,vec3 n){
  vec3 w=n*n;
  w=w*w;
  w/=max(.001,w.x+w.y+w.z);
  return texture2D(bed,p.yz).rgb*w.x+texture2D(bed,p.zx).rgb*w.y+texture2D(bed,p.xy).rgb*w.z;
}
`
export function mineralMaterial(earth:boolean){
  void surfaceReady()
  const m=new T.MeshStandardMaterial({vertexColors:true,metalness:earth?.09:.61,roughness:earth?.76:.37})
  m.customProgramCacheKey=()=>earth?'vein-3':'brass-3'
  m.onBeforeCompile=shader=>{
    shader.uniforms.bed={value:relief}
    shader.vertexShader='varying vec3 vRock; varying vec3 vRockNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vRockNormal=normal;
      ${earth?`
      vec3 seam=transformed+instanceMatrix[3].xyz;
      float d=smoothstep(.45,1.32,-seam.y);
      // Long bedding planes do not divide evenly into cells. Edge vertices
      // sample the same displacement on each side of a break.
      vec2 fold=sin(seam.yx*vec2(2.34,1.67)+seam.xy*vec2(.88,.73));
      vec2 chips=sin(seam.xy*vec2(5.2,3.9)-seam.yx*vec2(2.8,2.1));
      transformed.xy+=vec2(.134,.105)*fold+chips*.044;
      transformed.y=mix(position.y,transformed.y,d);
      transformed.z+=dot(fold,vec2(.069,.089))+chips.x*.037;
      vRock=transformed+instanceMatrix[3].xyz;`:`
      vRock=transformed;`}
    `)
    shader.fragmentShader=coordinates+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 samplePos=vRock*${earth?'.246':'.923'};
        samplePos.y+=sin(vRock.x*.49+vRock.z*.3)*.072;
        vec3 grain=mineral(samplePos,vRockNormal);
        float vein=grain.b-.48;
        ${earth?`// Thin wet bands catch the lamp across adjoining stones.
        float wet=smoothstep(.557,.687,grain.g+.064*sin(vRock.x*4.3+vRock.y*.91));
        diffuseColor.rgb*=1.-.167*wet;`:`// Directional scuffs from the buffing wheel and uneven touch polish.
        vec2 scrape=vec2(vRock.x+vRock.z*.53,vRock.y+vRock.x*.039);
        vec2 marks=texture2D(bed,scrape*vec2(.185,2.313)).gb;
        float polished=smoothstep(.34,.664,marks.x-grain.b*.32+.167);
        float heat=smoothstep(.564,.717,grain.r+marks.y*.219-.088);
        diffuseColor.rgb*=vec3(1.,1.,1.)-heat*vec3(.199,.09,.067)+polished*.106;`}
        diffuseColor.rgb*=clamp(1.+vein*${earth?'3.12':'1.41'},.53,1.78);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-vein*1.39+grain.g*.08-.064+${earth?'-.227*wet':'.153-.26*polished+heat*.169'},.202,.894);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 normalOffset=vec3((grain.rg-.5)*${earth?'.76':'.244'},0.);
        normal=normalize(normal+normalOffset-normal*dot(normal,normalOffset));
      `)
  }
  return m
}

// A single draw per species. Bend the view into the cut crystal and reflect
// the two gallery windows. The body is darker through its thickest part.
export function mineralGlass(){
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.customProgramCacheKey=()=> 'stone-refraction-1'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 facet; varying vec3 incident;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
      #include <project_vertex>
      facet=normalize(normalMatrix*mat3(instanceMatrix)*normal);
      incident=mvPosition.xyz;`)
    shader.fragmentShader='varying vec3 facet; varying vec3 incident;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 eye=normalize(incident);
      vec3 n=normalize(facet);
      n=faceforward(n,eye,n);
      vec3 bent=refract(eye,n,.63);
      vec3 bounce=reflect(eye,n);
      float rim=pow(1.-abs(dot(eye,n)),3.);
      float fire=smoothstep(.34,.68,bent.y+.26*bent.x);
      float window=smoothstep(.6,.965,bounce.y-bounce.x*.58);
      float shine=smoothstep(.91,.99,dot(bounce,vec3(.57,.29,.768)));
      vec3 clear=diffuseColor.rgb*(.68+.51*fire+.28*max(0.,n.y)+.26*rim);
      float energy=min(1.,dot(diffuseColor.rgb,vec3(.53,.71,.38)));
      diffuseColor.rgb=clear+energy*(vec3(.44,.78,1.)*rim*.54+vec3(.97,.91,.69)*(.51*window+.98*shine));
      `)
  }
  return material
}
