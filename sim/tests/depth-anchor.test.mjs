import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {BufferGeometryUtils} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {DepthSnapshot} from '../src/depth-core.js';
// A U-shaped part (two arms, like a caster fork) with another object visible through the gap. The ray through the centre of the
// part's outline hits the object behind it, so the region used to attach to that object and the part got no outline.
function scene(){
 const s=new T.Scene(),arm=x=>new T.BoxGeometry(.2,1.2,.2).translate(x,0,0);
 const fork=new T.Mesh(BufferGeometryUtils.mergeBufferGeometries([arm(-.5),arm(.5)]),new T.MeshBasicMaterial());fork.position.z=-3;fork.userData.label='fork';
 const wheel=new T.Mesh(new T.BoxGeometry(.6,.6,.2),new T.MeshBasicMaterial());wheel.position.z=-3.5;wheel.userData.label='wheel';
 s.add(fork,wheel);const cam=new T.PerspectiveCamera(90,1,.01,100);cam.updateMatrixWorld(true);
 const u=x=>.5+x/6,v=y=>.5-y/6,polygon=[[u(-.65),v(.65)],[u(.65),v(.65)],[u(.65),v(-.65)],[u(-.65),v(-.65)]];
 return{s,cam,fork,wheel,polygon,size:{width:200,height:200}};
}
test('without a named surface the outline centre decides, and a fork gets the wheel behind it',()=>{
 const t=scene(),r=new DepthSnapshot(t.s).region(t.cam,{polygon:t.polygon,...t.size});
 assert.equal(r.anchor.mesh_id,t.wheel.uuid);
});
test('a named surface wins: the fork keeps its own region, in both the sync and async paths',async()=>{
 const t=scene(),snap=new DepthSnapshot(t.s);
 const a=snap.region(t.cam,{polygon:t.polygon,...t.size,anchorMeshId:t.fork.uuid});
 assert.equal(a.anchor.mesh_id,t.fork.uuid);assert.ok(a.samples.length>0&&a.samples.every(h=>h.mesh_id===t.fork.uuid));
 const b=await snap.regionAsync(t.cam,{polygon:t.polygon,...t.size,anchorMeshId:t.fork.uuid});
 assert.equal(b.anchor.mesh_id,t.fork.uuid);assert.ok(b.samples.length>0&&b.samples.every(h=>h.mesh_id===t.fork.uuid));
});
test('a stale name is ignored when too little of the outline lands on it',async()=>{
 const t=scene(),r=await new DepthSnapshot(t.s).regionAsync(t.cam,{polygon:t.polygon,...t.size,anchorMeshId:t.fork.uuid,anchorMinShare:.95});
 assert.equal(r.anchor.mesh_id,t.wheel.uuid);
});
test('an unknown name falls back to the old behaviour',()=>{
 const t=scene(),r=new DepthSnapshot(t.s).region(t.cam,{polygon:t.polygon,...t.size,anchorMeshId:'not-a-mesh'});
 assert.equal(r.anchor.mesh_id,t.wheel.uuid);
});
