import { Vector3, Vector4 } from 'three';

// Project wear in bind space before skinning, so a paint edge stays on the
// same triangles even on panels split between two bones. Dimensions in metres.
const surface = /* glsl */ `
varying vec3 vPlate;
uniform vec4 impacts[96];
uniform int hitCount;
float grit(vec2 uv){
  vec3 t=fract(vec3(uv.xyx)*vec3(.1031,.103,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float grain(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(grit(i),grit(i+vec2(1,0)),f.x),
             mix(grit(i+vec2(0,1)),grit(i+vec2(1,1)),f.x),f.y);
}
void plateWear(inout vec3 paint,inout float rough,inout float metal,inout float displacement){
  for(int j=0;j<32;j++){
    if(j>=hitCount)break;
    vec4 hit=impacts[3*j];
    vec3 delta=vPlate-hit.xyz;
    if(dot(delta,delta)>.007)continue;
    vec3 n=impacts[3*j+1].xyz,x=impacts[3*j+2].xyz;
    if(abs(dot(delta,n))>.018)continue;
    vec2 q=vec2(dot(delta,x),dot(delta,cross(n,x)));
    vec2 mm=q*1000.;
    float speck=grain(mm*.83),chatter=grain(mm*.24),edge=chatter*.7+speck*.3-.5;
    float strip=0.,shadow=0.,cut=0.;
    if(hit.w<.5){
      // A small oblique crater with a ragged edge and a dark centre.
      float r=length(mm*vec2(.86,1.05))+edge*6.;
      strip=1.-smoothstep(8.,11.,r);
      shadow=1.-smoothstep(3.,8.,r);
      cut=-.0035*(1.-smoothstep(0.,8.,r));
    }else if(hit.w<1.5){
      // A narrow leading scrape, two finer broken trails and a tapered tail.
      float t=mm.x*.016;
      float y=abs(mm.y+.6*t*t+edge*1.4);
      float w=max(0.,1.-t*t);
      float scratch=abs(y-3.5*w);
      strip=(1.-smoothstep(.25,1.65,y-1.4*w))*smoothstep(0.,.24,w);
      strip=max(strip,(1.-smoothstep(.1,.75,scratch))*smoothstep(.3,.62,chatter)*w);
      cut=-.00052*strip;
      shadow=.42*strip*(1.-smoothstep(.2,1.15,y));
    }else if(hit.w>2.5){
      // A split along the blade edge, a dark centre and a broken wet
      // margin. All three use the struck triangle's rest coordinates.
      float r=length(mm*vec2(.70,1.08))+edge*9.;
      float slit=length(vec2(mm.x*.42,mm.y+.07*mm.x+2.*edge));
      float hole=1.-smoothstep(6.,10.,slit);
      float wet=(1.-smoothstep(14.,38.,r))*(.58+.42*chatter);
      wet=max(wet,step(.81,speck)*(1.-smoothstep(24.,53.,r)));
      paint=mix(paint,vec3(.24,.006,.009)*(.56+.62*chatter),wet);
      paint=mix(paint,vec3(.018,.001,.002),hole);
      rough=mix(rough,.26+.15*speck,max(wet,hole));
      metal*=1.-max(wet,hole);
      displacement-=.005*hole;
      continue;
    }else{
      // The geometry carries the broad deformation. Paint breaks only on
      // the impact face and along a few small stress folds, never a full ring.
      vec2 d=mm*vec2(.87,1.17);
      float r=length(d)+edge*5.;
      float face=length(d*vec2(.86,1.36)+vec2(4.,1.));
      float vein=abs(d.y+.18*d.x+edge*2.4);
      float stress=(1.-smoothstep(.1,1.3,vein))*(1.-smoothstep(12.,33.,r));
      strip=max(stress*.83,(1.-smoothstep(6.,18.,face))*smoothstep(.4,.78,chatter*.7+speck*.3));
      shadow=.21*(1.-smoothstep(0.,34.,r));
      cut=-.00165*(1.-smoothstep(3.,18.,face))-.00042*stress;
    }
    paint=mix(paint,vec3(.32,.34,.36)*(.55+.65*speck),strip);
    paint*=1.-.91*shadow;
    rough=mix(rough,.37+.19*speck,strip);
    metal=mix(metal,.78,strip);
    displacement+=cut+.00022*(speck-.5)*strip;
  }
}
`;

export function plateFinish(panel) {
  const original = panel.material;
  const hits = { value: Array.from({ length: 96 }, () => new Vector4()) },
    count = { value: 0 };
  const make = (m) => {
    const copy = m.clone();
    const previous = copy.onBeforeCompile.bind(copy);
    copy.customProgramCacheKey = () => 'aeternum-plate-3-' + m.customProgramCacheKey();
    copy.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.impacts = hits;
      shader.uniforms.hitCount = count;
      shader.vertexShader =
        'varying vec3 vPlate;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlate=position;');
      shader.fragmentShader =
        surface +
        shader.fragmentShader
          .replace(
            '#include <metalnessmap_fragment>',
            `
        #include <metalnessmap_fragment>
        float dentDetail=0.;
        plateWear(diffuseColor.rgb,roughnessFactor,metalnessFactor,dentDetail);
      `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 r1=cross(dy,normal),r2=cross(normal,dx);
        float det=dot(dx,r1);
        vec3 grad=dFdx(dentDetail)*r1+dFdy(dentDetail)*r2;
        normal=normalize(max(abs(det),1e-10)*normal-sign(det)*grad);
      `,
          );
    };
    return copy;
  };
  panel.material = Array.isArray(original) ? original.map(make) : make(original);
  let cursor = 0;
  return {
    add(record) {
      const i = 3 * cursor;
      cursor = (cursor + 1) % 32;
      count.value = Math.min(32, count.value + 1);
      hits.value[i].set(...record.center, record.kind === 'puncture' ? 3 : record.kind === 'dent' ? 2 : record.kind === 'graze' ? 1 : 0);
      hits.value[i + 1].set(...record.axis, 0);
      const axis = new Vector3(...record.axis);
      const tangent =
        record.tangent ||
        new Vector3(Math.abs(axis.x) < 0.8 ? 1 : 0, Math.abs(axis.x) < 0.8 ? 0 : 1, 0)
          .projectOnPlane(axis)
          .normalize()
          .toArray();
      hits.value[i + 2].set(...tangent, 0);
    },
    dispose() {
      for (const m of [].concat(panel.material)) m.dispose();
      panel.material = original;
    },
  };
}
