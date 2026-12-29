import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';
// bridge.js builds its deck texture on a canvas; a no-op canvas is enough for geometry tests
const ctx=new Proxy({},{get:(t,k)=>k==='createLinearGradient'||k==='createRadialGradient'||k==='createPattern'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:0}):()=>{},set:()=>true});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx,style:{}})};
const {buildBridge,bridgeSettings,BRIDGE_FENCES,BRIDGE_DESIGNS}=await import('../src/bridge.js');
const frame={x:0,z:0,tx:1,tz:0};
function build(extra){const solids=[],blockers=[],parent=new THREE.Group();const f={...bridgeSettings({fence:true,...extra}),wid:1.1,roadW:1.1};f.wid=1.1;
 buildBridge(f,{frame,parent,solid:m=>solids.push(m),block:m=>blockers.push(m)});parent.updateMatrixWorld(true);return{f,solids,blockers,parent}}
// a robot-style ray, sideways towards the fence from the middle of the deck, at height y above the deck surface
function hitsFence(blockers,f,y){const rc=new THREE.Raycaster();let n=0;
 for(const z of[-1,1])for(let x=-.6;x<=.6;x+=.1){rc.set(new THREE.Vector3(x,y,0),new THREE.Vector3(0,0,z));rc.far=1.2;if(rc.intersectObjects(blockers,false).length)n++}return n}

for(const ftype of Object.keys(BRIDGE_FENCES))for(const design of Object.keys(BRIDGE_DESIGNS)){
 test(`${design} bridge with ${ftype} fence: invisible collision wall stops a sideways robot ray`,()=>{
  const{f,solids,blockers}=build({design,ftype,h:.1,fh:.15});
  assert.ok(blockers.length>=1,'fence produced a collision wall');
  for(const b of blockers){assert.equal(b.visible,false);assert.ok(b.userData.noDepth);assert.ok(!solids.includes(b),'not a ToF/depth solid')}
  // along every wall segment: a robot-style ray square to the wall, just above the base and just under the top, must hit it (the deck rises and falls)
  const rc=new THREE.Raycaster();let checked=0;
  for(const b of blockers){const pos=b.geometry.attributes.position,v=i=>new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(b.matrixWorld);
   for(let i=0;i+3<pos.count;i+=2){const a0=v(i),a1=v(i+1),c0=v(i+2),c1=v(i+3),dx=c0.x-a0.x,dz=c0.z-a0.z,len=Math.hypot(dx,dz);if(len<.02)continue;
    const n=new THREE.Vector3(-dz/len,0,dx/len),mid=a0.clone().add(c0).multiplyScalar(.5),yb=(a0.y+c0.y)/2,yt=(a1.y+c1.y)/2;checked++;
    for(const y of[yb+.01,yt-.01]){rc.set(new THREE.Vector3(mid.x,y,mid.z).addScaledVector(n,-.25),n);rc.far=.5;assert.ok(rc.intersectObjects(blockers,false).length>0,`ray at y=${y.toFixed(3)} hits the wall`)}}}
  assert.ok(checked>=2,'wall segments found ('+checked+')');
 })}
test('no fence: no collision wall',()=>{const{blockers}=build({fence:false});assert.equal(blockers.length,0)});
test('without a block callback the bridge still builds',()=>{const solids=[],parent=new THREE.Group();buildBridge({...bridgeSettings({fence:true}),wid:1.1},{frame,parent,solid:m=>solids.push(m)});assert.ok(solids.length>0)});
