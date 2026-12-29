import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {FreeCamera,sceneBounds,FREE_DEFAULTS} from '../src/free-camera.js';

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<=eps,`${a} vs ${b}`);
const run=(cam,input,seconds,dt=1/60)=>{for(let t=0;t<seconds;t+=dt)cam.step(dt,input)};

test('with yaw 0 the camera looks down -Z like a default three.js camera, and the quaternion agrees',()=>{
 const cam=new FreeCamera({position:[0,1,0]}),f=cam.forward();near(f.x,0);near(f.y,0);near(f.z,-1);
 const q=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion());near(q.x,0);near(q.z,-1);
});

test('W moves where you look (including up/down), A/D strafe level with the ground, Q/E go straight up/down',()=>{
 const cam=new FreeCamera({position:[0,2,0],yaw:Math.PI/2,pitch:0});     // looking toward -X
 run(cam,{forward:true},1.5);assert.ok(cam.position.x<-1.5,'moved toward -X, x='+cam.position.x);near(cam.position.y,2,1e-6);
 const tilt=new FreeCamera({position:[0,2,0],pitch:.6});run(tilt,{forward:true},1);assert.ok(tilt.position.y>2.5,'looking up, forward climbs');
 const side=new FreeCamera({position:[0,2,0],pitch:.6});run(side,{right:true},1);near(side.position.y,2,1e-6);assert.ok(side.position.x>1);
 const up=new FreeCamera({position:[0,2,0],pitch:.6});run(up,{up:true},1);near(up.position.x,0,1e-9);assert.ok(up.position.y>3);
});

test('speed is the same in every direction, Shift is faster and Alt slower',()=>{
 const diag=new FreeCamera({position:[0,2,0]});run(diag,{forward:true,right:true},3);
 const straight=new FreeCamera({position:[0,2,0]});run(straight,{forward:true},3);
 near(diag.position.distanceTo(new T.Vector3(0,2,0)),straight.position.distanceTo(new T.Vector3(0,2,0)),.05);
 const fast=new FreeCamera({position:[0,2,0]});run(fast,{forward:true,fast:true},1);
 const slow=new FreeCamera({position:[0,2,0]});run(slow,{forward:true,slow:true},1);
 const normal=new FreeCamera({position:[0,2,0]});run(normal,{forward:true},1);
 const moved=c=>c.position.distanceTo(new T.Vector3(0,2,0));
 assert.ok(moved(fast)>moved(normal)*2&&moved(slow)<moved(normal)*.5,`fast ${moved(fast).toFixed(2)} normal ${moved(normal).toFixed(2)} slow ${moved(slow).toFixed(2)}`);
});

test('motion eases in and out instead of jumping, and stops completely',()=>{
 const cam=new FreeCamera({position:[0,2,0]});cam.step(1/60,{forward:true});
 assert.ok(cam.velocity.length()>0&&cam.velocity.length()<cam.speed*.5,'starts gently');
 run(cam,{forward:true},1);near(cam.velocity.length(),cam.speed,.05);
 run(cam,{},1.5);assert.equal(cam.velocity.length(),0);assert.equal(cam.step(1/60,{}),false);
});

test('mouse look turns left/right and clamps pitch short of straight up/down; roll is always zero',()=>{
 const cam=new FreeCamera();cam.look(-100,0);assert.ok(cam.yaw>0,'dragging left turns left');
 cam.look(0,-100000);near(cam.pitch,FREE_DEFAULTS.maxPitch);cam.look(0,100000);near(cam.pitch,-FREE_DEFAULTS.maxPitch);
 const e=new T.Euler().setFromQuaternion(cam.quaternion(),'YXZ');near(e.z,0,1e-9);
});

test('truck slides sideways/vertically; dolly follows the view direction',()=>{
 const cam=new FreeCamera({position:[0,2,0]});cam.truck(-100,0);assert.ok(cam.position.x>0,'dragging left moves the camera right (scene follows the hand)');
 const d=new FreeCamera({position:[0,2,0]});d.dolly(3);assert.ok(d.position.z<-.5);d.dolly(-3);near(d.position.z,0,1e-9);
});

test('the camera stays inside the bounds and above the floor',()=>{
 const cam=new FreeCamera({position:[0,2,0],bounds:{min:[-5,.05,-5],max:[5,10,5]}});
 run(cam,{forward:true,fast:true},10);near(cam.position.z,-5,1e-9);
 run(cam,{down:true,fast:true},10);assert.ok(cam.position.y>=.05-1e-9);
});

test('setFromCamera copies position and heading and drops roll; apply puts the pose on a camera',()=>{
 const robot=new T.PerspectiveCamera(70,16/9,.05,50);robot.position.set(3,.4,-2);robot.rotation.set(-.2,1.1,.3,'YXZ');robot.updateMatrixWorld(true);
 const cam=new FreeCamera();cam.setFromCamera(robot);
 near(cam.position.x,3);near(cam.position.z,-2);
 const f1=new T.Vector3(0,0,-1).applyQuaternion(robot.quaternion),f2=cam.forward();near(f1.x,f2.x,1e-6);near(f1.y,f2.y,1e-6);near(f1.z,f2.z,1e-6);
 const out=new T.PerspectiveCamera();cam.apply(out);near(out.position.y,.4);
 const e=new T.Euler().setFromQuaternion(out.quaternion,'YXZ');near(e.z,0,1e-9);
});

test('lookAt aims at a point, optionally from a fixed distance',()=>{
 const cam=new FreeCamera({position:[0,2,0]});cam.lookAt([0,2,-10]);near(cam.yaw,0);near(cam.pitch,0);
 cam.lookAt([4,1,-3],2);near(cam.position.distanceTo(new T.Vector3(4,1,-3)),2,1e-6);
 const f=cam.forward(),want=new T.Vector3(4,1,-3).sub(cam.position).normalize();near(f.dot(want),1,1e-9);
});

test('saved viewpoints can be jumped to',()=>{
 const cam=new FreeCamera({position:[1,2,3],yaw:.5,pitch:-.2}),i=cam.saveView('bridge');cam.setPose({position:[9,1,9],yaw:0,pitch:0});
 assert.ok(cam.jump(i));near(cam.position.x,1);near(cam.yaw,.5);assert.equal(cam.jump(5),false);assert.equal(cam.views[0].name,'bridge');
});

test('topDown looks straight down from above',()=>{
 const cam=new FreeCamera({position:[2,1,2]});cam.topDown();assert.ok(cam.position.y>=6);assert.ok(cam.forward().y<-.99);
});

test('sceneBounds covers the meshes with a margin and ignores enormous ground planes',()=>{
 const scene=new T.Scene(),box=new T.Mesh(new T.BoxGeometry(10,3,6),new T.MeshBasicMaterial());box.position.set(2,1.5,0);scene.add(box);
 const ground=new T.Mesh(new T.PlaneGeometry(2000,2000),new T.MeshBasicMaterial());ground.rotation.x=-Math.PI/2;scene.add(ground);
 const b=sceneBounds(scene);assert.ok(b.min[0]<-3&&b.max[0]>7&&b.max[0]<12,'x '+b.min[0]+'…'+b.max[0]);
 assert.deepEqual(sceneBounds(new T.Scene()).min,[-20,.05,-20]);
});
