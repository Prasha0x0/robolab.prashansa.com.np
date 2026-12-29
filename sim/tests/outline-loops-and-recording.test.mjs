import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {localPaths,nearlyClosed,projectSelectionOutline,setOutlineMaxDepth} from '../src/depth-selection-outline.js';
import * as T from 'three';
// ---- r39: loops that almost close (the amber outline / missing grid bug) ----
const noisy=(p,k)=>p.map((v,i)=>v+((k+i)%2?-1:1)*3e-9);
test('segments whose end points differ by float noise chain into one closed loop, even on a rounding step',()=>{
 const base=[[0.000005,0.000005,0],[0.2,0.000005,0],[0.2,0.2,0],[0.000005,0.2,0]],b=[];
 for(let i=0;i<4;i++){const a=base[i],c=base[(i+1)%4];b.push(...a.map(v=>v+1e-9),...c.map(v=>v-1e-9))}   // the two copies of each corner differ by 2e-9
 const paths=localPaths(b);assert.equal(paths.length,1);assert.equal(paths[0][0],paths[0].at(-1));assert.equal(paths[0].length,5);
});
test('end points further apart than the tolerance stay separate',()=>{const paths=localPaths([0,0,0,1,0,0, 1.001,0,0,1,1,0]);assert.equal(paths.length,2)});
test('a path that ends a hair short of its start is closed, a real gap is not',()=>{
 const open=[[0,0,0],[.35,0,0],[.35,.35,0],[0,.35,0],[0,9.4e-5,0]];   // like the clipped post boundary: 0.09 mm gap on a 35 cm shape
 const c=nearlyClosed(open);assert.ok(c);assert.equal(c[0],c.at(-1));
 assert.equal(nearlyClosed([[0,0,0],[.35,0,0],[.35,.35,0],[0,.35,0],[0,.15,0]]),null,'a 20 cm gap is an open path');assert.equal(nearlyClosed([[0,0,0],[1,0,0]]),null);
});
test('a followed surface whose boundary closes nowhere still gets a coverage polygon (so it gets a grid and a measurement)',()=>{
 const s=new T.Scene(),m=new T.Mesh(new T.BoxGeometry(1,1,1));s.add(m);s.updateMatrixWorld(true);
 const cam=new T.PerspectiveCamera(60,4/3,.05,100);cam.position.set(0,0,0);cam.lookAt(0,0,-1);cam.updateMatrixWorld(true);cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
 // two open stripes: no loop anywhere
 const region={follow:true,surface_parts:[{mesh_id:m.uuid,boundary:[-.3,-.2,-1.5,-.3,.2,-1.5, .3,-.2,-1.5,.3,.2,-1.5]}]};
 setOutlineMaxDepth(null);const o=projectSelectionOutline(s,cam,region);
 assert.ok(o.paths.length>0);assert.ok(o.coverage_polygon&&o.coverage_polygon.length===4,'box around the outline is the coverage');
 for(const [u,v] of o.coverage_polygon){assert.ok(u>=0&&u<=1&&v>=0&&v<=1)}
});
// ---- r39: frame rate while driving and recording ----
const sil=readFileSync(new URL('../src/depth-object-silhouette.js',import.meta.url),'utf8'),ui=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
test('recorded images use the cheaper recording tier while the camera or model moves; live view throttles its light trace',()=>{
 assert.match(sil,/export function recordingSilhouette/);assert.match(sil,/REC_EDGE=960/);assert.match(sil,/FAST_EDGE=960/);assert.match(sil,/LIGHT_REUSE_MS/);
 assert.match(ui,/prepared=recordingSilhouette\(\(\)=>withGpuVisibility\(\(\)=>prepareRegions\(query\|\|scene,cam,definitions,g\)\)\)/);
 assert.match(sil,/const moving=!maxEdge&&now-ms.at<SETTLE_MS/);assert.match(sil,/rec=moving&&!light&&recordingDepth>0/);
});
test('the exact recorded outline of a parked robot, snaps and exports still get the full-detail trace',()=>{
 assert.match(sil,/light\?FAST_EDGE:rec\?REC_EDGE:interactiveDepth>0\?LIVE_EDGE:HI_EDGE/);assert.match(sil,/maxEdge=0/);assert.match(sil,/FRAME_BUDGET_MS/);   // recording/snaps/exports (not interactive) -> HI_EDGE; an explicit maxEdge is never lowered
});
