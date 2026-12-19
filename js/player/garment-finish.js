// Tailoring in rest coordinates, independent of the UV seams of each
// outfit. Keep the coordinates on the original vertex when it is skinned,
// resized for a resident, or later displaced by a hit.
import * as T from 'three';
import { zoneOf } from '../game/outfits.js';

const finish = /* glsl */ `
varying vec3 vCut;
uniform vec4 livery;
float edgeAA(float d,float aa){return 1.-smoothstep(-aa,aa,d);}
float trim(float d,float w,float aa){return edgeAA(abs(d)-w,aa);}
float boxMark(vec2 q,vec2 halfSize,float aa){
  vec2 b=abs(q)-halfSize;
  return edgeAA(max(b.x,b.y),aa);
}
void tailoring(inout vec3 paint,inout float rough,inout float metal){
 vec3 p=vCut*1000.;
 float x=abs(p.x),y=p.y,z=p.z;
 float aa=max(.32,.57*length(fwidth(p)));
 float nearDetail=1.-smoothstep(1.4,4.8,aa);
 vec3 carbon=vec3(.012,.019,.027),nickel=vec3(.32,.375,.39);
 vec3 ivory=vec3(.76,.76,.66),amber=vec3(.94,.376,.063);
 #ifdef CUT_GLASS
   float lens=smoothstep(648.,675.,y)*(1.-smoothstep(742.,764.,y))*smoothstep(66.,98.,z);
   paint=mix(vec3(.035,.044,.054),vec3(.011,.042,.062)+vec3(.028,.045,.062)*smoothstep(675.,749.,y),lens);
   rough=mix(.35,.125,lens);
   metal=mix(.63,.46,lens);
 #endif
 #ifdef CUT_HELM
   float frame=y-635.+.245*x;
   float border=550.+.16*x+max(0.,z-120.)*.125;
   float cheek=abs(z-115.)+.92*(y-625.);
   float seam=min(abs(y-border-18.),abs(cheek-18.));
   float inset=trim(y-border-20.,13.,aa)*(1.-smoothstep(130.,157.,z));
   float mask=smoothstep(90.,108.,x)*(1.-smoothstep(75.,105.,z));
   paint*=1.-.34*inset-.23*mask;
   paint=mix(paint,carbon,.86*trim(y-border-7.,5.,aa));
   paint=mix(paint,carbon,.72*trim(seam,1.25,aa)*nearDetail);
   float brow=trim(y-763.+.122*x,3.,aa)*smoothstep(76.,104.,z);
   float crest=trim(x-39.-.09*(z-44.),2.,aa)*smoothstep(743.,768.,y);
   paint=mix(paint,carbon,max(brow,.61*crest));
   paint=mix(paint,amber,.96*boxMark(vec2(z-87.,frame-5.),vec2(13.,3.),aa)*step(92.,x));
   float vent=step(91.,x)*boxMark(vec2(z+25.,y-657.),vec2(22.,28.),aa);
   paint=mix(paint,carbon,vent*trim(mod(y+z*.26,9.)-4.5,2.7,aa));
   rough=.36+.11*inset;metal=.21;
 #endif
 #ifdef CUT_PLATE
   float torso=step(90.,y)*step(x,187.);
   float upper=step(330.,y)*step(187.,x);
   float front=torso*step(30.,z);
   float bib=y-417.-max(0.,x-42.)*.39;
   float panel=x-127.+.31*max(0.,310.-y);
   float bands=min(abs(bib),abs(panel));
   float chestEdge=trim(bands,1.7,aa)*front;
   float gusset=max(smoothstep(0.,6.,bib),smoothstep(0.,7.,panel))*front;
   float armLine=(x-y)*.707+122.;
   float segment=trim(armLine,16.,aa)*upper;
   paint*=1.-.38*gusset;
   paint=mix(paint,carbon,max(.88*chestEdge,.81*segment));
   paint=mix(paint,nickel,.75*front*trim(bands-3.,.64,aa)*nearDetail);
   float centre=front*boxMark(vec2(x,y-319.),vec2(8.,108.),aa);
   paint=mix(paint,carbon,centre*.82);
   paint=mix(paint,nickel,front*trim(x-9.,.8,aa)*nearDetail*step(220.,y)*step(y,425.));
   // Recessed paired fasteners, a ceramic service stripe and chest insignia.
   float bolt=min(length(vec2(x-111.,y-424.)),length(vec2(x-94.,y-263.)));
   paint=mix(paint,carbon,front*edgeAA(bolt-4.4,aa));
   paint=mix(paint,nickel,front*edgeAA(bolt-2.4,aa)*nearDetail);
   paint=mix(paint,amber,upper*max(trim(armLine-10.,3.,aa),.7*trim(armLine+1.,1.3,aa)));
   vec2 crestP=vec2(p.x-72.,y-363.);
   float arrow=abs(crestP.x)*1.28+crestP.y;
   float emblem=boxMark(crestP,vec2(19.,16.),aa)*max(trim(arrow-9.,3.4,aa),trim(arrow+4.,1.9,aa));
   paint=mix(paint,ivory,front*emblem);
   vec2 panelP=vec2(p.x+74.,y-367.);
   float tab=boxMark(panelP,vec2(30.,10.),aa);
   paint=mix(paint,carbon,front*tab);
   paint=mix(paint,amber,front*tab*boxMark(panelP+vec2(18.,0.),vec2(6.,4.),aa));
   paint=mix(paint,ivory,front*boxMark(panelP-vec2(7.,0.),vec2(12.,4.),aa)*trim(mod(panelP.x-1.,6.)-3.,1.9,aa));
   float fore=step(335.,x)*trim((x-y)*.707-200.,8.,aa);
   float shin=step(y,-100.)*trim(y+438.+.18*x,6.,aa);
   paint=mix(paint,carbon,max(fore,shin)*.76);
   float lip=smoothstep(547.,578.,y);
   paint*=1.-.55*lip;
   if (!gl_FrontFacing) paint=mix(paint,carbon,.91);
   metal=.28+.12*segment;
   rough=.465+.095*gusset;
 #endif
 #ifdef CUT_WEB
   // Fine warp and a heavier check in the nylon. Keep the detail tied
   // to the fabric instead of the screen, with a soft distance fade.
   float u=p.x+.63*p.z, v=p.y-.47*p.z;
   float rip=max(trim(mod(u,8.)-4.,.38,aa),trim(mod(v,8.)-4.,.38,aa));
   float grain=sin(3.72*u+.74*v)*cos(4.87*v);
   paint*=.98+.095*rip*nearDetail+.14*grain*(1.-smoothstep(.35,1.12,aa));
   rough=clamp(rough+.05*grain*nearDetail,.62,.91);
 #endif
 #ifdef CUT_CLOTH
   // Woven twill on cloth, faded out beyond its sampling limit.
   float weave=sin(4.2*(p.x+p.z)+2.1*y)*cos(y*6.);
   paint*=1.+.09*weave*(1.-smoothstep(.34,.95,aa));
   rough=clamp(.82*rough+.17,.62,.93);
   // The abdomen can be wider than 200 mm. Disambiguate it from
   // the 45-degree sleeves before applying insignia or reflective tape.
   float arm=smoothstep(184.,217.,x)*smoothstep(511.,592.,x+y);
   float top=step(x,200.)*step(123.,y);
   float yoke=y-415.-.245*x;
   float side=x-143.+.06*(y-243.);
   float seam=min(abs(yoke),abs(side));
   float cuff=(x-y)*.707;
   float shoulder=step(380.,y)*smoothstep(128.,174.,x);
   float longSeam=abs(x-136.+.13*(y-200.));
   float elbow=trim(cuff-99.,67.,aa)*arm;
   float shadow=smoothstep(40.,145.,x)*step(112.,y)*step(x,195.);
   // Soft shading at the underarm and along the armhole seam.
   paint*=1.-.17*shadow*(1.-smoothstep(280.,450.,y));
   paint*=1.-.16*elbow*(1.-smoothstep(-35.,5.,z));
   paint*=1.-.22*trim(longSeam,2.2,aa)*top;
   // Cross-grain ribs at the cuff and a stitched hem.
   float rib=arm*smoothstep(306.,321.,cuff);
   paint*=1.-rib*(.18+.05*sin(2.7*z)*nearDetail);
   float weltLine=arm*trim(cuff-311.,2.2,aa);
   paint=mix(paint,carbon,weltLine*.68);
   float stitching=trim(mod(y+2.*x+.7*z,7.)-3.5,1.85,aa)*nearDetail;
   #ifdef CUT_JACKET
     paint*=1.-.19*top*smoothstep(0.,8.,yoke);
     paint=mix(paint,carbon,.58*top*trim(seam,1.45,aa));
     paint+=vec3(.081,.075,.068)*stitching*top*trim(seam-4.,.7,aa);
     #ifdef CUT_SERVICE
     float badge=step(50.,z)*boxMark(vec2(p.x-76.,y-366.),vec2(29.,8.5),aa);
     paint=mix(paint,carbon,badge*.86);
     paint=mix(paint,ivory,badge*boxMark(vec2(p.x-70.,y-366.),vec2(18.,3.),aa)*trim(mod(p.x,6.)-3.,1.4,aa));
     paint=mix(paint,amber,badge*boxMark(vec2(p.x-97.,y-366.),vec2(3.,4.),aa));
     #else
     float welt=step(79.,z)*boxMark(vec2(x-92.,y-294.+.12*x),vec2(36.,3.1),aa);
     paint=mix(paint,carbon,welt*.64);
     #endif
     paint*=1.-arm*.38*smoothstep(279.,287.,cuff);
     #ifdef CUT_SERVICE
       // A small woven sleeve tab replaces the repeated white arm bands.
       float tab=boxMark(vec2(cuff+35.,z-6.),vec2(37.,29.),aa)*arm*step(0.,p.x);
       paint=mix(paint,carbon,tab*.8);
       paint=mix(paint,ivory,tab*trim(cuff+54.,3.8,aa)*step(abs(z-6.),17.));
       paint=mix(paint,amber,tab*trim(cuff+39.,3.2,aa)*step(abs(z-13.),10.));
     #else
       paint*=1.-.37*arm*trim(cuff-202.,5.,aa);
     #endif
     #if defined(STYLE_LIFEGUARD) || defined(STYLE_ICEFIELD)
       vec3 signal=vec3(.97,.204,.035);
       float tape=arm*trim(cuff+10.,39.,aa);
       paint=mix(paint,signal,max(tape,shoulder)*.9);
       float safety=arm*max(trim(cuff+24.,10.,aa),trim(cuff-3.,5.,aa));
       paint=mix(paint,ivory,safety);
       rough=mix(rough,.34,safety);
       paint=mix(paint,carbon,.61*arm*trim(cuff-223.,75.,aa));
       paint=mix(paint,carbon,.46*step(y,179.)*smoothstep(130.,150.,x)*step(x,198.));
     #elif defined(STYLE_DOCKMASTER)
       vec3 gold=vec3(.82,.53,.18);
       float rank=arm*max(trim(cuff-207.,11.,aa),max(trim(cuff-233.,5.,aa),trim(cuff-251.,5.,aa)));
       paint=mix(paint,gold,rank);
       metal=mix(metal,.57,rank);
       paint=mix(paint,carbon,.6*top*smoothstep(450.,460.,y));
     #elif defined(STYLE_SWITCHBACK)
       float cape=smoothstep(392.,405.,y-.18*x);
       paint=mix(paint,carbon,.76*max(shoulder,cape));
       paint=mix(paint,ivory,.7*trim(y-.18*x-394.,3.5,aa)*step(0.,y));
       paint=mix(paint,carbon,.77*arm*smoothstep(159.,165.,cuff));
       paint=mix(paint,amber,arm*trim(cuff-174.,3.5,aa));
       paint=mix(paint,carbon,.49*top*step(0.,z)*trim(p.x,6.,aa));
     #elif defined(STYLE_SALVAGE)
       float band=arm*trim(cuff-176.,56.,aa);
       paint=mix(paint,carbon,.85*band);
       paint=mix(paint,amber,band*trim(mod(cuff+z*.52,33.)-16.,6.,aa));
       paint=mix(paint,carbon,.64*shoulder);
     #elif defined(STYLE_NIGHTWATCH)
       float mark=trim(cuff+33.,9.,aa)*arm;
       paint=mix(paint,vec3(.08,.58,.51),mark*.77);
     #endif
     // One shared program for the street cast. Trim is measured in mm on
     // the unposed garment, including the far side of each sleeve.
     if(livery.w>.5){
       float code=livery.w, band=0., foil=0.;
       float diagonal=p.x-.62*(y-302.);
       float chevron=y-398.-.36*x;
       vec2 seal=vec2(p.x+87.,y-375.);
       if(code<1.5){
         float sash=trim(diagonal,33.,aa)*top;
         paint=mix(paint,vec3(.046,.019,.05),sash*.94);
         band=trim(abs(diagonal)-29.,3.,aa)*top+arm*trim(abs(cuff-250.)-10.,4.,aa);
         foil=1.;
       }else if(code<2.5){
         band=arm*trim(abs(cuff-37.)-13.,5.,aa)+top*trim(chevron,3.,aa);
       }else if(code<3.5){
         band=top*trim(chevron,13.,aa)+arm*trim(cuff-44.,22.,aa);
       }else if(code<4.5){
         float tape=top*trim(x-110.+.08*y,17.,aa)+arm*trim(cuff-103.,24.,aa);
         band=tape*(.48+.52*trim(mod(y+.24*x,21.)-10.5,6.,aa));
       }else if(code<5.5){
         band=top*trim(chevron+44.,56.,aa)+arm*trim(cuff+4.,83.,aa);
         foil=trim(chevron-12.,3.,aa)*top;
         paint=mix(paint,amber,foil);
       }else{
         band=arm*trim(abs(cuff-107.)-23.,12.,aa)*step(0.,p.x);
         float claw=trim(mod(p.x+.52*y,24.)-12.,6.,aa);
         band+=claw*boxMark(vec2(p.x+.52*y-164.,y-302.),vec2(34.,64.),aa)*step(z,0.);
       }
       paint=mix(paint,livery.rgb,.95*min(band,1.));
       metal=mix(metal,.51,min(foil*band,1.));
       float crestMask=step(42.,z)*boxMark(seal,vec2(25.,31.),aa);
       float pin=trim(abs(seal.x)+abs(seal.y)-18.,3.7,aa);
       paint=mix(paint,mix(carbon,code<4.5?livery.rgb:amber,pin),crestMask);
     }
   #endif
   #ifdef CUT_TROUSERS
     float tape=trim(z+5.,13.,aa)*smoothstep(121.,151.,x);
     paint*=1.-.38*tape;
     paint+=vec3(.064)*stitching*trim(abs(z+5.)-10.,1.,aa)*smoothstep(121.,151.,x);
     paint*=1.-.18*trim(y+481.+.24*abs(x-106.),51.,aa);
     #if defined(STYLE_ICEFIELD) || defined(STYLE_SWITCHBACK) || defined(STYLE_NIGHTWATCH)
       float knee=boxMark(vec2(x-116.,y+428.+.18*x),vec2(75.,102.),aa);
       paint=mix(paint,carbon,knee*.58);
       paint+=vec3(.042)*knee*trim(mod(y+.12*x,17.)-8.,1.1,aa)*nearDetail;
     #endif
   #endif
 #endif
}
`;

