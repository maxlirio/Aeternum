import * as T from 'three';
import {kitTint} from './city.js';
import {ARMS, ARMS_BY_MODEL} from '../gen/weapons.js';
import {armObject} from './weapons.js';
import {ITEMS,buyPrice,restockPeriod} from '../gen/items.js';
import {usablesOf,contents,shopOpen,checkout} from '../sim/processes/use.js';
const cube=new T.BoxGeometry(),bottle=new T.CylinderGeometry(.5,.5,1,14),fruit=new T.SphereGeometry(.5,14,9);
const paints=new Map();
function part(g,c,x,y,z,w,h,d,geo=cube){
  if(!paints.has(c))paints.set(c,new T.MeshStandardMaterial({color:c,roughness:.54}));
  const o=new T.Mesh(geo,paints.get(c));o.scale.set(w,h,d);o.position.set(x,y,z);o.castShadow=true;g.add(o);
}
function display(planet,id,lib){
  const g=new T.Group(),item=ITEMS[id];
  const tint=[0xbf592c,0x249693,0x4b68ad,0xb09d57,0x6d9781,0xbb473e][id.charCodeAt(1)%6];
  const parts=lib?.cityPart?.('item_'+id);
  if(parts?.length&&item.cat!=='weapon'){
    for(const p of parts){
      const o=new T.Mesh(p.geometry,p.material);
      if(p.tinted){
        const [r,green,blue]=kitTint(p.tinted,'item_'+id,0,0);
        o.material=p.material.clone();o.material.color.setRGB(r,green,blue);
        o.userData.displayMaterial=true;
      }
      g.add(o);
    }
    const box=new T.Box3().setFromObject(g),size=box.getSize(new T.Vector3());
    if(!box.isEmpty()){
      const k=Math.min(1.12,.259/size.x,.29/size.y,.34/size.z);
      g.scale.setScalar(k);
      g.position.set(-(box.min.x+box.max.x)*k/2,-box.min.y*k,-(box.min.z+box.max.z)*k/2);
      const stand=new T.Group();stand.add(g);return stand;
    }
  }
  if(item.cat==='weapon'){
    const gun=armObject(planet,id);g.add(gun);
    gun.rotation.set(0,Math.PI/2,.18);
    // Imported weapon meshes load asynchronously. Use their authored bounds
    // now, so a model that arrives a frame later still sits on its stand.
    const model=ARMS_BY_MODEL[gun.userData.meta?.adv];
    const box=model?.lo&&model.hi?new T.Box3(new T.Vector3(...model.lo),new T.Vector3(...model.hi))
      .applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(gun.quaternion)):new T.Box3().setFromObject(gun);
    const sz=box.getSize(new T.Vector3());
    gun.position.y=.17;
    if(!box.isEmpty()){
      const k=Math.min(1.22,.79/sz.x,.29/sz.y,.35/sz.z);
      gun.scale.multiplyScalar(k);gun.position.sub(box.getCenter(new T.Vector3()).multiplyScalar(k));gun.position.y+=.012;
    }
    part(g,0x384048,0,.028,0,.82,.056,.26);
    for(const x of [-.11,.11])part(g,0x505a60,x,.086,0,.018,.12,.04);
  }else if(id==='replacement'){
    part(g,0x293442,0,.14,0,.31,.28,.11);
    for(const x of [-.11,.11])part(g,0x414f61,x,.285,0,.07,.11,.1);
    for(let j=0;j<3;j++)part(g,0x637587,0,.07+.075*j,0,.27,.063,.145);
    part(g,0xf0b652,0,.225,-.075,.1,.02,.007);
  }else if(item.cat==='drink'){
    part(g,tint,0,.119,0,.12,.23,.12,bottle);
    part(g,0xf6e9c8,0,.13,0,.124,.095,.124,bottle);
    part(g,0x303642,0,.258,0,.068,.058,.068,bottle);
  }else if(id==='fruit'||id==='bread'){
    part(g,id==='fruit'?0xb43b27:0xe0a957,0,.079,0,.21,.16,.17,fruit);
  }else{
    part(g,tint,0,.107,0,.18,.214,.14);
    part(g,0xffe9bd,0,.126,0,.184,.088,.146);
    part(g,tint,0,.134,0,.11,.014,.15);
    part(g,0x313745,0,.094,0,.066,.009,.15);
  }
  return g;
}

