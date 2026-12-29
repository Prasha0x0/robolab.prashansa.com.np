import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DepthSnapshot} from '../src/depth-core.js';
import {patchGrid,regionPatchSelections,samplePatchBatch} from '../src/depth-patch-core.js';
// "Show depth sample points": the sampler can list every ray it fires and what it found. A box covers the left half of the view.
function setup(){
 const scene=new T.Scene(),box=new T.Mesh(new T.BoxGeometry(3,6,.2),new T.MeshBasicMaterial());box.position.set(-1.5,0,-3);scene.add(box);
 const camera=new T.PerspectiveCamera(90,1,.01,100);camera.updateMatrixWorld(true);
 const grid=patchGrid(160,160),chosen=regionPatchSelections(grid,[[0,0],[1,0],[1,1],[0,1]]);
 return{query:new DepthSnapshot(scene),camera,grid,chosen,box};
}
test('probes are recorded only when asked for',async()=>{
 const t=setup(),off=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode:'9'});
 assert.equal('probes' in off,false);
 const on=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode:'9',probes:true});
 assert.ok(Array.isArray(on.probes)&&on.probes.length>0);
});
test('one probe per ray fired, each with its patch, position and outcome',async()=>{
 const t=setup();
 for(const mode of ['1','9','25','64','adaptive']){
  const b=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode,probes:true});
  assert.equal(b.probes.length,b.attempted_samples,'every attempted sample has a probe in mode '+mode);
  for(const [patch,u,v,state] of b.probes){assert.ok(patch>=1&&patch<=256);assert.ok(u>=0&&u<=1&&v>=0&&v<=1);assert.ok([0,1,2].includes(state))}
  assert.equal(b.probes.filter(q=>q[3]===1).length,b.samples.length,'green probes are exactly the counted samples in mode '+mode);
 }
});
test('64 samples puts 64 probes in a fully covered patch, 1 puts one at the patch\'s first fixed place',async()=>{
 const t=setup(),b64=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode:'64',probes:true});
 const left=new Set(t.grid.cells.filter(c=>c.bounds[2]<=.4).map(c=>c.id));
 const perPatch=new Map();for(const q of b64.probes)if(left.has(q[0]))perPatch.set(q[0],(perPatch.get(q[0])||0)+1);
 assert.equal(perPatch.size,left.size);assert.ok([...perPatch.values()].every(n=>n===64),'64 probes in each patch');
 const b1=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode:'1',probes:true});
 assert.equal(b1.probes.length,256);const c=t.grid.cells[0].bounds;const first=b1.probes.find(q=>q[0]===1);
 // r48 dot settings: dots come from each patch's fixed random order of 9 x 9 places, so 1 sample is the first of them (no longer the centre)
 const {patchPositions}=await import('../src/depth-patch-core.js'),[place]=patchPositions(t.grid.cells[0],{id:1,full:true,rects:[]},'1');
 assert.ok(Math.abs(first[1]-place.u)<1e-9&&Math.abs(first[2]-place.v)<1e-9,'the single sample is the patch\'s first fixed place');void c;
});
test('hits are green on the box, misses are red off it, rejected hits are amber',async()=>{
 const t=setup(),b=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode:'9',probes:true});
 assert.ok(b.probes.filter(q=>q[1]<.45).every(q=>q[3]===1),'left half hits the box');
 assert.ok(b.probes.filter(q=>q[1]>.55).every(q=>q[3]===0),'right half hits nothing');
 const other=await samplePatchBatch(t.query,t.camera,t.grid,t.chosen,{mode:'9',probes:true,acceptHit:()=>false});
 assert.ok(other.probes.filter(q=>q[1]<.45).every(q=>q[3]===2),'a hit the region does not accept is amber');
 assert.equal(other.samples.length,0);
});
