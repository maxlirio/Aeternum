import { blockSigns, printSheet } from './block-signs.js';
import { overlaps } from '../gen/fracture.js';
import * as THREE from 'three';
import { Rng } from '../core/prng.js';
import { seedFromString } from '../core/hash.js';

const paints = ['#d58a36', '#4aa8a2', '#ce5943', '#b8c272', '#7097bb', '#dfac61'];
const trades = { hangar: 'FLIGHT SERVICES', workshop: 'REPAIRS', store: 'PROVISIONS', office: 'ADMINISTRATION', hab: 'RESIDENCES' };

function noticeBoard(town) {
  const paper = document.createElement('canvas');
  paper.width = 768;
  paper.height = 512;
  const c = paper.getContext('2d');
  c.fillStyle = '#2c393b';
  c.fillRect(0, 0, 768, 512);
  c.fillStyle = '#ffdda2';
  c.font = 'bold 30px sans-serif';
  c.fillText(town.name.toUpperCase() + '    /    LOCAL NOTICES', 26, 49, 710);
  const rng = new Rng(seedFromString(town.key + '/board'));
  const ads = ['CREW NEEDED', 'NIGHT MARKET', 'LOST CAT', 'SPARE PARTS', 'OPEN MIC', 'WATER RATION', 'ROOM TO LET', 'CARGO RUN'];
  for (let i = 0; i < ads.length; i++) {
    c.save();
    c.translate(109 + i % 4 * 183, 175 + Math.floor(i / 4) * 212);
    c.rotate(rng.range(-0.08, 0.08));
    c.fillStyle = '#142126';
    c.fillRect(-79, -95, 170, 206);
    c.fillStyle = rng.pick(['#e4cdb5', '#ebb04d', '#a7c7bd', '#eee2bc', '#d56d49']);
    c.fillRect(-83, -100, 170, 204);
    c.fillStyle = '#263133';
    c.font = '900 24px sans-serif';
    c.fillText(ads[i], -73, -64, 146);
    c.beginPath();
    c.arc(12, -9, 36, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f6eee1';
    c.fillRect(-64, -12, 127, 5);
    c.fillStyle = '#293438';
    for (let n = 0; n < 4; n++) c.fillRect(-73, 39 + n * 9, rng.range(65, 144), 4);
    for (let n = 0; n < 11; n++) c.fillRect(-72 + n * 14, 84, 2, 20);
    c.fillStyle = '#f4e7d577';
    c.fillRect(-25, -107, 60, 17);
    c.restore();
  }
  const map = new THREE.CanvasTexture(paper);
  map.userData.townPrint = true;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
}

export function frontages(town, M) {
  const notices = noticeBoard(town);
  const address = blockSigns(town, M);
  const width = 256, height = 80, cols = 8;
  const rows = Math.ceil(town.buildings.length / cols);
  const sheetWidth = cols * width, sheetHeight = Math.max(rows, 1) * height;
  const { ctx: ink, texture } = printSheet(sheetWidth, sheetHeight);
  const signs = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0x999999, emissiveIntensity: 0.51, roughness: 0.65 });

  function drawLabel(b, i, tint, home) {
    const x = (i % cols) * width, y = Math.floor(i / cols) * height;
    ink.save();
    ink.translate(x, y);
    ink.fillStyle = '#14232a';
    ink.fillRect(0, 0, width, height);
    ink.fillStyle = tint;
    ink.fillRect(4, 4, 56, 72);
    ink.fillRect(69, 46, 177, 2);
    ink.textAlign = 'center';
    ink.font = 'bold 31px sans-serif';
    ink.fillStyle = '#122229';
    ink.fillText(String(b.n + 1).padStart(2, '0'), 32, 51, 48);
    ink.textAlign = 'left';
    ink.fillStyle = '#fff6df';
    ink.font = 'bold 26px sans-serif';
    const label = home ? town.name : b.owner || town.name;
    ink.fillText(String(label).toUpperCase(), 69, 38, 176);
    ink.font = 'bold 14px sans-serif';
    ink.fillStyle = tint;
    const hours = b.hours ? '   ' + b.hours.map(t => String(t).padStart(2, '0')).join('–') : '';
    const local = b.type === 'workshop' && town.society?.industryLabel;
    ink.fillText((local ? local.toUpperCase() : trades[b.type] || 'DOMICILE') + hours, 70, 66, 173);
    ink.restore();
    const u0 = (x + 2) / sheetWidth, u1 = (x + width - 2) / sheetWidth;
    const v0 = 1 - (y + height - 2) / sheetHeight, v1 = 1 - (y + 2) / sheetHeight;
    return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  }

  return (mb, b, plan, frame, i, fracture) => {
    const torn = (x0,x1,y0,y1) => fracture?.faces.some(({w,cut})=>w.side==='front' && overlaps([cut],x0,x1,y0,y1));
    const door = plan.doors[plan.entrance];
    if (!door || !Number.isFinite(door.x + door.height)) return;
    mb.setFrame(...frame);
    const rng = new Rng(seedFromString(b.key + '/front'));
    const home = b.type === 'house' || b.type === 'hab';
    const colors = { quays:['#23b4ce','#4074a3','#e5bd64'], terraces:['#995c48','#bf8640','#75b0ac'],
      garden:['#61824c','#a1bb60','#ce714a'], yards:['#d6a235','#c35131','#9ba5aa'] };
    const tint = rng.pick(colors[town.plan] || paints);
    const paint = new THREE.Color(tint).toArray();
    const doorway = fracture?.brokenDoors.has(door.id) || torn(door.x-1.5,door.x+1.5,door.height,door.height+1);
    if (!doorway) address(mb,b,i,door,tint,paint,plan);
    // A second skin above street level. Keep the full pavement clear below.
    if (town.lanes && plan.F>1) {
      const variant=new Rng(seedFromString(b.key+'/screens'));
      const screen=variant.pick(['rail','fins','shade']);
      const trim=paint.map(c=>.07+c*.53);
      for(let floor=1;floor<plan.F;floor++) {
        const y=floor*plan.H;
        if (torn(0,b.w,y-.12,y+plan.H)) continue;
        if(screen==='rail') {
          mb.box(M.darkTrim,.18,y-.125,-.95,b.w-.18,y,0);
          for (let x=.25;x<b.w-.22;x+=.82)
            mb.box(M.metal,x,y,-.92,x+.045,y+.91,-.87);
          for(const h of [.27,.55,.88]) mb.box(M.plaster,.18,y+h,-.94,b.w-.18,y+h+.065,-.87,trim);
        } else if(screen==='fins') {
          mb.box(M.darkTrim,.06,y-.12,-.53,b.w-.06,y+.02,.01);
          for(let x=.19;x<b.w-.2;x+=1.45) {
            mb.box(M.plaster,x,y,-.46,x+.13,y+plan.H,-.02,trim);
            mb.box(M.metal,x,y+.08,-.49,x+.13,y+plan.H-.15,-.46);
          }
        } else {
          for (let j=0;j<4;j++) {
            const h=y+plan.H-.33-.155*j;
            mb.box(M.plaster,.16,h,-.7+.115*j,b.w-.16,h+.072,-.04,j%2?trim:paint);
          }
        }
      }
    }
    const sideSign = door.x>b.w/2 ? .49 : b.w-.49;
    if (town.plan && b.type==='store' && !torn(sideSign-.12,sideSign+.12,2.51,4.76)) {
      // A projecting, two-sided shop sign reads from either end of the street.
      const u = sideSign;
      mb.box(M.metal,u-.045,4.64,-1.48,u+.045,4.76,0);
      mb.box(M.darkTrim,u-.09,2.51,-1.4,u+.09,4.66,-.55);
      mb.box(M.plaster,u-.102,2.59,-1.35,u+.102,4.56,-.6,paint);
      for (const side of [-1,1]) {
        const x=u+side*.113;
        const marks=drawLabel(b,i,tint,home);
        const a=side>0?-1.34:-.61, c=side>0?-.61:-1.34;
        mb.quad(signs,[[x,2.61,a],[x,4.54,a],[x,4.54,c],[x,2.61,c]],[side,0,0],marks);
      }
    }
    if (home && town.plan && rng.chance(.6) && !doorway) {
      // A strip of shade with a planted trough above the entrance.
      const left=Math.max(.1,door.x-1.52), right=Math.min(b.w-.1,door.x+1.52);
      const y=door.height+.74;
      mb.box(M.darkTrim,left,y,-.72,right,y+.1,-.03);
      mb.box(M.plaster,left+.04,y+.08,-.68,right-.04,y+.26,-.22,paint);
      for(let j=0;j<34;j++) {
        const u=rng.range(left+.1,right-.1), len=rng.range(.1,.48), z=rng.range(-.83,-.53);
        const color=rng.pick([[.074,.19,.05],[.31,.49,.12],[.13,.32,.11]]);
        mb.quad(M.plaster,[[u-.06,y+.24-len,z-.12],[u+.04,y+.16-len,z-.14],[u+.095,y+.36,z],[u-.09,y+.4,z]],
          [0,0,-1],[[0,0],[1,0],[1,1],[0,1]],color);
      }
    }
    const center = door.x, wide = home ? 0.61 : b.type === 'hangar' ? 2.18 : 1.48;
    const low = door.height + (b.type === 'office' ? 0.6 : 0.15), high = low + wide * 0.6;
    const depth = b.type === 'store' ? 1.65 : 0.16;
    const board = b.type === 'store' ? 3.14 : low;
    const top = b.type === 'store' ? board + 0.75 : high;
    const x = THREE.MathUtils.clamp(center, wide + 0.1, b.w - wide - 0.1);
    if (!doorway) {
      mb.box(M.darkTrim, x - wide - 0.05, board - 0.035, -depth, x + wide + 0.05, top + 0.035, -depth + 0.16);
      mb.quad(signs, [[x + wide, board, -depth - 0.005], [x - wide, board, -depth - 0.005],
        [x - wide, top, -depth - 0.005], [x + wide, top, -depth - 0.005]], [0, 0, -1], drawLabel(b, i, tint, home));
      if (b.type === 'store') {
        for (const s of [-1, 1]) {
          const bracket = center + 1.24 * s;
          mb.box(M.darkTrim, bracket - 0.045, 3.15, -1.56, bracket + 0.045, 3.23, 0);
        }
        mb.box(M.plaster, center - 2.39, 2.86, -1.63, center + 2.39, 3.13, -1.59, paint);
      }
      if (home) {
        const side = center + door.width / 2 + 0.26;
        mb.box(M.metal, side, 1.06, -0.073, side + 0.17, 1.39, 0);
        mb.box(M.lamp, side + 0.03, 1.29, -0.079, side + 0.14, 1.32, -0.074, paint);
      }
      if (town.plan === 'yards' && (b.type === 'hangar' || b.type === 'workshop')) {
        const y = top+.28;
        for (const h of [y,y+.22]) mb.box(M.metal,.08,h,-.21,b.w-.08,h+.11,-.09);
        for(let u=.35;u<b.w-.15;u+=2.6) {
          mb.box(M.darkTrim,u,y-.08,-.27,u+.085,y+.4,-.02);
          mb.box(M.plaster,u-.018,y+.04,-.281,u+.106,y+.25,-.265,paint);
        }
      }
      if (town.plan === 'market' && b.type === 'store') {
        const stripes = Math.max(7,Math.floor(b.w/.52)|1), size = (b.w-.32)/stripes;
        for(let j=0;j<stripes;j++) {
          const a = .16+j*size;
          const cloth = j%2 ? paint : [.9,.75,.55];
          mb.quad(M.plaster,[[a,2.98,-1.57],[a,3.38,0],[a+size,3.38,0],[a+size,2.98,-1.57]],
            [0,.969,-.247],[[0,0],[0,1],[1,1],[1,0]],cloth);
          mb.box(M.plaster,a,2.78,-1.59,a+size,2.98,-1.57,cloth);
        }
      }
      if (town.plan === 'garden' && home) {
        const left = Math.max(.04,center-1.82), right = Math.min(b.w-.04,center+1.82);
        for(let z=-.05;z>-1.36;z-=.27) mb.box(M.plaster,left,top+.08,z-.12,right,top+.17,z,paint);
        for(const u of [left,right-.08]) mb.box(M.darkTrim,u,top,-1.54,u+.08,top+.09,0);
      }
    }
    const wall = plan.walls.find(w => w.side === 'front' && w.k === 0);
    if (wall && b.type !== 'house') {
      const free = u => u > 2.65 && u < b.w - (b.w > 14 ? 2.65 : 1.1) &&
        !wall.openings.some(o => o.a < u + 1.05 && o.b > u - 1.05);
      const u = [center - door.width / 2 - 1.42, center + door.width / 2 + 1.42,
        ...Array.from({ length: Math.ceil(b.w * 2) }, (_, j) => j * 0.5)].find(free);
      if (u !== undefined && !torn(u-.97,u+.97,.74,2.08)) {
        mb.box(M.darkTrim, u - 0.93, 0.74, -0.145, u + 0.93, 2.03, -0.01);
        mb.box(M.metal, u - 0.97, 2.03, -0.24, u + 0.97, 2.08, 0);
        mb.quad(notices, [[u + 0.88, 0.8, -0.151], [u - 0.88, 0.8, -0.151], [u - 0.88, 1.97, -0.151], [u + 0.88, 1.97, -0.151]],
          [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    for (const wall of plan.walls) {
      if (wall.side !== 'front') continue;
      for (const win of wall.openings) {
        if (win.kind !== 'window' || win.b - win.a < 0.75) continue;
        if (torn(win.a-.2,win.b+.2,wall.y0+win.y0-.36,wall.y0+win.y1+.14)) continue;
        const x0 = win.a, x1 = win.b, sill = wall.y0 + win.y0, lintel = wall.y0 + win.y1;
        if (wall.k && town.plan==='yards' && !town.lanes && (i%3)!==1) {
          mb.box(M.darkTrim,x0-.12,lintel-.01,-.26,x1+.12,lintel+.08,0);
          mb.box(M.metal,x0-.12,sill-.053,-.18,x1+.12,sill+.014,0);
          if (i%3===0){
            for (let j=0;j<3;j++) {
              const h=lintel-.12-j*.116;
              mb.box(M.metal,x0,h,-.18,x1,h+.041,-.06);
            }
          }
        }
        if (town.plan === 'terraces' && wall.k && home) {
          mb.box(M.plaster,x0-.12,lintel,-.51,x1+.12,lintel+.11,0,paint);
          for (const u of [x0,x1-.04]) mb.box(M.darkTrim,u,sill,-.27,u+.04,sill+.64,0);
          mb.box(M.metal,x0,sill+.61,-.29,x1,sill+.66,-.24);
        }
        if (town.plan === 'quays' && home) {
          for(const u of [x0-.17,x1]) {
            mb.box(M.plaster,u,sill,-.088,u+.17,lintel,-.01,paint);
            for(let h=sill+.08;h<lintel;h+=.22) mb.box(M.darkTrim,u,h,-.1,u+.17,h+.032,-.08);
          }
        }
        if (!wall.k && !home && town.plan !== 'market' && b.type !== 'hangar' && Math.abs((x0 + x1) / 2 - center) > 3.2) {
          const stripes = Math.max(3, Math.floor((x1 - x0) / 0.27) | 1);
          const step = (x1 - x0) / stripes;
          const edge = Math.max(2.32, lintel - 0.26);
          for (let j = 0; j < stripes; j++) {
            const start = x0 + j * step, end = start + step;
            const color = j % 2 ? [0.95, 0.88, 0.68] : paint;
            mb.quad(M.plaster, [[start, edge, -0.92], [start, edge + 0.38, 0], [end, edge + 0.38, 0], [end, edge, -0.92]],
              [0, 0.925, -0.38], [[0, 0], [0, 1], [1, 1], [1, 0]], color);
            mb.box(M.plaster, start, edge - 0.14, -0.93, end, edge, -0.9, color);
          }
          mb.box(M.darkTrim, x0, edge - 0.033, -0.9, x1, edge, -0.84);
        }
        if (!home) continue;
        if (rng.chance(0.48)) {
          const h = rng.range(0.14, 0.56) * (lintel - sill);
          mb.box(M.plaster, x0 + 0.04, lintel - h, 0.028, x1 - 0.04, lintel, 0.039, rng.pick([paint, [0.64, 0.54, 0.36], [0.43, 0.5, 0.52]]));
          mb.box(M.darkTrim, x0 + 0.04, lintel - h, 0.02, x1 - 0.04, lintel - h + 0.022, 0.041);
        }
        if (!rng.chance(0.31) || sill < 0.55) continue;
        const low = sill - 0.13;
        mb.box(M.plaster, x0, low - 0.22, -0.29, x1, low, -0.05, rng.pick([paint, [0.62, 0.24, 0.12]]));
        mb.box(M.darkTrim, x0 - 0.02, low - 0.021, -0.31, x1 + 0.02, low + 0.025, -0.03);
        for (let n = 0; n < 19; n++) {
          const u = rng.range(x0 + 0.06, x1 - 0.06), v = rng.range(-0.26, -0.14), dx = rng.range(-0.13, 0.13);
          const h = rng.range(0.11, 0.35);
          mb.quad(M.plaster, [[u + 0.021, low, v], [u - 0.026, low, v], [u + dx - 0.045, low + h * 0.7, v - 0.05], [u + dx, low + h, v - 0.08]],
            [0, 0.4, -0.92], [[1, 0], [0, 0], [0, 1], [1, 1]], rng.pick([[0.084, 0.28, 0.11], [0.26, 0.44, 0.08], [0.16, 0.34, 0.19]]));
        }
      }
    }
  };
}