export function shopFloor({root,world,planet,store,b2w,ui,replaced,lib,lost}){
  const shelves=new T.Group(),cursor=new T.BoxHelper(undefined,0xffd87f);
  root.add(shelves);cursor.visible=false;root.add(cursor);
  let atTill=false,b,period,till,stock=[],cart=[],selected,active=false;
  const total=()=>cart.reduce((sum,it)=>sum+buyPrice(it.id),0);
  function fill(){
    shelves.traverse(o=>{if(o.userData.displayMaterial)o.material.dispose();});
    shelves.clear();stock=[];selected=null;cursor.visible=false;
    if(!b)return;
    const list=usablesOf(planet,world.townOf(b),b);
    till=list.find(u=>u.verbs.includes('sell'));
    if(!till)return;
    for(const u of list.filter(u=>u.box?.shop)){
      if(lost(b,u.pr))continue;
      const p=u.pr,[fx,fz]=[[0,-1],[1,0],[0,1],[-1,0]][p.face];
      const center=[(p.x0+p.x1)/2,(p.z0+p.z1)/2];
      const [dx,,dz]=b2w(b,center[0]+fx,p.y,center[1]+fz);
      const origin=b2w(b,center[0],p.y,center[1]),yaw=Math.atan2(dx-origin[0],dz-origin[2]);
      const items=contents(store,planet,b,u,now),unique=[...new Set(items.map(x=>x.id))];
      const gun=unique.find(id=>ARMS[id]?.effect && ARMS[id].adv===id) || unique.find(id=>['rifle','pistol','revolver','shotgun','carbine'].includes(id))||unique.find(id=>ITEMS[id].cat==='weapon');
      const sorted=[gun,unique.includes('replacement')?'replacement':null,...unique.filter(id=>id!==gun&&id!=='replacement')];
      let col=0;
      for(const id of sorted){
        if(!id)continue;
        const weapon=ITEMS[id].cat==='weapon';
        const width=weapon?3:1,level=Math.floor(col/7);
        if(col%7+width>7)col=(level+1)*7;
        if(col+width>21)break;
        const y=p.y+.155+(2-Math.floor(col/7))*(p.h-.2)/3;
        const off=(col%7+width/2-3.5)*.307;
        col+=width;
        const pos=b2w(b,center[0]+off*fz,y,center[1]-off*fx);
        const item=display(planet,id,lib);
        item.position.fromArray(pos);item.rotation.y=yaw;
        shelves.add(item);stock.push({id,u,item,pos});
      }
    }
  }
  let now=0;
  function update(loc,t,cam,pos,ua){
    now=t;
    const shop=loc?.b?.type==='store'&&!loc.b.city&&!loc.b.country?loc.b:null;
    const week=shop?restockPeriod(planet,t):0;
    if(b!==shop||week!==period){
      if(cart.length)ui.toast('Unpaid goods returned to the shelves');
      cart=[];b=shop;period=week;till=null;fill();
    }
    active=false;cursor.visible=false;selected=null;
    if(!b||!till)return;
    if(!shopOpen(planet,b,t)){if(cart.length){cart=[];fill();ui.toast('Store closed · basket returned');}return;}
    const summary=cart.length?' · '+cart.length+' in basket · '+total()+' cr · Backspace to return last':'';
    atTill=ua?.u===till;
    if(atTill&&cart.length){
      active=true;
      return '<kbd>E</kbd> Pay '+total()+' cr at counter · '+cart.length+' items · Backspace to return last';
    }
    if(ua?.u?.box?.shop){
      let best=Infinity;
      const dir=new T.Vector3(Math.sin(cam.yaw)*Math.cos(cam.pitch),-Math.sin(cam.pitch),Math.cos(cam.yaw)*Math.cos(cam.pitch));
      for(const it of stock){
        if(!it.item.visible||it.u!==ua.u)continue;
        const offset=new T.Vector3().fromArray(it.pos).sub(new T.Vector3(...pos));offset.y-=1.36;
        const score=1-dir.dot(offset.normalize());
        if(score<best){best=score;selected=it;}
      }
      active=true;
      if(!selected)return 'Shelf empty'+summary;
      cursor.setFromObject(selected.item);cursor.visible=true;
      const gun = ARMS[selected.id];
      const detail = gun ? ' · ' + (gun.effect ? gun.effect.label + ' · ' : '') + (gun.effect?.type==='salvo'?'3 × ':'') + gun.dmg + (gun.launcher ? ' hull dmg' : ' dmg') +
        (gun.ranged ? ' · ' + gun.zoom + '×' : '') : '';
      return '<kbd>E</kbd> Pick up '+ITEMS[selected.id].name+' · '+buyPrice(selected.id)+' cr'+detail+summary;
    }
    if(cart.length&&!ua)return 'Take basket to the counter'+summary;
  }
  function use(loc,t){
    if(!active||!b||b!==loc?.b||!shopOpen(planet,b,t))return false;
    if(selected){
      if(selected.id==='replacement'){
        const K=store.meta.kit;
        if(!(K?.condition?.[K.loadout.armour]?.hp<100)||cart.some(x=>x.id==='replacement')){
          ui.toast('No replacement needed');return true;
        }
      }
      cart.push(selected);selected.item.visible=false;cursor.visible=false;
      ui.toast(ITEMS[selected.id].name+' in basket · take it to the counter');
    }else if(cart.length&&atTill){
      const result=checkout({store,planet},b,cart,t);
      if(!result.ok)ui.toast(result.why,'bad');
      else{
        if(result.replacement)replaced();
        ui.toast('Paid '+result.cost+' cr · '+(result.replacement?'Armour replaced':'Goods in inventory'));
        cart=[];fill();
      }
    }
    active=false;return true;
  }
  return {update,use,get displaying(){return !!till;},undo(){const it=cart.pop();if(!it)return false;it.item.visible=true;ui.toast('Returned '+ITEMS[it.id].name);return true;}};
}
