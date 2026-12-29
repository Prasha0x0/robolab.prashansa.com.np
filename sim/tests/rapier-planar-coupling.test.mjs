import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {PropPhysics} from '../src/prop-physics.js';
import {DriveDynamics,STEP} from '../src/dynamics.js';
// r73 (Phase 1 audit P2-1, P2-2): on a flat road Rapier must not change the rover's motion. Its centre of mass is under the rover origin (so a spin is
// in place), and when nothing is touched the drive model's pose, speed and yaw rate stay authoritative (one integrator). Contacts still stop the rover.
async function drive(commands,{steps=480,obstacles=[],physics=null}={}){
 const p=physics||await new PropPhysics().initialize(),robot=new T.Group();robot.rotation.order='YXZ';const d=new DriveDynamics(),alone=new DriveDynamics();p.environment(obstacles);
 const trace=[];for(let i=0;i<steps;i++){const c=typeof commands==='function'?commands(i*STEP):commands;
  d.advance(STEP,c,{onStep:()=>{robot.position.set(d.pose.x,0,-d.pose.y);robot.rotation.y=d.pose.yaw;p.step(STEP,d,robot)}});alone.advance(STEP,c);
  trace.push({x:d.pose.x,y:d.pose.y,yaw:d.pose.yaw,v:d.v,w:d.w,ax:alone.pose.x,ay:alone.pose.y,ayaw:alone.pose.yaw,av:alone.v,aw:alone.w,rx:robot.position.x,rz:robot.position.z,touching:p.touching})}
 return{p,d,robot,trace};
}
test('the Rapier body has the rover mass with its centre of mass under the rover origin',async()=>{
 const {p}=await drive([0,0],{steps:2}),c=p.robotBody.localCom();
 assert.ok(Math.hypot(c.x,c.z)<1e-6,`planar centre-of-mass offset ${Math.hypot(c.x,c.z)} m`);assert.ok(Math.abs(p.robotBody.mass()-new DriveDynamics().p.mass)<1e-4);p.world.free();
});
test('an in-place spin on a flat road stays in place (it moved round a 6.3 mm circle)',async()=>{
 for(const c of [[.533,-.533],[-1,1]]){const {p,trace}=await drive(c,{steps:480});
  const drift=Math.max(...trace.map(s=>Math.hypot(s.x,s.y)));assert.ok(drift<1e-9,`spin ${c} drifted ${drift} m`);assert.ok(Math.abs(trace.at(-1).yaw)>3,'it did turn');p.world.free()}
});
test('with nothing touched, the app pose, speed and yaw rate equal the drive model alone (one integrator), and robot.position follows it',async()=>{
 for(const c of [[1,1],[.5,1],[-1,-.5],[.533,-.533]]){const {p,trace}=await drive(c,{steps:600});let dp=0,dv=0,dyaw=0,dr=0;
  for(const s of trace){dp=Math.max(dp,Math.hypot(s.x-s.ax,s.y-s.ay));dv=Math.max(dv,Math.abs(s.v-s.av),Math.abs(s.w-s.aw));dyaw=Math.max(dyaw,Math.abs(s.yaw-s.ayaw));dr=Math.max(dr,Math.hypot(s.rx-s.x,s.rz+s.y))}
  assert.ok(dp<1e-12&&dv<1e-12&&dyaw<1e-12,`command ${c}: position ${dp}, speed ${dv}, yaw ${dyaw}`);assert.ok(dr<1e-12,'robot.position is the model pose');assert.ok(trace.every(s=>!s.touching));p.world.free()}
});
test('a wall still stops the rover through Rapier, logs the impact, and the model takes over again once clear',async()=>{
 const scene=new T.Scene(),wall=new T.Mesh(new T.BoxGeometry(.1,.4,2));wall.position.set(.77,.2,0);scene.add(wall);scene.updateMatrixWorld(true);
 const {p,trace}=await drive(t=>t<3?[1,1]:[-1,-1],{steps:600,obstacles:[wall]});
 const maxX=Math.max(...trace.map(s=>s.x));assert.ok(maxX<.72-.1,`the rover went into the wall: ${maxX}`);assert.ok(trace.some(s=>s.touching),'contact steps use Rapier');assert.ok(p.collisions.length>0,'impact logged');
 const at3=trace[359];assert.ok(Math.abs(at3.v)<.01,'stopped at the wall');assert.ok(trace.at(-1).v<-.4,'reverses away');assert.ok(!trace.at(-1).touching,'free again');p.world.free();
});
