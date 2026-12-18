// Tailoring in rest coordinates, independent of the UV seams of each
// outfit. Keep the coordinates on the original vertex when it is skinned,
// resized for a resident, or later displaced by a hit.
import * as T from 'three';
import { zoneOf } from '../game/outfits.js';

const finish = /* glsl */ `
varying vec3 vCut;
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
 #ifdef CUT_CLOTH
   // Woven twill on cloth, faded out beyond its sampling limit.
   float weave=sin(4.2*(p.x+p.z)+2.1*y)*cos(y*6.);
   paint*=1.+.09*weave*(1.-smoothstep(.34,.95,aa));
   rough=clamp(.82*rough+.17,.62,.93);
   float arm=smoothstep(199.,223.,x)*step(0.,y);
   float top=step(x,200.)*step(123.,y);
   float yoke=y-415.-.245*x;
   float side=x-143.+.06*(y-243.);
   float seam=min(abs(yoke),abs(side));
   float cuff=(x-y)*.707;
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
     paint=mix(paint,carbon,arm*trim(cuff+40.,12.,aa)*.72);
     paint=mix(paint,ivory,arm*trim(cuff+45.,2.,aa)*.88);
     #else
     paint*=1.-.37*arm*trim(cuff-202.,5.,aa);
     #endif
   #endif
   #ifdef CUT_TROUSERS
     float tape=trim(z+5.,13.,aa)*smoothstep(121.,151.,x);
     paint*=1.-.38*tape;
     paint+=vec3(.064)*stitching*trim(abs(z+5.)-10.,1.,aa)*smoothstep(121.,151.,x);
     paint*=1.-.18*trim(y+481.+.24*abs(x-106.),51.,aa);
   #endif
 #endif
}
`;

class GarmentMaterial extends T.MeshStandardMaterial {
  copy(source) {
    super.copy(source);
    this.cut = source.cut;
    return this;
  }
  customProgramCacheKey() {
    return 'garment-1-' + this.cut;
  }
  onBeforeCompile(shader) {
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

export function finishGarment(m) {
  if (!m.isSkinnedMesh || m.material instanceof GarmentMaterial) return;
  const name = m.userData.name || m.name,
    zone = zoneOf(name)?.key;
  const tag = name.includes('Helm_visor_metal')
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
  if (tag === 'HELM' || tag === 'PLATE') material.normalScale?.set(0.23, 0.23);
  m.material = material;
}
