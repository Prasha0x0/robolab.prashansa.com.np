import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {limitSegmentDepth,setOutlineMaxDepth,projectSelectionOutline,withinInterval} from '../src/depth-selection-outline.js';
// V15.10.22 r31: the dashed surface outline can be cut at a Z depth the user chooses (cm), for every region.
const near=(a,b,t=1e-9)=>Math.abs(a-b)<=t;
test('a segment is kept, dropped or cut exactly where it crosses the limit',()=>{
 assert.deepEqual(limitSegmentDepth([0,0,1,1],1,2,3),[0,0,1,1]);assert.equal(limitSegmentDepth([0,0,1,1],4,5,3),null);
 // a 3D edge from z=1 to z=3, image x = X/z with X going 0..3 (so x 0 -> 1); at z=2, X=1.5 -> x=.75
 const cut=limitSegmentDepth([0,0,1,0],1,3,2);assert.ok(near(cut[2],.75)&&near(cut[0],0));
 const back=limitSegmentDepth([1,0,0,0],3,1,2);assert.ok(near(back[0],.75)&&near(back[2],0),'cut from the far end too');
});
function scene(){const s=new T.Scene(),m=new T.Mesh(new T.BoxGeometry(1,1,1));s.add(m);s.updateMatrixWorld(true);
 const cam=new T.PerspectiveCamera(60,4/3,.05,100);cam.position.set(0,0,0);cam.lookAt(0,0,-1);cam.updateMatrixWorld(true);return{s,m,cam};}
