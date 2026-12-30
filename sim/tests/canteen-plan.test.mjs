import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildHall} from '../src/canteen-layout.js';
import {DEFAULTS} from '../src/dynamics.js';
import {route,zones} from '../src/canteen-plan.js';

const scene=new T.Scene(),obstacles=[],fixed=[];
function grp(x,z){const g=new T.Group();g.position.set(x,0,z);scene.add(g);return g}
function wall(w,d,x,z){const o=new T.Mesh(new T.BoxGeometry(w,2.5,d));o.position.set(x,1.25,z);scene.add(o);obstacles.push(o)}
const figures=Array.from({length:3},()=>new T.Mesh(new T.CylinderGeometry(.20,.20,1.25).translate(0,.625,0)));
const hall=buildHall({scene,wall,grp,fixed,obstacles,cx:()=>new T.Texture()},figures,{tile:new T.Texture()});
scene.updateMatrixWorld(true);
const bounds=m=>new T.Box3().setFromObject(m);
const curve=new T.CatmullRomCurve3(hall.pts,true,'centripetal');
const clearance=(DEFAULTS.track+.05)/2+.2; // wheel centres plus tread and side margin
const solids=obstacles.filter(m=>!m.userData.dyn).map(bounds).filter(b=>b.min.y<.32&&b.max.y>.01);
function gap(x,z){
  let d=Math.min(9-Math.abs(x),6-Math.abs(z));
  for(const b of solids)d=Math.min(d,Math.hypot(Math.max(0,b.min.x-x,x-b.max.x),Math.max(0,b.min.z-z,z-b.max.z)));
  return d;
}
test('eight dining sets and the service furniture have distinct footprints',()=>{
  const objects=scene.children.filter(o=>o.userData.label&&!o.userData.dyn);
  assert.equal(objects.filter(o=>o.userData.label.startsWith('dining table')).length,8);
  const boxes=objects.map(o=>[o,bounds(o)]);
  for(let i=0;i<boxes.length;i++)for(const [b,bb] of boxes.slice(i+1)){
    const [a,ba]=boxes[i];
    assert.ok(!ba.intersectsBox(bb),a.userData.label+' overlaps '+b.userData.label);
  }
});
test('spawn and the entire curved route clear the rover and 20 cm on each side',()=>{
  assert.ok(gap(...route[0])>clearance);
  for(const p of curve.getSpacedPoints(6000))assert.ok(gap(p.x,p.z)>clearance+.005,'At '+[p.x,p.z]+', gap '+gap(p.x,p.z));
});
test('all named furniture and all six zones can be approached from the entrance',()=>{
  const zoneAt=(x,z)=>zones.find(([,b])=>x>=b[0]&&x<=b[1]&&z>=b[2]&&z<=b[3])?.[0];
  const nx=180,nz=120,seen=new Set(),reached=new Set(),cells=[];
  const index=(x,z)=>Math.floor((z+6)*10)*nx+Math.floor((x+9)*10);
  const queue=[index(...route[0])];seen.add(queue[0]);
  for(let i=0;i<queue.length;i++){
    const k=queue[i],x=(k%nx+.5)/10-9,z=(Math.floor(k/nx)+.5)/10-6;
    if(gap(x,z)<.28)continue;
    const zone=zoneAt(x,z);assert.ok(zone);reached.add(zone);cells.push([x,z]);
    for(const n of [k-1,k+1,k-nx,k+nx])if(n>=0&&n<nx*nz&&!seen.has(n)){seen.add(n);queue.push(n)}
  }
  assert.equal(reached.size,6);
  for(const g of scene.children.filter(g=>g.userData.label&&!g.userData.dyn)){
    const b=bounds(g);
    assert.ok(cells.some(([x,z])=>Math.hypot(Math.max(0,b.min.x-x,x-b.max.x),Math.max(0,b.min.z-z,z-b.max.z))<.65),g.userData.label);
  }
});
