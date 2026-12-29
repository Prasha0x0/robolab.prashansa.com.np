import test from 'node:test';
import assert from 'node:assert/strict';
import {FreeCamera} from '../src/free-camera.js';
// V15.10.22: the free camera stays above the ground (the track's ramps and bridges), moves level and rides over them
const bridge=(x,z)=>x>1&&x<3?.1:0;   // a 10 cm deck from x 1 to 3 m
const cam=(o={})=>new FreeCamera({position:[0,.17,0],yaw:-Math.PI/2,options:{ground:bridge,level:true,follow:true,...o}});   // yaw -90°: looking along +x
const run=(c,input,secs)=>{for(let i=0;i<secs*60;i++)c.step(1/60,input)};

test('W moves level even when looking down, so it does not dive into the ground',()=>{const c=cam();c.pitch=-.6;const y=c.position.y;run(c,{forward:true},.5);assert.ok(c.position.x>.3);assert.ok(Math.abs(c.position.y-y)<1e-6,'height kept on flat ground')});
test('the camera never goes below the ground plus clearance',()=>{const c=cam({follow:false});c.position.set(2,0,0);c.clampPosition();assert.ok(c.position.y>=.1+.08-1e-9);c.position.y=-1;c.dolly(5);assert.ok(c.position.y>=bridge(c.position.x,0)+.08-1e-9)});
test('flying forward onto a bridge, it rides up and keeps its height above the deck (not under it)',()=>{const c=cam();run(c,{forward:true},1.2);assert.ok(c.position.x>1.5&&c.position.x<3,'on the deck: x '+c.position.x.toFixed(2));assert.ok(Math.abs(c.position.y-(.1+.17))<.01,'height above deck kept: y '+c.position.y.toFixed(3))});
test('Q / E still go down / up, and the new height above the ground is kept',()=>{const c=cam();run(c,{up:true},.5);const above=c.position.y;assert.ok(above>.6);run(c,{forward:true},1.2);assert.ok(Math.abs(c.position.y-(.1+above))<.02)});
test('without level / follow it flies along the view direction (free flight), still above the ground',()=>{const c=cam({level:false,follow:false});c.pitch=-.6;run(c,{forward:true},1);assert.ok(c.position.y>=bridge(c.position.x,0)+.08-1e-9)});
test('aerial view rises to 2.5 m above the ground and looks down at 50°',()=>{const c=cam();c.position.set(2,.18,0);c.aerial();assert.ok(Math.abs(c.position.y-(bridge(c.position.x,0)+2.5))<1e-9);assert.ok(Math.abs(c.pitch+50*Math.PI/180)<1e-9);assert.ok(c.position.x<2,'stepped back along the view')});

// orbit around a spot (V15.10.22)
test('orbit: the spot is where the view meets the ground, and a full turn comes back to the start at the same distance',()=>{
 const c=new FreeCamera({position:[0,2,0],yaw:-Math.PI/2,pitch:-Math.PI/4,options:{ground:()=>0}});c.orbitStart();
 const t=c.orbit.target;assert.ok(Math.abs(t.x-2)<.06&&Math.abs(t.y)<1e-9&&Math.abs(t.z)<1e-6,'target '+t.toArray().map(v=>v.toFixed(2)));
 const p0=c.position.clone(),d0=c.position.distanceTo(t);for(let i=0;i<360;i++)c.orbitRotate(2*Math.PI/360,0);
 assert.ok(c.position.distanceTo(p0)<1e-6);for(let i=0;i<90;i++){c.orbitRotate(Math.PI/180,0);assert.ok(Math.abs(c.position.distanceTo(t)-d0)<1e-6)}
});
test('orbit: the camera always looks at the spot, stays above the ground, and the wheel / W S change the distance',()=>{
 const c=new FreeCamera({position:[0,1,3],options:{ground:(x,z)=>x>-1&&x<1?.1:0,clearance:.08}});c.orbitStart([0,.1,0]);
 for(let k=0;k<40;k++){c.orbitRotate(.3,k%2?.2:-.25);const f=c.forward(),to=c.orbit.target.clone().sub(c.position).normalize();assert.ok(f.dot(to)>.9999);assert.ok(c.position.y>=c.groundAt()+.08-1e-9)}
 const d=c.orbit.dist;c.dolly(2);assert.ok(c.orbit.dist<d);c.step(1/60,{back:true});c.step(1/60,{back:true});assert.ok(c.orbit.dist>c.orbit.dist*0.99);
 const before=c.yaw;c.step(1/30,{left:true});assert.ok(c.yaw>before,'A circles');c.orbitStop();assert.equal(c.orbit,null);
});
