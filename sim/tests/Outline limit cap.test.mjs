import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {setOutlineMaxDepth,projectSelectionOutline,limitCutBoundary} from '../src/depth-selection-outline.js';
import {objectSilhouette} from '../src/depth-object-silhouette.js';
// V15.10.22 r37: the depth limit (Maximum depth distance) cuts BOTH "Precise visible part" and "Whole clicked mesh" outlines,
// and the cut end is the model's true cross-section at that distance (a round rail ends in a round cap).
const rail=()=>{const g=new T.CylinderGeometry(.05,.05,8,24,1,true).rotateX(Math.PI/2).translate(.35,-.15,-5),m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})),s=new T.Scene();s.add(m);s.updateMatrixWorld(true);
 const cam=new T.PerspectiveCamera(60,4/3,.05,100);cam.position.set(0,0,0);cam.lookAt(0,0,-1);cam.updateMatrixWorld(true);return{s,m,cam};};
const part=m=>({mesh_id:m.uuid,geometry_id:m.geometry.uuid,boundary:[],face_ids:Array.from({length:m.geometry.index.count/3},(_,i)=>i)});
const world=(m,p)=>new T.Vector3(...p).applyMatrix4(m.matrixWorld);
test('Precise part: the cut is closed by the cross-section, exactly at the Z limit',()=>{
 const {s,m,cam}=rail(),cut=limitCutBoundary(m,part(m),cam,3,'z');
 assert.ok(cut.length>=6*8,'a ring of cut segments around the tube');
 for(let i=0;i<cut.length;i+=3){assert.ok(Math.abs(-world(m,cut.slice(i,i+3)).z-3)<1e-9,'every cut point is at exactly 3 m')}
 // the ring is round: all cut points are 5 cm from the rail axis
 for(let i=0;i<cut.length;i+=3){const w=world(m,cut.slice(i,i+3));assert.ok(Math.abs(Math.hypot(w.x-.35,w.y+.15)-.05)<.0006)}
 setOutlineMaxDepth(3,'z');const out=projectSelectionOutline(s,cam,{follow:true,surface_parts:[part(m)]});setOutlineMaxDepth(0);
 assert.ok(out._depth_segments.length>=8,'the cap is part of the outline');
 for(const d of out._depth_segments)assert.ok(Math.max(d.za,d.zb)<=3+1e-9,'nothing beyond the limit');
 setOutlineMaxDepth(null);const all=projectSelectionOutline(s,cam,{follow:true,surface_parts:[part(m)]});assert.equal(all._depth_segments.length,0,'no limit, no cap');
});
test('Precise part: in Range mode the cut lies on the sphere around the camera centre',()=>{
 const {m,cam}=rail(),cut=limitCutBoundary(m,part(m),cam,3,'range');
 assert.ok(cut.length>=6*8);
 for(let i=0;i<cut.length;i+=3)assert.ok(Math.abs(world(m,cut.slice(i,i+3)).length()-3)<1e-6,'every cut point is exactly 3 m from the camera centre');
 assert.deepEqual(limitCutBoundary(m,part(m),cam,30,'range'),[],'limit beyond the model: nothing to cut');
});
test('Whole clicked mesh: the silhouette stops at the limit and ends in the true cross-section',()=>{
 const {m,cam}=rail(),area=o=>o.loops.filter(l=>!l.hole).reduce((n,l)=>n+l.area,0),far=o=>Math.min(...o.loops.flatMap(l=>l.points.map(p=>p[1])));
 const all=objectSilhouette([m],cam,{maxEdge:900}),z=objectSilhouette([m],cam,{maxEdge:900,limit:{max:3,metric:'z'}}),r=objectSilhouette([m],cam,{maxEdge:900,limit:{max:3,metric:'range'}});
 assert.ok(all.loops.length&&z.loops.length&&r.loops.length);
 assert.ok(area(z)<area(all),'the far part of the rail is gone');assert.ok(area(r)<=area(z)+1e-9,'range cuts a bit earlier than Z at the same distance');
 // the rail's point at Z=3 projects to this image height; the limited outline must not reach above it (further = higher in the image for a rail below eye level)
 const p=new T.Vector3(.35,-.10,-3).project(cam),v=(1-p.y)/2;   // top edge of the 5 cm tube at 3 m
 assert.ok(far(all)<v-.01,'unlimited outline reaches past 3 m');assert.ok(far(z)>=v-.003,'limited outline stops at 3 m');assert.ok(far(r)>=v-.003);
});
test('Whole clicked mesh: projectSelectionOutline passes the limit; nothing in range gives no outline (never a box)',()=>{
 const {s,m,cam}=rail();const region={kind:'object',mesh_ids:[m.uuid]};
 setOutlineMaxDepth(null);const all=projectSelectionOutline(s,cam,region);
 setOutlineMaxDepth(3,'z');const cut=projectSelectionOutline(s,cam,region);
 setOutlineMaxDepth(.5,'z');const none=projectSelectionOutline(s,cam,region);setOutlineMaxDepth(0);
 const ext=o=>Math.min(...o.paths.flat().flat().filter((_,i)=>i%2===1));
 assert.ok(all.paths.length&&cut.paths.length);assert.ok(ext(all)<ext(cut)-.01,'the dashed outline is shorter with the limit');
 assert.equal(none.paths.length,0,'rail starts at 1 m: nothing within 0.5 m');
});
test('Precise part: visible pieces that already hold the cap are not capped twice',()=>{
 const {s,m,cam}=rail(),p=part(m);
 setOutlineMaxDepth(3,'z');
 const first=projectSelectionOutline(s,cam,{follow:true,surface_parts:[p]}),again=projectSelectionOutline(s,cam,{follow:true,surface_parts:[{...p,limit_cut:'3:z'}]}),other=projectSelectionOutline(s,cam,{follow:true,surface_parts:[{...p,limit_cut:'2:z'}]});
 setOutlineMaxDepth(0);
 assert.ok(first._depth_segments.length>=8);assert.equal(again._depth_segments.length,0,'already capped at this limit: nothing added');assert.equal(other._depth_segments.length,first._depth_segments.length,'a different limit is capped afresh');
});
test("r38 speed: an unchanged scene reuses the traced outline, even with a fresh frozen scene each time",async t=>{
 const {DepthSnapshot}=await import("../src/depth-core.js"),{objectSilhouette,interactiveSilhouette}=await import("../src/depth-object-silhouette.js");
 const {s,m,cam}=rail();const trace=()=>{const q=new DepthSnapshot(s,{maxRange:250,indexed:true});try{return interactiveSilhouette(()=>objectSilhouette([m],cam,{query:q,ids:[m.uuid]}))}finally{q.dispose()}};
 let now=1000;
 t.mock.method(performance,'now',()=>now);
 const light=trace();
 assert.strictEqual(trace(),light,"fresh snapshots reuse the light outline within the same tier");
 // Let the camera settle independently of how long either trace took on this machine.
 now+=400;
 const settled=trace();
 assert.ok(settled.mask_px[0]>light.mask_px[0],"the settled view gains detail");
 assert.strictEqual(trace(),settled,"fresh snapshots reuse the settled outline within the same tier");
 // the exact trace (recordings, snaps) is never replaced by the light one
 const exact=objectSilhouette([m],cam,{});assert.ok(exact.mask_px[0]>=1100,"exact trace keeps its detail");
});