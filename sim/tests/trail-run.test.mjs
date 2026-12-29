import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LiveDepthQuery} from '../src/depth-core.js';
import {TrailRun} from '../src/trail-run.js';
// A flat floor with a 20 degree ramp, and a "robot" that drives over them; the two front wheels are 20 cm apart.
function world(){
 const scene=new T.Scene(),floor=new T.Mesh(new T.BoxGeometry(20,.1,20),new T.MeshBasicMaterial());floor.position.y=-.05;scene.add(floor);
 const ramp=new T.Mesh(new T.BoxGeometry(2,.05,1.2),new T.MeshBasicMaterial());ramp.rotation.z=T.MathUtils.degToRad(20);ramp.position.set(5,.3,0);scene.add(ramp);
 const robot=new T.Mesh(new T.BoxGeometry(.3,.1,.2),new T.MeshBasicMaterial());robot.position.y=.05;scene.add(robot);   // must never be hit: it is excluded
 scene.updateMatrixWorld(true);
 const query=new LiveDepthQuery(scene,{exclude:[robot],maxRange:50});
 const surfaceAt=(x,z)=>query.ray(new T.Vector3(x,1.0,z),new T.Vector3(0,-1,0),3);
 return{scene,floor,ramp,robot,query,surfaceAt};
}
// robot pose -> the two front wheel contacts (forward offset .1, left/right .1), like the track's WHEELS table
const contacts=(x,z,yaw)=>{const hx=Math.cos(yaw),hz=-Math.sin(yaw),sx=Math.sin(yaw),sz=Math.cos(yaw);return[['left',.1],['right',-.1]].map(([side,b])=>({side,x:x+hx*.1+sx*b,z:z+hz*.1+sz*b}))};
const drive=(trail,w,pts)=>{for(const [x,z,yaw] of pts)trail.tick(contacts(x,z,yaw),w.surfaceAt)};
const straight=(n,step=.01)=>Array.from({length:n+1},(_,i)=>[i*step,0,0]);
test('a dot is dropped under each front wheel every 10 cm, on the floor',()=>{
 const w=world(),t=new TrailRun();t.start(.10);drive(t,w,straight(300));t.stop();       // 3 m straight, in 1 cm steps
 const s=t.summary();assert.equal(s.state,'ready');
 assert.ok(s.left>=30&&s.left<=32,'left dots '+s.left);assert.ok(s.right>=30&&s.right<=32,'right dots '+s.right);
 const sides=new Set(t.dots.items.map(d=>d.side));assert.deepEqual([...sides].sort(),['left','right']);
 assert.ok(t.dots.items.every(d=>d.mesh===w.floor),'all on the floor, never on the robot');
 const left=t.dots.items.filter(d=>d.side==='left');for(let i=1;i<left.length;i++){const a=left[i-1],b=left[i];assert.ok(Math.abs(b.local[0]-a.local[0]-.1)<.011,'10 cm apart')}
});
test('5 cm spacing gives twice as many dots',()=>{
 const w=world(),a=new TrailRun(),b=new TrailRun();a.start(.10);b.start(.05);drive(a,w,straight(300));drive(b,w,straight(300));
 assert.ok(b.dots.count()>=1.9*a.dots.count()&&b.dots.count()<=2.2*a.dots.count(),a.dots.count()+' vs '+b.dots.count());
});
test('every dot has its own colour, and the dots are attached to the surface they were put on',()=>{
 const w=world(),t=new TrailRun();t.start(.05);drive(t,w,straight(300));
 assert.equal(new Set(t.dots.items.map(d=>d.colour)).size,t.dots.count());
 const cam=new T.PerspectiveCamera(60,1,.01,50);cam.position.set(1.5,2,3);cam.lookAt(1.5,0,0);cam.updateMatrixWorld(true);
 const before=t.dots.project(cam).filter(p=>p.state==='visible').length;assert.ok(before>20);
 w.floor.position.x+=.5;w.scene.updateMatrixWorld(true);const moved=t.dots.project(cam);
 assert.ok(moved.length===t.dots.count(),'they move with the floor, none are lost');
});
test('on the ramp the dots sit on the ramp surface, higher than the floor',()=>{
 const w=world(),t=new TrailRun();t.start(.10);
 drive(t,w,Array.from({length:801},(_,i)=>[4+i*.0025,0,0]));t.stop();          // drive along x from 4.0 to 6.0 m, over the ramp (x about 4.1 to 5.9)
 const onRamp=t.dots.items.filter(d=>d.mesh===w.ramp);assert.ok(onRamp.length>8,'dots landed on the ramp: '+onRamp.length);
 const world3=d=>new T.Vector3(...d.local).applyMatrix4(d.mesh.matrixWorld);
 assert.ok(onRamp.some(d=>world3(d).y>.2),'some are well above the floor');
 assert.ok(t.dots.items.filter(d=>d.mesh===w.floor).every(d=>Math.abs(world3(d).y)<1e-6));
});
test('in a left turn the outer (right) wheel gets more dots than the inner one; in a right turn it is the other way round',()=>{
 const r=1.0,turn=sign=>{const pts=[];for(let i=0;i<=157;i++){const a=i/100;pts.push([r*Math.sin(a),sign*r*(1-Math.cos(a)),-sign*a])}return pts};   // quarter circle of radius 1 m; sign +1 = left (towards +z)
 const w=world(),L=new TrailRun(),R=new TrailRun();L.start(.10);R.start(.10);drive(L,w,turn(1));drive(R,w,turn(-1));
 assert.ok(L.summary().right>L.summary().left,'left turn: outer(right) '+L.summary().right+' inner(left) '+L.summary().left);
 assert.ok(R.summary().left>R.summary().right,'right turn: outer(left) '+R.summary().left+' inner(right) '+R.summary().right);
 // each wheel's own dots are 10 cm apart along its path, in the turn too
 const dots=L.dots.items.filter(d=>d.side==='right').map(d=>new T.Vector3(...d.local).applyMatrix4(d.mesh.matrixWorld));
 for(let i=1;i<dots.length;i++)assert.ok(Math.abs(dots[i].distanceTo(dots[i-1])-.1)<.004,'spacing along the turn '+dots[i].distanceTo(dots[i-1]).toFixed(4));
});
test('a gap with no surface under the wheel adds nothing and recovers afterwards',()=>{
 const w=world(),t=new TrailRun();t.start(.10);let gap=true;const probe=(x,z)=>gap?null:w.surfaceAt(x,z);
 for(const [x,z,yaw] of straight(100))t.tick(contacts(x,z,yaw),probe);assert.equal(t.dots.count(),0);
 gap=false;t.tick(contacts(1,0,0),probe);assert.equal(t.dots.count(),2,'a dot per wheel as soon as there is ground');
});
test('the recorded centre line is the route: thinned, keeps the ends, and a smooth curve through it stays within 2 cm of the real path',()=>{
 const w=world(),t=new TrailRun();t.start(.10);const pts=[];
 for(let i=0;i<=200;i++)pts.push([i*.01,0,0]);                                      // 2 m straight
 for(let i=1;i<=157;i++){const a=i/100;pts.push([2+Math.sin(a),-(1-Math.cos(a)),a])} // then a 90 degree turn of radius 1 m
 for(let i=1;i<=200;i++)pts.push([3,-1-i*.01,Math.PI/2]);                            // then straight on
 drive(t,w,pts);t.stop();
 const route=t.route(.1);assert.ok(route.length>=2&&route.length<t.path.length,'thinned');
 assert.ok(Math.hypot(route[0].x-t.path[0].x,route[0].z-t.path[0].z)<1e-9,'starts where the trail started');
 const end=t.path[t.path.length-1],last=route[route.length-1];assert.ok(Math.hypot(end.x-last.x,end.z-last.z)<1e-9,'ends where it ended');
 const curve=new T.CatmullRomCurve3(route.map(p=>new T.Vector3(p.x,0,p.z)),false,'centripetal'),line=curve.getPoints(2000);
 let worst=0;for(const p of t.path){let best=Infinity;for(const q of line)best=Math.min(best,Math.hypot(p.x-q.x,p.z-q.z));worst=Math.max(worst,best)}
 assert.ok(worst<.02,'route deviates from the driven centre line by at most '+(worst*100).toFixed(2)+' cm');
});
test('states: nothing to replay until a real trail is recorded; too short is rejected; clear resets; the dot limit stops the run',()=>{
 const w=world(),t=new TrailRun({limit:10});assert.equal(t.route(),null);t.start(.10);t.tick(contacts(0,0,0),w.surfaceAt);t.stop();
 assert.equal(t.summary().state,'idle');assert.match(t.summary().note,/Too short/);assert.equal(t.route(),null);
 t.start(.10);drive(t,w,straight(300));assert.equal(t.summary().state,'ready');assert.match(t.summary().note,/limit/);assert.equal(t.dots.count(),10);
 t.clear();assert.equal(t.summary().dots,0);assert.equal(t.summary().state,'idle');
});
test('the ground probe ignores the excluded robot body and returns the ground',()=>{
 const w=world();const hit=w.surfaceAt(0,0);assert.equal(hit.mesh,w.floor);assert.ok(Math.abs(hit.point[1])<1e-9);
 assert.equal(w.surfaceAt(50,50),null,'no surface off the floor');
});
