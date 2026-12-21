import { registerRoad } from '../world/road-deck.js';
import { avenues } from './avenues.js';
// Assembles a whole settlement's geometry: streets, sidewalks, pads, every building
// (shell + interior + furniture), streetlights and door leaves. Static geometry is
// merged per material per 128 m cell so the town costs tens of draw calls, not
// thousands, while frustum culling still works by cell.
import { share } from './share.js';
import { outRoutes } from '../gen/highways.js';
import { linksOfTown } from '../gen/network.js';
import { ladderOf, RAIL, RAIL_WIDE, RAIL_UP } from '../gen/climb.js';
import { spalls } from './fracture.js';
import * as THREE from 'three';
import { MeshBuilder } from './meshbuilder.js';
import { snapshot, ruinPass, breakPanes, collapsePass, fallStep, markSections } from './ruin.js';
import { structureOf, doorLost } from '../gen/structure.js';
import { materials } from './materials.js';
import { buildBuilding, facadeOf, emitForm, formOfBuilding } from './building-mesh.js';
import { buildingPlan } from '../gen/building.js';
import { surfaceHeight } from '../gen/surface.js';
import { terrainTime, terrainWind } from './terrain.js';
import { frontages } from './frontages.js';

import { MeshJobs } from '../core/mesh-jobs.js';
import { rememberForm } from './forms.js';
import { PLINTH } from '../core/units.js';

const cutJobs = new MeshJobs(new URL('./form-worker.js',import.meta.url));
const cutPlan = (plan,F) => ({...plan, fracture:F, props:plan.props.filter(p=>!F.lostProp(p))});
export { PLINTH };
import { SIDEWALK, asphaltHeight, PAVER_HEIGHT } from '../gen/pavement.js';
const CELL = 128;

