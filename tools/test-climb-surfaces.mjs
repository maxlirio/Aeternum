// Run with Node 22.15+ from the repo. No browser, save, server or npm packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Match the game's import map using the vendored copy of Three.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') specifier = new URL('../vendor/three/build/three.module.js', import.meta.url).href;
    if (specifier.startsWith('three/addons/')) specifier = new URL('../vendor/' + specifier, import.meta.url).href;
    return next(specifier, context);
  }
});

const T=await import('three');
const {SurfaceProbe}=await import('../js/render/probe.js');
const {ClimbContact}=await import('../js/render/climb-contact.js');
const {Controller}=await import('../js/player/controller.js');
const {feeler}=await import('../js/player/handhold.js');
hooks.deregister();

const scene=new T.Group(), identity=(...x)=>x;
const probe=new SurfaceProbe(()=>[scene]),contact=new ClimbContact(probe,identity,identity);
const mat=new T.MeshBasicMaterial();
const ledge=new T.Mesh(new T.BoxGeometry(3,1.1,2),mat);
ledge.position.set(0,.55,1.19);
scene.add(ledge);
const outward=[0,0,-1];
const real=contact.edge([0,1,0],outward);
assert(real && Math.abs(real[2]-.19)<.003 && Math.abs(real[1]-1.1)<.003);
const w={climbContact:contact,groundAt:()=>({where:{b:{}},h:1.1})};
function climb(){
  const ctrl=new Controller(w,[0,0,-.32]);
  assert(ctrl.mantleTo([0,1.1,.77],.7,[0,1.1,.04],outward));
  for(let k=0;k<90 && ctrl.mode==='mantle';k++)ctrl.step(1/120,{});
  return ctrl;
}
const top=climb();
assert(top.grounded && top.mode==='walk' && top.pos[2]>.65,JSON.stringify(top.pos));
// A thin projecting window surround catches the shoulder along the
// route, even when the centre and both endpoints are clear.
const obstacle=new T.Mesh(new T.BoxGeometry(.12,.37,.035),mat);
obstacle.position.set(.216,1.65,.012);
scene.add(obstacle);
probe.invalidate();
assert(!contact.clear([0,.21,-.45],[0,.21,.6]));
const interrupted=climb();
assert(interrupted.mode==='walk' && interrupted.pos[2]<.19);
const ladder=new Controller(w,[0,.21,-.45]);
assert.equal(ladder.grabLadder({head:[0,3,.6],foot:[0,0,.6],facing:0}),false);
assert.deepEqual(ladder.pos,[0,.21,-.45]);
scene.remove(obstacle);
probe.invalidate();
const lostFloor=new Controller(w,[0,0,-.32]);
assert(lostFloor.mantleTo([0,1.1,.77],.7,[0,1.1,.04],outward));
lostFloor.step(.08,{});
ledge.visible=false;
probe.invalidate();
for(let i=0;i<90 && lostFloor.mode==='mantle';i++)lostFloor.step(1/120,{});
assert(!lostFloor.grounded && lostFloor.mode==='walk');
assert(!contact.edge([0,1.1,0],outward));
assert(!new Controller(w,[0,0,-.32]).mantleTo([0,1.1,.77],.7,[0,1.1,0],outward));
const seek=feeler(probe,identity,identity);
assert(!seek({face:{key:'missing',w:3,t:[1,0]},p:[0,.8,0],n:[0,-1],kind:'corner',a:1,y:.8}));

// A hull instance has its own rotation, scale and translation, plus the
// enclosing group's floating origin. Neither unused slots nor hidden
// parent groups may contribute a grip.
const batch=new T.InstancedMesh(new T.BoxGeometry(2,1,1),mat,2);
const hull=new T.Group();
scene.add(hull);hull.add(batch);hull.position.set(10,0,2);
const transform=new T.Matrix4().makeRotationY(Math.PI/2).scale(new T.Vector3(3,1.2,2));
transform.setPosition(1,.6,3);
batch.setMatrixAt(0,transform);
batch.setMatrixAt(1,new T.Matrix4().makeTranslation(-2,.5,3));
batch.userData.climbable=[true,false];
probe.invalidate();
const rim=contact.edge([10.2,1.1,5],[-1,0,0]);
assert(rim && Math.abs(rim[0]-10)<.004 && Math.abs(rim[1]-1.2)<.004);
const port={...w,ledgeAhead:()=>null,resolve:(x,z)=>[x,z],near:()=>[{type:'ship'}]};
const hullPick=contact.hullAhead(port,[9.5,0,5],Math.PI/2,2.2);
assert(hullPick && Math.abs(hullPick.x-10.48)<.01);
const rider=new Controller(port,[9.5,0,5]);
rider.facing=Math.PI/2;
assert(rider.catchLedge(2.2,1));
for(let i=0;i<150 && rider.mode==='mantle';i++)rider.step(1/120,{});
assert(rider.hullSupport && rider.grounded && Math.abs(rider.pos[1]-1.2)<.004);
assert(Math.abs(contact.hullFloor(rider.pos)-1.2)<.004);
assert(!contact.edge([7,1,5],[-1,0,0]));
assert(!contact.clear([9,0,5],[12,0,5]));
hull.visible=false;probe.invalidate();
assert.equal(contact.hullFloor(rider.pos),null);
assert(contact.clear([9,0,5],[12,0,5]));
console.log('Visible lips, high-speed crossing, interrupted mantle, missing corner and rotated hull passed');