class GarmentMaterial extends T.MeshStandardMaterial {
  copy(source) {
    super.copy(source);
    this.cut = source.cut;
    this.livery = new T.Vector4(0,0,0,0);
    return this;
  }
  customProgramCacheKey() {
    return 'garment-1-' + this.cut;
  }
  onBeforeCompile(shader) {
    shader.uniforms.livery = { value:this.livery };
    shader.vertexShader =
      'attribute vec3 patternPoint; varying vec3 vCut;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCut=patternPoint;');
    shader.fragmentShader =
      this.cut +
      '\n' +
      finish +
      shader.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n tailoring(diffuseColor.rgb,roughnessFactor,metalnessFactor);',
      );
  }
}

export function finishGarment(m, cut = null) {
  if (!m.isSkinnedMesh || m.material instanceof GarmentMaterial) return;
  const name = m.userData.name || m.name,
    zone = zoneOf(name)?.key;
  const tag = /^(Pack|Webbing)$/.test(name)
    ? 'WEB'
    : name.includes('Helm_visor_metal')
      ? 'GLASS'
      : name === 'Helm'
        ? 'HELM'
        : zone === 'plates'
          ? 'PLATE'
          : ['jacket', 'top', 'suit'].includes(zone)
            ? 'CLOTH\n#define CUT_JACKET'
            : zone === 'legs'
              ? 'CLOTH\n#define CUT_TROUSERS'
              : /^(Gloves|Belt|Vest_strap|Boot_strap|Crew_strap)/.test(name)
                ? 'CLOTH'
                : null;
  if (!tag) return;
  const g = m.geometry;
  if (!g.getAttribute('patternPoint')) {
    const basis = m.skeleton.boneInverses[m.skeleton.bones.findIndex((b) => b.name === 'pelvis')];
    const p = g.attributes.position,
      v = new T.Vector3(),
      points = new Float32Array(3 * p.count);
    for (let i = 0; i < p.count; i++)
      v.fromBufferAttribute(p, i)
        .applyMatrix4(basis)
        .toArray(points, i * 3);
    g.setAttribute('patternPoint', new T.BufferAttribute(points, 3));
  }
  const material = new GarmentMaterial().copy(m.material);
  material.cut = '#define CUT_' + tag;
  if (/^(Crew|Pilot|Officer|Flight|Suit|Field)/.test(name)) material.cut += '\n#define CUT_SERVICE';
  if (cut && tag.startsWith('CLOTH')) material.cut += '\n#define STYLE_' + cut.toUpperCase();
  if (tag === 'HELM' || tag === 'PLATE') material.normalScale?.set(0.23, 0.23);
  m.material = material;
}