function addPennants(group, poles, town) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ink = canvas.getContext('2d');
  ink.fillStyle = '#f4f0dd';
  ink.fillRect(0, 0, 256, 512);
  ink.fillStyle = '#152632';
  ink.fillRect(0, 0, 256, 18);
  ink.fillRect(0, 447, 256, 6);
  for (let line = 0; line < 5; line++) {
    ink.beginPath();
    ink.moveTo(0, 240 + line * 27);
    ink.lineTo(256, 107 + line * 27);
    ink.lineTo(256, 121 + line * 27);
    ink.lineTo(0, 254 + line * 27);
    ink.fill();
  }
  ink.textAlign = 'center';
  ink.font = 'bold 87px sans-serif';
  ink.fillText(town.toUpperCase().slice(0, 3), 128, 108, 221);
  ink.font = 'bold 31px sans-serif';
  ink.fillText(town.toUpperCase(), 128, 409, 218);
  for (let stitch = 0; stitch < 28; stitch++) ink.fillRect(2 + stitch * 9, 486, 5, 3);
  const cloth = new THREE.CanvasTexture(canvas);
  cloth.userData.townPrint = true;
  cloth.colorSpace = THREE.SRGBColorSpace;
  cloth.anisotropy = 4;
  const fabric = new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.94, side: THREE.DoubleSide });
  fabric.onBeforeCompile = shader => {
    shader.uniforms.streetWind = terrainWind;
    shader.uniforms.streetTime = terrainTime;
    const clothColor = THREE.ShaderChunk.map_fragment.replace('vMapUv', '(gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y))');
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', clothColor);
    shader.vertexShader = 'uniform vec2 streetWind; uniform float streetTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float loose = 1.0 - uv.y;
      float gust = min(1.0, length(streetWind) * 0.09);
      float phase = dot(instanceMatrix[3].xz, vec2(0.12, 0.21)) + streetTime * (1.7 + gust * 3.2);
      float wave = sin(phase - loose * 5.0 + uv.x * 1.4) + 0.22 * sin(phase * 2.3 - loose * 8.0);
      float lean = clamp(dot(streetWind, instanceMatrix[2].xz) * 0.047, -0.55, 0.55);
      transformed.z += loose * (lean + (0.045 + gust * 0.14) * wave);
      transformed.y += loose * (lean * lean * 0.42 + 0.03 * gust * wave);
    `);
  };
  const count = Math.ceil(poles.count / 3);
  const banners = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.78, 1.58, 5, 12), fabric, count);
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.06, 0.048, 0.05), materials().trim, count);
  const anchor = new THREE.Matrix4(), offset = new THREE.Matrix4(), color = new THREE.Color();
  const palette = [0xefa44d, 0x62bcb9, 0xd96643];
  for (let index = 0; index < count; index++) {
    poles.getMatrixAt(3 * index, anchor);
    banners.setMatrixAt(index, offset.makeTranslation(0.54, 3.76, 0).premultiply(anchor));
    banners.setColorAt(index, color.setHex(palette[index % palette.length]));
    bars.setMatrixAt(index, offset.makeTranslation(0.45, 4.55, 0).premultiply(anchor));
  }
  group.add(banners, bars);
}

// Building-local → settlement-mesh space (metres, world axes, origin at the town centre).
export function buildingFrame(s, b) {
  const rot = ([u, v]) => [u * s.cos - v * s.sin, 0, u * s.sin + v * s.cos];
  const o = rot(b.O);
  return [[o[0], s.h + PLINTH, o[2]], rot(b.ex), rot(b.ez)];
}

// Streets, pavements, pads and the roads out of town, in the town's own space. Cheap enough to stand for a town seen from far off.
import { townSignals } from '../gen/roadrules.js';
import { streetFrame } from '../gen/street-frame.js';
export function buildStreets(planet, s, routes = null) {
  const M = materials();
  const rotFrame = () => [[0, 0, 0], [s.cos, 0, s.sin], [-s.sin, 0, s.cos]];
  // ---- streets (flat plateau: exact heights)
  const gb = new MeshBuilder(); gb.setFrame(...rotFrame());
  const orient = lot => {
    const [origin,ex,ez]=buildingFrame(s,lot);
    origin[1]=0;
    gb.setFrame(origin,ex,ez);
  };
  const y = s.h;
  const flat = (mat, u0, v0, u1, v1, yy, col = [1, 1, 1]) =>
    gb.quad(mat, [[u0, yy, v1], [u1, yy, v1], [u1, yy, v0], [u0, yy, v0]], [0, 1, 0], [[u0, -v1], [u1, -v1], [u1, -v0], [u0, -v0]], col);
  const nodeRoads = new Map();
  for (const r of s.roads) for (const n of [r.na, r.nb]) (nodeRoads.get(n) || nodeRoads.set(n, []).get(n)).push(r);
  for (const r of s.roads) {
    const hw = r.w/2, alongU=r.skew || r.a[1]===r.b[1];
    const basis=r.skew && streetFrame(r);
    if (basis) orient({O:r.a,ex:[basis.u,basis.v],ez:[-basis.v,basis.u]});
    const lo=basis ? 0 : Math.min(...[r.a,r.b].map(p=>p[alongU?0:1]));
    const hi=basis ? basis.length : Math.max(...[r.a,r.b].map(p=>p[alongU?0:1]));
    const c=basis ? 0 : r.a[alongU?1:0];
    const yy = y + asphaltHeight(r);
    // Use road metres along/across, even for skew streets. The unused
    // lighting channel carries the half width so wear follows each lane.
    const x0=alongU?lo-hw:c-hw, x1=alongU?hi+hw:c+hw;
    const z0=alongU?c-hw:lo-hw, z1=alongU?c+hw:hi+hw;
    const bed=[[x0,yy,z1],[x1,yy,z1],[x1,yy,z0],[x0,yy,z0]];
    gb.quad(M.asphalt,bed,[0,1,0],bed.map(([x,,z])=>alongU?[x,c-z]:[z,x-c]),[1,1,1],hw);
    // sidewalks stop at crossing streets
    const perp = n => Math.max(0, ...nodeRoads.get(n).filter(o => s.lanes ? o.line!==r.line : (o.a[1] === o.b[1]) !== alongU).map(o => o.w / 2));
    const [nLo, nHi] = basis || (alongU ? r.a[0] : r.a[1]) <= (alongU ? r.b[0] : r.b[1]) ? [r.na, r.nb] : [r.nb, r.na];
    const s0 = lo + perp(nLo), s1 = hi - perp(nHi);
    for (const side of [-1, 1]) {
      const e0 = c + side * hw, e1 = c + side * (hw + SIDEWALK);
      if (alongU) flat(M.pavers, s0, Math.min(e0, e1), s1, Math.max(e0, e1), y + PAVER_HEIGHT); else flat(M.pavers, Math.min(e0, e1), s0, Math.max(e0, e1), s1, y + PAVER_HEIGHT);
      const edge = (material, start, stop, inset, width, lift, tint) => {
        const outer = e0 + side * inset, inner = outer - side * width;
        const low = Math.min(outer, inner), high = Math.max(outer, inner);
        if (alongU) flat(material, start, low, stop, high, lift, tint);
        else flat(material, low, start, high, stop, lift, tint);
      };
      if (s1 - s0 < 3) continue;
      edge(M.pavers, s0, s1, 0.18, 0.18, y + 0.054, [0.58, 0.55, 0.5]);
      if (r.w>=10 && s1-s0>10) {
        edge(M.marking,s0+3.35,s1-3.35,-.51,.1,yy+.002,[.95,.55,.12]);
        for(let d=s0+3.45;d<s1-3.7;d+=4.2)
          edge(M.marking,d,d+.22,.14,.13,y+.058,[1,.78,.44]);
      }
      for (let at = s0 + (side > 0 ? 2 : 7); at < s1 - 2; at += 16) {
        edge(M.asphalt, at - 0.32, at + 0.93, 0, 0.63, yy + 0.003, [0.53, 0.5, 0.47]);
        edge(M.trim, at, at + 0.65, -0.04, 0.37, yy + 0.006, [0.6, 0.62, 0.64]);
        for (let slot = 0; slot < 8; slot++) {
          const start = at + 0.04 + slot * 0.075;
          edge(M.asphalt, start, start + 0.036, -0.07, 0.31, yy + 0.009, [0.06, 0.06, 0.06]);
        }
        edge(M.pavers, at - 0.08, at + 0.73, 1.12, 0.93, y + 0.053, [0.66, 0.68, 0.7]);
      }
    }
    for (let t = lo + hw + 3; t < hi - hw - 3; t += r.arterial ? 6 : 8) { // centre dashes: this side's yours, that side's theirs
      if (alongU) flat(M.marking, t, c - 0.08, t + 3, c + 0.08, yy + 0.003); else flat(M.marking, c - 0.08, t, c + 0.08, t + 3, yy + 0.003);
    }
    if (basis) gb.setFrame(...rotFrame());
  }
  // corner squares between sidewalks at junctions
  for (const [n, rs] of nodeRoads) {
    const node = s.nodes[n];
    if (rs.some(r=>r.skew)) continue;
    const hu = Math.max(0, ...rs.filter(r => r.a[1] !== r.b[1]).map(r => r.w / 2));   // roads along v → half-width in u
    const hv = Math.max(0, ...rs.filter(r => r.a[1] === r.b[1]).map(r => r.w / 2));
    if (!hu || !hv) continue;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const u0 = node.u + su * hu, u1 = node.u + su * (hu + SIDEWALK), v0 = node.v + sv * hv, v1 = node.v + sv * (hv + SIDEWALK);
      flat(M.pavers, Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1), y + PAVER_HEIGHT);
    }
  }
  // Lights at the junctions: a stop line and a crossing painted on every road coming in, and on its right a pole, an arm over the lane, a head with three lamps (lit by the game: main.js)
  for (const S of townSignals(s)) {
    const my = y + 0.042, stripes = (axisU, c0, c1, a0, a1) => { for (let q = c0 + 0.3; q < c1 - 0.5; q += 1.15) { if (axisU) flat(M.marking, a0, q, a1, q + 0.55, my); else flat(M.marking, q, a0, q + 0.55, a1, my); } };
    const round = (cu, cv, y0, y1, r) => { const n = 10; for (let k = 0; k < n; k++) { const a0 = k / n * 6.2832, a1 = (k + 1) / n * 6.2832, A = [cu + Math.cos(a0) * r, cv + Math.sin(a0) * r], B = [cu + Math.cos(a1) * r, cv + Math.sin(a1) * r], am = (a0 + a1) / 2; gb.quad(M.darkTrim, [[A[0], y0, A[1]], [A[0], y1, A[1]], [B[0], y1, B[1]], [B[0], y0, B[1]]], [Math.cos(am), 0, Math.sin(am)], [[0, 0], [0, 1], [1, 1], [1, 0]]); } };
    const head = (cu, cv, du, dv) => { const b = y + 0.05; gb.box(M.darkTrim, cu - 0.19, b + 4.25, cv - 0.19, cu + 0.19, b + 5.4, cv + 0.19, [0.4, 0.4, 0.42]); for (const h_ of [4.5, 4.83, 5.16]) { gb.box(M.darkTrim, cu - 0.13 + du * 0.19, b + h_ - 0.13, cv - 0.13 + dv * 0.19, cu + 0.13 + du * 0.19, b + h_ + 0.13, cv + 0.13 + dv * 0.19, [0.12, 0.12, 0.13]); } };
    const { u, v, hu, hv, arms } = S, b = y + 0.05;
    if (arms.vm) { flat(M.marking, u, v - hv - 2.9, u + hu, v - hv - 2.5, my); stripes(false, u - hu, u + hu, v - hv - 2.3, v - hv - 0.5); round(u + hu + 0.7, v - hv - 1.2, b, b + 5.8, 0.09); gb.box(M.darkTrim, u + hu + 0.7 - 3.5, b + 5.45, v - hv - 1.25, u + hu + 0.7, b + 5.55, v - hv - 1.15, [0.4, 0.4, 0.42]); head(u + hu + 0.7 - 3.5, v - hv - 1.2, 0, -1); }
    if (arms.vp) { flat(M.marking, u - hu, v + hv + 2.5, u, v + hv + 2.9, my); stripes(false, u - hu, u + hu, v + hv + 0.5, v + hv + 2.3); round(u - hu - 0.7, v + hv + 1.2, b, b + 5.8, 0.09); gb.box(M.darkTrim, u - hu - 0.7, b + 5.45, v + hv + 1.15, u - hu - 0.7 + 3.5, b + 5.55, v + hv + 1.25, [0.4, 0.4, 0.42]); head(u - hu - 0.7 + 3.5, v + hv + 1.2, 0, 1); }
    if (arms.um) { flat(M.marking, u - hu - 2.9, v - hv, u - hu - 2.5, v, my); stripes(true, v - hv, v + hv, u - hu - 2.3, u - hu - 0.5); round(u - hu - 1.2, v - hv - 0.7, b, b + 5.8, 0.09); gb.box(M.darkTrim, u - hu - 1.25, b + 5.45, v - hv - 0.7, u - hu - 1.15, b + 5.55, v - hv - 0.7 + 3.5, [0.4, 0.4, 0.42]); head(u - hu - 1.2, v - hv - 0.7 + 3.5, -1, 0); }
    if (arms.up) { flat(M.marking, u + hu + 2.5, v, u + hu + 2.9, v + hv, my); stripes(true, v - hv, v + hv, u + hu + 0.5, u + hu + 2.3); round(u + hu + 1.2, v + hv + 0.7, b, b + 5.8, 0.09); gb.box(M.darkTrim, u + hu + 1.15, b + 5.45, v + hv + 0.7 - 3.5, u + hu + 1.25, b + 5.55, v + hv + 0.7, [0.4, 0.4, 0.42]); head(u + hu + 1.2, v + hv + 0.7 - 3.5, 1, 0); }
  }
  // roads out of town: a ribbon along each routed centreline, draped over the graded ground
  if (!routes) linksOfTown(planet, s);     // (settles which of them run on to another town)
  for (const r of routes || outRoutes(planet, s)) {
    const hw = r.w / 2, P = r.pts;
    const edge = i => {
      if (r.profile) return [6*i,6*i+3].map(k=>{
        const [u,v] = s.toLocal(P[0][0]+r.profile[k],P[0][1]+r.profile[k+2]);
        return [u,r.profile[k+1],v];
      });
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
      const nx = -dz / L, nz = dx / L;
      return [-1, 1].map(side => { const x = P[i][0] + nx * side * hw, z = P[i][1] + nz * side * hw, [u, v] = s.toLocal(x, z); return [u, r.bridges.some(B => i >= B.i0 - 1 && i <= B.i1 + 1) ? r.h[i] + 0.03 : surfaceHeight(planet, x, z) + 0.12, v]; });     // (over a bridge it's on the deck, not down in the gorge)
    };
    let prev = edge(0), along = 0;
    for (let i = 1; i < P.length - (r.joined ? 0 : 6); i++) {
      const cur = edge(i), next = along + 4;
      const quad = [prev[0], prev[1], cur[1], cur[0]];
      // wind each quad upward whichever way the road turns
      const [p0, p1, p2] = quad, cross = (p1[0] - p0[0]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[0] - p0[0]);
      const q = cross < 0 ? quad : [quad[0], quad[3], quad[2], quad[1]];
      gb.quad(M.asphalt, q, [0, 1, 0], q.map(p => [p[0], -p[2]]), [1, 1, 1]);
      prev = cur; along = next;
    }
  }
  // building forecourts and landing pads
  for (const b of s.buildings) {
    const r = s.roads[b.road], alongU = r.a[1] === r.b[1];
    if (r.skew) {
      orient(b);
      const gap=Math.abs(streetFrame(r).local(b.O)[1])-r.w/2-SIDEWALK;
      flat(M.pavers,0,-Math.max(.03,gap),b.w,0,y+.045);
      gb.setFrame(...rotFrame());
      continue;
    }
    const c = alongU ? r.a[1] : r.a[0], edge = c + Math.sign((alongU ? b.O[1] : b.O[0]) - c) * (r.w / 2 + SIDEWALK);
    const [x0, z0, x1, z1] = b.rect, front = alongU ? b.O[1] : b.O[0];
    if (alongU) flat(M.pavers, x0, Math.min(edge, front), x1, Math.max(edge, front), y + 0.045);
    else flat(M.pavers, Math.min(edge, front), z0, Math.max(edge, front), z1, y + 0.045);
  }
  for (const p of s.pads) {
    orient(p);
    const [x0,z0,x1,z1]=[0,0,p.w,p.d];
    gb.box({ py: M.concrete, default: M.concrete }, x0, y - 0.3, z0, x1, y + 0.12, z1, [0.55, 0.56, 0.55], new Set(['ny']));
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const [a, b2, c2, d2] of [[x0 + 1, z0 + 1, x1 - 1, z0 + 1.3], [x0 + 1, z1 - 1.3, x1 - 1, z1 - 1], [x0 + 1, z0 + 1, x0 + 1.3, z1 - 1], [x1 - 1.3, z0 + 1, x1 - 1, z1 - 1], [cx - 3, cz - 0.2, cx + 3, cz + 0.2], [cx - 0.2, cz - 3, cx + 0.2, cz + 3]])
      flat(M.marking, a, b2, c2, d2, y + 0.125, [0.95, 0.75, 0.2]);
  }
  const streets=gb.build({castShadow:false});
  for(const mesh of streets)if(mesh.material===M.asphalt || mesh.material===M.pavers)
    registerRoad(planet,mesh.geometry,s.cx,s.cz);
  return streets;
}

// Each building as a plain block in its own colours: a town from a long way off, standing in until the real one's built.
export function buildBlocks(planet, s, ruin = null) {
  const M = materials(), mb = new MeshBuilder();
  for (const b of s.buildings) {
    const plan = buildingPlan(planet, s, b), { mat, col } = facadeOf(b, M);
    mb.setFrame(...buildingFrame(s, b));
    if (ruin?.(b) && ruin(b) !== 'shot') { const st = ruin(b), k = 0.025; mb.box(mat, 0.25, -0.5, 0.25, b.w - 0.25, st === 'flat' ? 0.7 : Math.max(2.4, plan.F * plan.H * (st === 'down' ? 0.25 : 0.45)), b.d - 0.25, st === 'down' || st === 'flat' ? col.map(v => v * 0.45) : [k, k, k], new Set(['ny', 'py'])); continue; }      // (far off, a burnt one is a low black shell)
    mb.box({ default: mat, py: M.concrete }, 0.25, -0.5, 0.25, b.w - 0.25, plan.F * plan.H - 0.1, b.d - 0.25, col, new Set(['ny']));
    const F = formOfBuilding(planet, b, plan); if (F) { const dr = plan.doors[plan.entrance]; emitForm(mb, F, plan.F * plan.H - 0.1, { x: dr.x, w: dr.width }, 0.4, mat, col); }
  }
  return mb.build();
}

// Options: streets (false: only what stands on them), slice (ms: give each frame back after this long, for a town built while you play), into (the group's put in the world as it fills).
// ruin(b): true for a building that's been burnt (sim/planetwar.js): it's built as its ruin (render/ruin.js), with no ladder and no props to use
export async function buildSettlementMesh(planet, s, onProgress = () => {}, propView = null, { streets = true, slice = 0, into = null, ruin = null, panes = null, holes = null } = {}) {
  const M = materials();
  const group = new THREE.Group();
  group.name = 'settlement:' + s.name;
  group.position.set(s.cx, 0, s.cz);
  into?.add(group);
  const cells = new Map();
  const cellFor = (u, v) => { const k = Math.floor(u / CELL) + ',' + Math.floor(v / CELL); if (!cells.has(k)) { const mb = new MeshBuilder(); if (propView) mb.propSink = (pr, fr, len, dep, rng) => propView.add(pr, fr, len, dep, rng); cells.set(k, mb); } return cells.get(k); };
  let lastBreath = performance.now();
  const breathe = () => new Promise(r => { const done = () => { lastBreath = performance.now(); r(); }; requestAnimationFrame(done); setTimeout(done, 200); });
  if (streets) group.add(...buildStreets(planet, s));

  // ---- buildings
  // Keep the same surviving furniture on first impact and on reload.
  // A ruined building has no shop stock or room dressing to fracture.
  const damagedPlan = (plan, S, gone, down) => {
    if (down) return { ...plan, props: [], stripped: true };
    const lost = gone.map(i => S.nodes[i]).filter(n => n.solid);
    const props = plan.props.filter(p => !lost.some(n =>
      p.x1 > n.box[0]-.7 && p.x0 < n.box[3]+.7 && p.z1 > n.box[2]-.7 && p.z0 < n.box[5]+.7));
    return { ...plan, props };
  };
  const doors = [], spans = new Map(), ruins = new Map(), falls = [];
  const isGlass = mat => mat === M.glass || mat === M.pane || mat.transparent || !!mat.userData?.glassy;
  const t0 = performance.now();
  const dress = typeof document !== 'undefined' && s.name ? frontages(s, M) : null;
  // how many buildings each block of the town has to come: a block is made into its meshes as soon as its last one is in, so the whole town's
  // vertices are never held twice over at once (as plain lists and as the meshes made of them: several hundred megabytes for a town)
  const toCome = new Map(); for (const b of s.buildings) { const mb = cellFor((b.rect[0] + b.rect[2]) / 2, (b.rect[1] + b.rect[3]) / 2); toCome.set(mb, (toCome.get(mb) || 0) + 1); }
  for (let i = 0; i < s.buildings.length; i++) {
    const b = s.buildings[i];
    const plan = buildingPlan(planet, s, b);
    const cu = (b.rect[0] + b.rect[2]) / 2, cv = (b.rect[1] + b.rect[3]) / 2;
    const frame = buildingFrame(s, b);
    // st: true burnt (sim/planetwar.js), or as it's been hit: 'shot' its glass out, 'down' most of it fallen, 'flat'; HL: which of its parts are down (gen/structure.js)
    const st = ruin?.(b), HL = st && st !== true ? holes?.(b) : null, broken = !!HL && (!!HL.fracture || HL.flat || HL.gone.length > 0), burnt = st === true || st === 'down' || st === 'flat', mbB = cellFor(cu, cv), snap = snapshot(mbB), sink = mbB.propSink; if (burnt) mbB.propSink = null;
    // Only its shell, unless it's been hit: a building's inside is made when someone goes in (insides, below). One that's burnt, down or has glass out is open to the street, and is built whole.
    const whole = !!st || !!panes?.(b)?.length;
    if (propView) { propView.live ||= new Set(); propView.owner = b.key; if (whole) propView.live.add(b.key); }
    if (broken && !HL.fracture) markSections(mbB, snap);
    buildBuilding(mbB, HL?.fracture ? cutPlan(plan,HL.fracture) : broken ? damagedPlan(plan, structureOf(b,plan), HL.gone, burnt) : plan, b, frame, planet, whole ? null : 'shell');
    if ((!st || HL?.fracture) && dress) dress(mbB, b, plan, frame, i, HL?.fracture);
    if (broken) { if (HL.fracture) spalls(mbB,M,frame,b,plan,HL.fracture); else collapsePass(mbB, snap, frame, b, plan, structureOf(b, plan), { gone: HL.gone, flat: HL.flat, glass: new Set([M.glass, M.pane]) });
      const P = panes?.(b); if (P?.length) for (const [mat, g] of mbB.groups) if (isGlass(mat)) breakPanes(g.idx, g.p, snap.get(mat)?.i ?? 0, g.idx.length, frame, P); }
    else if (st === true) ruinPass(mbB, snap, frame, b, new Set([M.glass, M.pane]), plan.F * plan.H, {});
    else if (st) ruinPass(mbB, snap, frame, b, new Set([M.glass, M.pane]), plan.F * plan.H, { glassOnly: true });
    if (burnt) mbB.propSink = sink;      // (and its doors gone)
    else { const lad = ladderOf(planet, s, b);
      if (lad) ladderMesh(cellFor(cu, cv), lad, frame, M);
      for (const dr of plan.doors) if (!broken || (HL.fracture ? !HL.fracture.brokenDoors.has(dr.id) : !doorLost(structureOf(b,plan), HL.gone, dr))) doors.push({ b, plan, door: dr, frame }); }
    // where this building's own geometry lies in its block's, by material: so it can be taken out again when it's hit (setState, below)
    { const at = new Map(); for (const [mat, g] of mbB.groups) { const i0 = snap.get(mat)?.i ?? 0; if (g.idx.length > i0) at.set(mat, [i0, g.idx.length]); } spans.set(b.key, { i, mb: mbB, at, plan, frame, b, st: st === true ? undefined : st || undefined, lazy: !whole }); }
    { const P = !st && panes?.(b); if (P?.length) for (const [mat, [i0, i1]] of spans.get(b.key).at) if (isGlass(mat)) breakPanes(mbB.groups.get(mat).idx, mbB.groups.get(mat).p, i0, i1, frame, P); }      // (panes shot out before now)
    { const left = toCome.get(mbB) - 1; toCome.set(mbB, left); if (!left) { const made = mbB.build(); if (made.length) group.add(...made); } }
    if (slice) { if (performance.now() - lastBreath > slice) await breathe(); }
    else if (performance.now() - t0 > 12 * (i + 1) / 10) { onProgress(i / s.buildings.length); await new Promise(r => setTimeout(r, 0)); }
  }
  for (const mb of cells.values()) { const made = mb.build(); if (!made.length) continue; group.add(...made); if (slice) await breathe(); }     // (a block at a time: each goes up to the graphics card as it's drawn)
  if (propView) group.add(propView.build());

  // ---- streetlights (instanced)
  const lamps = [];
  for (const r of s.roads) {
    if (r.skew) {
      const f=streetFrame(r);
      for (let t=10,side=1;t<f.length-8;t+=30,side=-side)
        lamps.push([...f.at(t,side*(r.w/2+.6)),f.v*side,-f.u*side]);
      continue;
    }
    const alongU = r.a[1] === r.b[1], c = alongU ? r.a[1] : r.a[0];
    const lo = Math.min(alongU ? r.a[0] : r.a[1], alongU ? r.b[0] : r.b[1]), hi = Math.max(alongU ? r.a[0] : r.a[1], alongU ? r.b[0] : r.b[1]);
    for (let t = lo + 10, side = 1; t < hi - 8; t += 30, side = -side) {
      const off = c + side * (r.w / 2 + 0.6);
      lamps.push(alongU ? [t, off, 0, -side] : [off, t, -side, 0]);
    }
  }
  if (s.name && propView) avenues(group,propView.lib,s,planet,lamps,M);
  const pole = new THREE.CylinderGeometry(0.07, 0.1, 6, 8).translate(0, 3, 0);
  const arm = new THREE.BoxGeometry(0.08, 0.08, 1.4).translate(0, 5.9, 0.7);
  const head = new THREE.BoxGeometry(0.35, 0.12, 0.6).translate(0, 5.85, 1.3);
  // the street light model from the asset library when it's there: its lens takes the night-lit lamp material
  const model = propView && [...propView.lib.variants.values()].find(v => v.kind === 'streetlamp');
  const lampParts = model ? model.prims.map(pr => { const im = new THREE.InstancedMesh(pr.geometry.clone().translate(-0.3, 0, -0.3), pr.slot === 'glow' ? M.lamp : pr.material, lamps.length); im.castShadow = pr.slot !== 'glow'; return im; }) : [];
  const poleMesh = new THREE.InstancedMesh(mergeSimple([pole, arm]), M.trim, lamps.length);
  const headMesh = new THREE.InstancedMesh(head, M.lamp, lamps.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  lamps.forEach(([u, v, du, dv], i) => {
    const [x, z] = [u * s.cos - v * s.sin, u * s.sin + v * s.cos];
    const dx = du * s.cos - dv * s.sin, dz = du * s.sin + dv * s.cos;
    q.setFromAxisAngle(up, Math.atan2(dx, dz));
    m4.compose(new THREE.Vector3(x, s.h, z), q, new THREE.Vector3(1, 1, 1));
    poleMesh.setMatrixAt(i, m4); headMesh.setMatrixAt(i, m4);
    for (const im of lampParts) im.setMatrixAt(i, m4);
  });
  poleMesh.castShadow = true;
  // pools of lamplight on the street: additive decals, faded in at night (lamp material
  // intensity drives them via poolMaterial.opacity in main.js)
  const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2).translate(0, 0.08, 1.3), poolMaterial(), lamps.length);
  for (let i = 0; i < lamps.length; i++) { headMesh.getMatrixAt(i, m4); poolMesh.setMatrixAt(i, m4); }
  poolMesh.renderOrder = 1;
  group.add(...(lampParts.length ? lampParts : [poleMesh, headMesh]), poolMesh);
  if (lamps.length && s.name && typeof document !== 'undefined') addPennants(group, poleMesh, s.name);

  onProgress(1);
  // A building hit after the town was built (main.js damageBuildings): 'shot', its glass is taken out of the block it was built into; 'down', the whole
  // of it is, and it's built again on its own as what's left of it (render/ruin.js), with what stood inside gone. No more of the town is touched.
  // one window's glass shot out (boxes: [[x0, z0, x1, z1, y0, y1]] building-local, player/collision.js wins) → whether any was there to break
  const breakGlass = (b, boxes) => { const S = spans.get(b.key); if (!S) return false; let n = 0; S.open = true;      // (you can see in now)
    if (S.out) { for (const mesh of ruins.get(b.key) || []) if (isGlass(mesh.material)) { const k = breakPanes(mesh.geometry.index.array, mesh.geometry.attributes.position.array, 0, mesh.geometry.index.count, S.frame, boxes); if (k) { mesh.geometry.index.needsUpdate = true; n += k; } } return n > 0; }
    if (S.st) return false;
    for (const [mat, [i0, i1]] of S.at) { if (!isGlass(mat)) continue; const mesh = S.mb.meshOf?.get(mat); if (!mesh) continue; const k = breakPanes(mesh.geometry.index.array, mesh.geometry.attributes.position.array, i0, i1, S.frame, boxes); if (k) { mesh.geometry.index.needsUpdate = true; n += k; } }
    return n > 0; };
  // Rebuild just this building. Fresh identifies the new impact and any
  // faces that already shed fragments during its initial wall failure.
  const setState = (b, st, HL = null, fresh = null, times = null, onChange = null) => {
    const span = spans.get(b.key);
    if (!span) return false;
    const {plan} = span;
    const form = HL?.fracture && !b.skin && formOfBuilding(planet,b,plan);
    // Keep drawing the previous shell until its replacement is available.
    // The hit has already opened the physical wall and invalidated sight lines.
    const revision = span.revision = (span.revision || 0) + 1;
    if (form) {
      const {scars,early} = HL.fracture, dr = plan.doors[plan.entrance];
      const job = {form, top:plan.F*plan.H, door:{x:dr.x,w:dr.width}, damage:{scars,early}};
      if (cutJobs.submit(span, job, result => {
        if (span.revision !== revision || spans.get(b.key) !== span || (into && !group.parent)) return;
        if (result) rememberForm(HL.fracture,form,job.top,job.door,result);
        applyState(b,st,HL,fresh,times,onChange);
      })) return true;
    }
    return applyState(b,st,HL,fresh,times,onChange);
  };
  const applyState = (b, st, HL, fresh, times, onChange) => {
    const S = spans.get(b.key); if (!S) return false; const broken = !!HL && (!!HL.fracture || HL.flat || HL.gone.length > 0), isG = mat => mat === M.glass || mat === M.pane || mat.transparent;
    if (broken) { if (S.in) goOut(S); S.lazy = false; propView?.live?.add(b.key); } else S.open = true;      // (what's left of it is built whole, below; with only its glass out, its inside is kept up from now on)
    if (!broken) { if (S.st) return false; S.st = st; for (const [mat, [i0, i1]] of S.at) { if (!isG(mat)) continue; const mesh = S.mb.meshOf?.get(mat); if (!mesh) continue; const ix = mesh.geometry.index; ix.array.fill(0, i0, i1); ix.needsUpdate = true; } return true; }
    S.st = st; const before = ruins.get(b.key) || null, carry = new Map();
    for (let k = falls.length - 1; k >= 0; k--) if (falls[k].key === b.key) { const A0 = falls[k].A; A0.pieces.forEach((P, i) => { if (P && A0.t < P.t0 + P.T) carry.set(A0.node[i], P.t0 - A0.t); }); falls.splice(k, 1); }      // (what's still in the air goes on falling)
    if (before) { for (const m of before) group.remove(m); ruins.delete(b.key); }
    else if (!S.out) for (const [mat, [i0, i1]] of S.at) { const mesh = S.mb.meshOf?.get(mat); if (!mesh) continue; const ix = mesh.geometry.index; ix.array.fill(0, i0, i1); ix.needsUpdate = true; }
    S.out = true;      // (it's out of the block it was built into, and stands on its own from now on)
    const St = HL.fracture ? null : structureOf(b, S.plan), mb = new MeshBuilder(), snap = snapshot(mb); if (!HL.fracture) markSections(mb, snap);
    buildBuilding(mb, HL.fracture ? cutPlan(S.plan,HL.fracture) : damagedPlan(S.plan, St, HL.gone, HL.flat || st === 'down'), b, S.frame, planet);
    if (HL.fracture && dress) dress(mb,b,S.plan,S.frame,S.i,HL.fracture);
    const A = HL.fracture ? spalls(mb,M,S.frame,b,S.plan,HL.fracture,fresh,carry) : collapsePass(mb, snap, S.frame, b, S.plan, St, { gone: HL.gone, flat: HL.flat, glass: new Set([M.glass, M.pane]), fresh, carry, times, anim: true });
    { const P = panes?.(b); if (P?.length) for (const [mat, g] of mb.groups) if (isGlass(mat)) breakPanes(g.idx, g.p, 0, g.idx.length, S.frame, P); }      // (the panes already out of it)
    const meshes = mb.build(); for (const m of meshes) m.frustumCulled = false; group.add(...meshes); ruins.set(b.key, meshes);
    if (A) {
      const pos = mat => meshes.find(m => m.material === mat)?.geometry.attributes.position;
      A.onChange = onChange;
      fallStep(A, 0, mat => pos(mat)?.array);
      for (const m of meshes) m.geometry.attributes.position.needsUpdate = true;
      if (A.T > 0) falls.push({ key: b.key, A, pos });
    }
    for (const m of before || []) m.geometry.dispose();
    // what stood in it: all of it gone with a building that's down; else whatever stood on a floor that's fallen or against a wall that has
    const [o, ex, ez] = S.frame, down = HL.flat || st === 'down' || st === 'flat', lost = HL.gone.map(i => St.nodes[i]).filter(N => N.solid);
    propView?.clearIn((x, z) => { const dx = x - o[0], dz = z - o[2], lx = dx * ex[0] + dz * ex[2], lz = dx * ez[0] + dz * ez[2]; if (lx < -0.5 || lz < -0.5 || lx > b.w + 0.5 || lz > b.d + 0.5) return false; return !!HL.fracture || down || lost.some(N => lx > N.box[0] - 0.7 && lx < N.box[3] + 0.7 && lz > N.box[2] - 0.7 && lz < N.box[5] + 0.7); });
    return true;
  };
  // A building's inside: made when it's wanted and taken down a while after it isn't. want: the keys of the buildings someone's in or whose door is open
  // (main.js works that out); one with glass shot out keeps its inside, since you can see in. now: seconds.
  const goIn = S => { const mb = new MeshBuilder(); if (propView) mb.propSink = (pr, fr, len, dep, rng) => propView.placed(pr, len, dep, rng);
    buildBuilding(mb, S.plan, S.b, S.frame, planet, 'inside'); const g = new THREE.Group(); g.name = 'inside'; const made = mb.build(); if (made.length) g.add(...made); group.add(g); S.in = g; propView?.live?.add(S.b.key); };
  const goOut = S => { group.remove(S.in); S.in.traverse(o => o.geometry?.dispose()); S.in = null; propView?.live?.delete(S.b.key); };
  const insides = (want, now) => { let n = 0; for (const [key, S] of spans) { if (!S.lazy) continue;
    if (S.open || want.has(key)) { S.seen = now; if (!S.in) goIn(S); } else if (S.in && now - (S.seen || 0) > 15) goOut(S);
    if (S.in) n++; } return n; };
  // (main.js, each frame: whatever's coming down goes on coming down)
  const tick = dt => {
    for (let k = falls.length - 1; k >= 0; k--) {
      const F = falls[k], on = fallStep(F.A, dt, mat => F.pos(mat)?.array);
      for (const g of F.A.groups) {
        const at = F.pos(g.mat);
        if (at) at.needsUpdate = true;
      }
      if (!on) falls.splice(k, 1);
    }
  };
  return { group, doors, lampPosts:poolMesh, lamps: lamps.length, setState, breakGlass, tick, insides, spans };
}

let pool = null;
export function poolMaterial() {
  if (pool) return pool;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,214,160,1)'); grd.addColorStop(0.35, 'rgba(255,200,140,0.45)'); grd.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  pool = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false, polygonOffset: true, polygonOffsetFactor: -4 });
  return pool;
}

function mergeSimple(geos) {
  const pos = [], nrm = [], uv = [], idx = [];
  let base = 0;
  for (const g0 of geos) {
    const g = g0.index ? g0 : g0;
    pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + base);
    base += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

// A steel fire ladder: two rails, rungs every 0.3 m, stand-off brackets to the wall, and
// grab-rails that curve over the parapet. Drawn from the logical ladder (gen/climb.js).
export function ladderMesh(mb, L, frame, M) {
  mb.setFrame(...frame);
  const x = L.lx, z = L.lz, sill = L.y1 + (L.par || 0), top = sill + RAIL_UP, hw = RAIL, HW = RAIL_WIDE, c = [0.42, 0.44, 0.46], t = 0.025, back = z - (L.par ? 0.57 : 0.8);
  for (const s of [-1, 1]) {
    const a = x + s * hw, b = x + s * HW, bx = (x0, y0, z0, x1, y1, z1) => mb.box(M.trim, Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), c);
    bx(a - t, 0, z - t, a + t, sill - 0.1, z + t);
    for (let y = 1.2; y < L.y1; y += 2.4) bx(a - 0.02, y, z - 0.42, a + 0.02, y + 0.04, z);   // brackets
    bx(a - s * t, sill - 0.15, z - t, b + s * t, sill - 0.1, z + t);                           // the rails stand wider apart above the top rung, to step through between,
    bx(b - t, sill - 0.1, z - t, b + t, top, z + t);                                           // go up past it to hold on by,
    bx(b - t, top - 0.05, back, b + t, top, z);                                                // over,
    bx(b - t, sill, back - t, b + t, top, back + t);                                           // and down onto the wall (or the roof) behind
  }
  for (let y = 0.3; y < sill + 0.05; y += 0.3) mb.box(M.trim, x - hw, y - 0.016, z - 0.016, x + hw, y + 0.016, z + 0.016, [0.5, 0.52, 0.54]);
}
