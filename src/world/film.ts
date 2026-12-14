import { T } from './kit.ts'

const vertex = `varying vec2 vUv;
void main(){vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}`

// Store ambient contact in the spare alpha channel of the second bloom
// pass. Opposing samples cancel the slope of a plane. All radii are
// measured in world space and follow the eye through every camera cut.
const depth = `
uniform sampler2D surface;
uniform vec2 clipping,pixel;
float depthAt(vec2 uv) {
  float z=texture2D(surface,uv).x;
  return clipping.x/(clipping.y-z);
}
`
const blur = depth+`varying vec2 vUv; uniform sampler2D source; uniform vec2 axis;uniform float filterBright;
uniform float contact;
float heightAt(vec2 at,float z){
  float d=z-depthAt(at);
  return clamp(d*4.2,-1.,1.)*(1.-smoothstep(.36,1.21,abs(d)));
}
float valley(vec2 o,float z){
  return max(0.,heightAt(vUv-o,z)+heightAt(vUv+o,z)-.094);
}
float cavity(){
  float z=depthAt(vUv);
  vec2 d=pixel*clamp(134./z,5.,17.);
  float a=valley(d*vec2(1.,0.),z)+valley(d*vec2(0.,1.),z);
  if(contact>1.5)a+=valley(d*vec2(.41,.41),z)+valley(d*vec2(.41,-.41),z);
  else a*=1.4;
  return 1.-min(.39,.109*a);
}
vec3 tap(vec2 at){
  vec3 v=texture2D(source,at).rgb;
  float light=max(max(v.r,v.g),v.b);
  return v*mix(1.,smoothstep(.43,1.,light),filterBright);
}
void main(){
  vec3 b=tap(vUv)*.226;
  b+=(tap(vUv-axis*1.39)+tap(vUv+axis*1.39))*.309;
  b+=(tap(vUv-axis*3.231)+tap(vUv+axis*3.231))*.078;
  gl_FragColor=vec4(b,contact>0. ? cavity() : 1.);
}`
const shader = depth+`varying vec2 vUv;
uniform sampler2D image;uniform sampler2D soft;uniform sampler2D halo;
uniform float dim,flash,cave,alarm,hush,gain,noise,strength,blue,heat,black;
uniform vec2 center;
uniform float aperture,focus,quality;
// Solve the local edge tangent at display resolution. Sampling *along*
// it keeps the struck brass lines narrow without history or MSAA resolves.
vec3 lens(vec2 u){
  vec3 c=texture2D(image,u).rgb;
  if(quality<.25)return c;
  // Light touch graphics resolve edges without sampling depth for defocus.
  float blur=quality>.75?aperture*smoothstep(.105,.57,1.-focus/depthAt(u)):0.;
  vec2 d=pixel*(.52+blur*2.15);
  vec3 tl=texture2D(image,u+vec2(-d.x,d.y)).rgb;
  vec3 tr=texture2D(image,u+d).rgb;
  vec3 bl=texture2D(image,u-d).rgb;
  vec3 br=texture2D(image,u+vec2(d.x,-d.y)).rgb;
  vec3 softFocus=(tl+tr+bl+br)*.25;
  float a=luminance(tl),b=luminance(tr),e=luminance(bl),f=luminance(br);
  float m=luminance(c),hi=max(max(a,b),max(e,f)),lo=min(min(a,b),min(e,f));
  float span=max(m,hi)-min(m,lo);
  if(span>max(.014,.14*hi)){
    vec2 dir=vec2(a+b-e-f,a+e-b-f);
    vec2 stepUV=pixel*dir/(max(abs(dir.x),abs(dir.y))+.008);
    vec3 pair=.5*(texture2D(image,u-.72*stepUV).rgb+texture2D(image,u+.72*stepUV).rgb);
    float l=luminance(pair);
    // A single-pixel marking can sit outside all four diagonals. Protect
    // that extremum instead of washing out the face and lettering.
    float preserve=smoothstep(.01,.086,max(lo-m,m-hi));
    float coverage=mix(.63,.105,preserve)*smoothstep(.041,.198,span);
    c=mix(c,(l>=lo&&l<=hi?pair:softFocus),coverage);
  }
  return mix(c,softFocus,blur);
}
void main(){
  vec2 u=vUv;vec2 p=(u-.5)*vec2(1.04,.93);
  float mask=dot(p,p);
  float v=1.-smoothstep(.063,.616,mask)*.87;
  v*=.74+.26*smoothstep(.0,.33,u.y);
  if(heat>0.){
    float ember=sin(u.y*143.-heat*4.+3.*sin(u.x*31.+heat));
    float offset=(ember+.5*sin(u.y*41.-heat*3.));
    u.x+=.0015*offset*smoothstep(.385,.635,u.y);
  }
  vec4 low=texture2D(soft,u);
  vec3 c=lens(u)*low.a;
  vec3 bloom=low.rgb*.29+texture2D(halo,u).rgb*.51;
  c+=bloom*strength;
  float l=dot(c,vec3(.21,.72,.07));
  c=mix(vec3(l),c,1.105-.65*hush);
  c*=mix(vec3(.93,.94,1.01),vec3(.83,1.,1.),cave);
  c+=mix(vec3(.0012,.0028,.0077),vec3(.0026,.0074,.016),cave)*(1.-smoothstep(.0,.22,l))*(1.-black);
  c=max(c,vec3(0.));
  c*=gain*v;
  // Pressure loss first takes peripheral light. A slim amber edge follows
  // the glass instead of washing the whole frame with red.
  float pressure=smoothstep(.165,.438,mask);
  c*=1.-pressure*alarm*.48;
  c+=vec3(.165,.045,.008)*alarm*pressure*pressure;
  c+=vec3(.025,.142,.146)*blue*smoothstep(.17,.54,mask);
  float d=length((u-center)*vec2(1.74,1.));
  c+=vec3(1.,.77,.39)*flash*exp(-7.*d);
  float light=mix(1.,1.-smoothstep(.08,.81,d),hush);
  c*=dim*light;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float n=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor.rgb+=(n-.5)*noise*dim;
}`

