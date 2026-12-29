import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LiveDepthQuery} from '../src/depth-core.js';
import {SampleDots,dotColour,MAX_SAMPLE_DOTS} from '../src/sample-dots.js';
// a wall 3 m in front of the camera
function setup(){
 const scene=new T.Scene(),wall=new T.Mesh(new T.BoxGeometry(8,8,.2),new T.MeshBasicMaterial());wall.position.z=-3;scene.add(wall);
 const camera=new T.PerspectiveCamera(90,1,.01,100);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
 const query=()=>new LiveDepthQuery(scene,{maxRange:20}),dots=new SampleDots();
 const place=(u,v)=>{const q=query(),hit=q.point(camera,u,v),mesh=q.meshes.find(m=>m.uuid===hit.mesh_id);q.dispose();return dots.add(hit,mesh)};
 const look=(inLimit)=>{const q=query();try{dots.refresh(camera,q,{inLimit})}finally{q.dispose()}return dots.project(camera,{inLimit})};
 return{scene,wall,camera,dots,place,look};
}
test('a dot placed on a surface is drawn where it was placed',()=>{
 const t=setup(),d=t.place(.5,.5),[p]=t.look();
 assert.equal(p.id,d.id);assert.equal(p.state,'visible');assert.ok(Math.abs(p.u-.5)<.01&&Math.abs(p.v-.5)<.01);assert.ok(Math.abs(p.range_m-2.9)<.05,'it sits on the wall face, 2.9 m away');
});
test('the dot stays on the surface when the camera moves, and when the surface moves',()=>{
 const t=setup();t.place(.5,.5);
 t.camera.position.x=1;t.camera.updateMatrixWorld(true);                       // camera steps right: a point on the wall moves LEFT in the picture
 let [p]=t.look();assert.equal(p.state,'visible');assert.ok(p.u<.5-.1,'moved left by '+p.u);
 t.camera.position.x=0;t.camera.updateMatrixWorld(true);t.wall.position.x=1;t.scene.updateMatrixWorld(true);   // the object itself moves right: the dot goes with it
 [p]=t.look();assert.equal(p.state,'visible');assert.ok(p.u>.5+.1,'moved right with the wall '+p.u);
});
test('a dot beyond the depth range is not drawn, and comes back when the bot gets closer',()=>{
 const t=setup();t.place(.5,.5);const limit=(range)=>range<=1;
 assert.equal(t.look(limit)[0].state,'out_of_range');
 t.camera.position.z=-2;t.camera.updateMatrixWorld(true);                      // now 0.9 m from the wall
 assert.equal(t.look(limit)[0].state,'visible');
 const limitLarger=()=>true;assert.equal(t.look(limitLarger)[0].state,'visible','a bigger range shows it again');
});
test('a dot behind another object is hidden, and shows again when that object goes away',()=>{
 const t=setup();t.place(.5,.5);
 const blocker=new T.Mesh(new T.BoxGeometry(1,1,.1),new T.MeshBasicMaterial());blocker.position.z=-1.5;t.scene.add(blocker);t.scene.updateMatrixWorld(true);
 assert.equal(t.look()[0].state,'occluded');
 t.scene.remove(blocker);assert.equal(t.look()[0].state,'visible');
});
test('a dot outside the picture is not drawn',()=>{
 const t=setup();t.place(.9,.5);t.camera.rotation.y=Math.PI/2;t.camera.updateMatrixWorld(true);   // looking away
 assert.equal(t.look()[0].state,'outside_view');
});
test('every dot has its own colour, the limit is enforced, removing and clearing work',()=>{
 const colours=new Set(Array.from({length:MAX_SAMPLE_DOTS},(_,i)=>dotColour(i)));assert.equal(colours.size,MAX_SAMPLE_DOTS);
 const t=setup();const a=t.place(.3,.3),b=t.place(.6,.6);assert.notEqual(a.colour,b.colour);
 assert.equal(t.dots.remove(a.id),true);assert.equal(t.dots.count(),1);const c=t.place(.4,.4);assert.notEqual(c.colour,a.colour,'a removed dot colour is not reused');assert.notEqual(c.colour,b.colour);
 t.dots.removeLast();assert.equal(t.dots.count(),1);t.dots.clear();assert.equal(t.dots.count(),0);
 const small=new SampleDots({limit:2}),q=new LiveDepthQuery(t.scene,{maxRange:20}),hit=q.point(t.camera,.5,.5),mesh=q.meshes[0];small.add(hit,mesh);small.add(hit,mesh);
 assert.throws(()=>small.add(hit,mesh),/limit reached/);q.dispose();
});
test('a dot whose object left the scene is dropped',()=>{
 const t=setup();t.place(.5,.5);t.scene.remove(t.wall);
 assert.equal(t.look()[0].state,'hidden');assert.equal(t.dots.prune(),1);assert.equal(t.dots.count(),0);
});
