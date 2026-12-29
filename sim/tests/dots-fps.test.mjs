import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {SampleDots} from '../src/sample-dots.js';
// r61: a long trail must not lower the frame rate: each dot's world point is kept from when it was made, at most a few dots are ray-tested per refresh
// (new ones first, then in turn), and with "show only near" only the dots near the wheels are looked at.
const floor=()=>{const m=new T.Mesh(new T.BoxGeometry(40,.1,40),new T.MeshBasicMaterial());m.position.y=-.05;new T.Scene().add(m);m.updateMatrixWorld(true);return m};
const cam=()=>{const c=new T.PerspectiveCamera(70,4/3,.01,20);c.position.set(0,.17,.3);c.lookAt(0,0,-3);c.updateMatrixWorld(true);return c};
test('the world point is kept, and worked out again only when the surface moves',()=>{
 const f=floor(),sd=new SampleDots();const d=sd.add({world_xyz_m:[.1,0,-1]},f);
 const a=sd.worldOf(d);assert.deepEqual(a.map(v=>+v.toFixed(6)),[.1,0,-1]);assert.equal(sd.worldOf(d),a,'same array: nothing worked out again');
 f.position.x=2;f.updateMatrixWorld(true);assert.deepEqual(sd.worldOf(d).map(v=>+v.toFixed(6)),[2.1,0,-1],'follows its surface');
});
test('project gives the same answer as before and skips the dots not in only',()=>{
 const f=floor(),sd=new SampleDots({limit:100}),c=cam();for(let i=0;i<20;i++)sd.add({world_xyz_m:[0,0,.5-i*.2]},f);
 const all=sd.project(c);assert.equal(all.length,20);
 for(const p of all){const d=sd.items.find(x=>x.id===p.id),w=new T.Vector3(...d.local).applyMatrix4(f.matrixWorld);assert.ok(Math.abs(p.range_m-w.distanceTo(c.position))<1e-9);
  if(p.state==='visible'){const s=w.clone().project(c);assert.ok(Math.abs(p.u-(s.x+1)/2)<1e-9&&Math.abs(p.v-(1-s.y)/2)<1e-9)}}
 assert.ok(all.some(p=>p.state==='outside_view')&&all.some(p=>p.state==='visible'));
 assert.deepEqual(sd.project(c,{only:new Set([3,4])}).map(p=>p.id),[3,4]);
});
test('at most maxTests rays per refresh: new dots first, then the ones tested longest ago',()=>{
 const f=floor(),sd=new SampleDots({limit:100}),c=cam();for(let i=0;i<30;i++)sd.add({world_xyz_m:[0,0,-.3-i*.1]},f);
 let rays=0;const q={point:(_c,u,v)=>{rays++;return null}};   // nothing hit: every tested dot counts as hidden
 const inView=sd.project(c).filter(p=>p.state==='visible').length;assert.ok(inView>10);
 sd.refresh(c,q,{maxTests:5});assert.equal(rays,5);assert.equal(sd.items.filter(d=>d.testedAt).length,5);
 for(let k=0;k<Math.ceil(inView/5)-1;k++)sd.refresh(c,q,{maxTests:5});
 assert.equal(sd.items.filter(d=>d.testedAt).length,inView,'every dot in view was tested in turn');
 sd.add({world_xyz_m:[0,0,-.35]},f);sd.refresh(c,q,{maxTests:1});assert.equal(sd.items.at(-1).testedAt,sd.round,'a new dot is tested first');
});
test('the depth tool reuses its query, tests 24 trail dots per refresh and shares the near set',()=>{
 const src=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
 assert.match(src,/const DOT_TESTS=24;/);assert.match(src,/now-dotQueryAt>1000/);
 assert.match(src,/trailRun\.dots\.refresh\(c,q,\{inLimit:dotLimit,maxTests:DOT_TESTS,only:near\}\)/);assert.match(src,/paint\(trailRun\.dots,5\.6,4\.2,1\.1,nearTrail\(\),/);
 assert.ok(!src.includes('maxTests:250'));
});