export class Film {
  private readonly scene=new T.Scene()
  private readonly camera=new T.Camera()
  private readonly screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial())
  private readonly surface=new T.DepthTexture(2,2,T.UnsignedIntType)
  private readonly focal={
    surface:{value:this.surface},pixel:{value:new T.Vector2()},clipping:{value:new T.Vector2()},
  }
  private readonly target=new T.WebGLRenderTarget(2,2,{depthBuffer:true,depthTexture:this.surface,colorSpace:T.SRGBColorSpace})
  private readonly blurA=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly blurB=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly haloA=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly haloB=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly blurMat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:blur,depthTest:false,depthWrite:false,
    uniforms:{...this.focal,contact:{value:0},source:{value:this.target.texture},axis:{value:new T.Vector2()},filterBright:{value:1}}})
  readonly params={
    ...this.focal,focus:{value:10},aperture:{value:.45},quality:{value:0},
    dim:{value:1},flash:{value:0},cave:{value:0},alarm:{value:0},hush:{value:0},gain:{value:1},
    heat:{value:0},black:{value:0},noise:{value:.012},strength:{value:1},blue:{value:0},center:{value:new T.Vector2(.5,.5)},
    image:{value:this.target.texture},soft:{value:this.blurB.texture},halo:{value:this.haloB.texture},
  }
  private readonly finish=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:shader,uniforms:this.params,depthWrite:false,depthTest:false})
  private quality=1
  constructor(private renderer:T.WebGLRenderer) {
    this.screen.frustumCulled=false
    this.scene.add(this.screen)
    renderer.toneMapping=T.NeutralToneMapping
  }
  resize(w:number,h:number,quality:number,detail=Number(quality>0),smoothEdges=false){
    this.quality=detail===0?0:quality===3?2:1
    const d=this.quality===2?4:5
    this.params.quality.value=detail || (smoothEdges ? .5 : 0)
    this.focal.pixel.value.set(1/w,1/h)
    this.target.setSize(w,h)
    for(const t of [this.blurA,this.blurB])t.setSize(Math.max(2,w/d|0),Math.max(2,h/d|0))
    for(const t of [this.haloA,this.haloB])t.setSize(Math.max(2,w/12|0),Math.max(2,h/12|0))
  }
  private blur(source:T.WebGLRenderTarget,output:T.WebGLRenderTarget,x:number,y:number,filter:number){
    this.blurMat.uniforms.contact.value=output===this.blurB?this.quality:0
    this.blurMat.uniforms.source.value=source.texture
    this.blurMat.uniforms.axis.value.set(x/output.width,y/output.height)
    this.blurMat.uniforms.filterBright.value=filter
    this.renderer.setRenderTarget(output)
    this.renderer.render(this.scene,this.camera)
  }
  async prepare(scene:T.Scene,camera:T.Camera) {
    // Submit all programs before any draw has to wait for the driver. Use
    // the real targets so Three selects the same colour and lighting paths.
    const r=this.renderer
    r.setRenderTarget(this.target)
    const prepare=r.extensions.has('KHR_parallel_shader_compile')?
      (s:T.Scene,c:T.Camera)=>r.compileAsync(s,c):(s:T.Scene,c:T.Camera)=>r.compile(s,c)
    const materials=prepare(scene,camera)
    this.screen.material=this.blurMat
    r.setRenderTarget(this.blurA)
    const bloom=prepare(this.scene,this.camera)
    this.screen.material=this.finish
    r.setRenderTarget(null)
    await Promise.all([materials,bloom,prepare(this.scene,this.camera)])
  }
  render(scene:T.Scene,camera:T.PerspectiveCamera) {
    const r=this.renderer
    const ratio=camera.far/(camera.far-camera.near)
    this.focal.clipping.value.set(camera.near*ratio,ratio)
    r.setRenderTarget(this.target)
    r.render(scene,camera)
    this.screen.material=this.blurMat
    this.blur(this.target,this.blurA,1,0,1)
    this.blur(this.blurA,this.blurB,0,1,0)
    if(this.quality>0){
      this.blur(this.blurB,this.haloA,1.2,0,0)
      this.blur(this.haloA,this.haloB,0,1.2,0)
      this.params.halo.value=this.haloB.texture
    }else this.params.halo.value=this.blurB.texture
    this.screen.material=this.finish
    r.setRenderTarget(null)
    r.render(this.scene,this.camera)
  }
}
