import { T } from './kit.ts'

const vertex = `varying vec2 vUv;
void main(){vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}`

const blur = `varying vec2 vUv; uniform sampler2D source; uniform vec2 axis;uniform float filterBright;
vec3 tap(vec2 at){
  vec3 v=texture2D(source,at).rgb;
  float light=max(max(v.r,v.g),v.b);
  return v*mix(1.,smoothstep(.43,1.,light),filterBright);
}
void main(){
  vec3 b=tap(vUv)*.226;
  b+=(tap(vUv-axis*1.39)+tap(vUv+axis*1.39))*.309;
  b+=(tap(vUv-axis*3.231)+tap(vUv+axis*3.231))*.078;
  gl_FragColor=vec4(b,1.);
}`
const shader = `varying vec2 vUv;
uniform sampler2D image;uniform sampler2D soft;uniform sampler2D halo;
uniform float dim,flash,cave,alarm,hush,gain,noise,strength,blue,heat,black;
uniform vec2 center;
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
  vec3 c=texture2D(image,u).rgb;
  vec3 bloom=texture2D(soft,u).rgb*.29+texture2D(halo,u).rgb*.51;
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
  private readonly target=new T.WebGLRenderTarget(2,2,{depthBuffer:true,colorSpace:T.SRGBColorSpace})
  private readonly blurA=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly blurB=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly haloA=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly haloB=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
  private readonly blurMat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:blur,depthTest:false,depthWrite:false,
    uniforms:{source:{value:this.target.texture},axis:{value:new T.Vector2()},filterBright:{value:1}}})
  readonly params={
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
  resize(w:number,h:number,quality:number,detail=Number(quality>0)){
    this.quality=detail
    const d=detail===0 ? 5 : 4
    const samples=quality>=3 ? 2 : 0
    if(this.target.samples!==samples){this.target.dispose();this.target.samples=samples}
    this.target.setSize(w,h)
    for(const t of [this.blurA,this.blurB])t.setSize(Math.max(2,w/d|0),Math.max(2,h/d|0))
    for(const t of [this.haloA,this.haloB])t.setSize(Math.max(2,w/12|0),Math.max(2,h/12|0))
  }
  private blur(source:T.WebGLRenderTarget,output:T.WebGLRenderTarget,x:number,y:number,filter:number){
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
    const materials=r.compileAsync(scene,camera)
    this.screen.material=this.blurMat
    r.setRenderTarget(this.blurA)
    const bloom=r.compileAsync(this.scene,this.camera)
    this.screen.material=this.finish
    r.setRenderTarget(null)
    await Promise.all([materials,bloom,r.compileAsync(this.scene,this.camera)])
  }
  render(scene:T.Scene,camera:T.Camera) {
    const r=this.renderer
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