test('the outline of a long surface stops at the limit; no limit keeps all of it',()=>{
 const {s,m,cam}=scene();
 // two edges along the view direction, from 1 m to 9 m away, in mesh-local coordinates (mesh at the origin)
 const boundary=[-.3,-.2,-1,-.3,-.2,-9, .3,-.2,-1,.3,-.2,-9];
 const region={follow:true,surface_parts:[{mesh_id:m.uuid,boundary}]};
 setOutlineMaxDepth(null);const all=projectSelectionOutline(s,cam,region);
 setOutlineMaxDepth(3);const cut=projectSelectionOutline(s,cam,region);setOutlineMaxDepth(0);
 const depths=o=>o._depth_segments.flatMap(d=>[d.za,d.zb]);
 assert.ok(Math.max(...depths(all))>8);assert.ok(near(Math.max(...depths(cut)),3,1e-9),'nothing beyond 3 m');
 assert.deepEqual(cut.outline_limit,{max_m:3,metric:'z_depth_m'});assert.equal(all.outline_limit,undefined);
 for(const d of cut._depth_segments){const p=new T.Vector3(...d.b).applyMatrix4(m.matrixWorld).project(cam);assert.ok(near((p.x+1)/2,d.uv[2],1e-9),'local end point matches the cut image point')}
});
test('the depth panel has the cm box and applies it',()=>{const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.match(u,/id="patchOutlineMax" type="number" min="0"/);assert.match(u,/setOutlineMaxDepth\(limitCm\(\)\/100,statKey\(\)==='range'\?'range':'z'\)/);assert.match(u,/outlineMaxCm:0/);
 // r33: the same limit hides patch boxes and numbers beyond it (a patch without a depth too, once a limit is set)
 // r36: the Depth panel's Maximum depth distance is the hard limit; a patch without a depth is never drawn; regions with nothing in range lose their outline
 assert.match(u,/const limitCm=\(\)=>/);assert.match(u,/const withinLimit=p=>\{const z=p\?\.\[statKey\(\)\]\?\.median_m;if\(!Number\.isFinite\(z\)\)return false;const max=limitCm\(\)\/100;return !max\|\|z<=max;\};/);
 // a region with nothing in range keeps its (orange) outline so it never silently vanishes from the view
 assert.match(u,/if\(showGuides\)for\(const\{item,outline,inRange\}of projected\)\{ctx\.save\(\);/);assert.match(u,/ctx\.strokeStyle=inRange\?'#3af3cb':'#ff8a1f';ctx\.lineWidth=lineWidth;/);// green in range, orange only when out of range
 assert.match(u,/const entries=\(byCell\.get\(c\.id\)\|\|\[\]\)\.filter\(e=>withinLimit\(e\.p\)\);/)});
test('in Range mode the outline is cut where the straight-line distance passes the limit',()=>{
 const {s:sc,m,cam}=scene();
 // an edge sideways at 1 m ahead: x from -2 to 2. Z depth is 1 everywhere, range is sqrt(1+x^2)
 const region={follow:true,surface_parts:[{mesh_id:m.uuid,boundary:[-2,0,-1,2,0,-1]}]};
 assert.deepEqual(withinInterval(1,1,1.5,{A:[-2,0,-1],B:[2,0,-1],C:[0,0,0]}).map(v=>+v.toFixed(6)),[+(.5-Math.sqrt(1.25)/4).toFixed(6),+(.5+Math.sqrt(1.25)/4).toFixed(6)],'both ends cut, the middle kept');
 // the camera frame shows x within about +-0.77 m at 1 m; a 1.1 m range limit cuts at x = +-sqrt(0.21) = +-0.458 m
 setOutlineMaxDepth(1.1,'z');const z=projectSelectionOutline(sc,cam,region);
 setOutlineMaxDepth(1.1,'range');const r=projectSelectionOutline(sc,cam,region);setOutlineMaxDepth(0);
 assert.equal(z._depth_segments.length,1,'Z depth 1 m < 1.1 m: kept');assert.deepEqual(r.outline_limit,{max_m:1.1,metric:'range_m'});
 for(const d of r._depth_segments)for(const p of [d.a,d.b]){const w=new T.Vector3(...p).applyMatrix4(m.matrixWorld);assert.ok(w.length()<=1.1+1e-9,'no kept point beyond 1.1 m range')}
 const x=r._depth_segments.flatMap(d=>[d.a[0],d.b[0]]),zx=z._depth_segments.flatMap(d=>[d.a[0],d.b[0]]);
 assert.ok(Math.abs(Math.max(...x)-Math.sqrt(.21))<1e-9&&Math.abs(Math.min(...x)+Math.sqrt(.21))<1e-9,'cut exactly at range 1.1 m on both sides');
 assert.ok(Math.max(...zx)>.7,'Z mode keeps the whole visible edge');
});
test('measure only within: far patches leave the reading, its samples and the summary',async()=>{
 const {applyDistanceLimit}=await import('../src/depth-region-capture.js');
 const P=(id,r,z)=>({patch_id:id,range:{median_m:r},z_depth:{median_m:z}}),S=(id,r,z)=>({patch_id:id,range_m:r,z_depth_m:z});
 const b={patches:[P(1,.9,.8),P(2,2.5,2.4),P(3,null,null)],samples:[S(1,.9,.8),S(2,2.5,2.4)],valid_samples:2};
 applyDistanceLimit(b,{max_m:1,metric:'range'});
 assert.deepEqual(b.patches.map(p=>p.patch_id),[1]);assert.deepEqual(b.beyond_limit_patch_ids,[2,3]);assert.equal(b.valid_samples,1);assert.equal(b.nearest_beyond_limit_m,2.5,'the closest left-out patch is reported');assert.equal(b.distance_limit.metric,'range_m');
 const all={patches:[P(1,3,3)],samples:[S(1,3,3)],valid_samples:1};applyDistanceLimit(all,{max_m:.05,metric:'z_depth'});assert.equal(all.patches.length,0,'at 5 cm nothing is measured');
 const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8'),c=readFileSync(new URL('../src/depth-region-capture.js',import.meta.url),'utf8');
 assert.equal((u.match(/sampleRegions\([^)]*\{limit:dataLimit\(\),/g)||[]).length,2,'live and recorded captures both use the limit');
 assert.match(c,/if\(withDepth&&limit\?\.max_m>0\)applyDistanceLimit\(batch,limit\);/);
});
