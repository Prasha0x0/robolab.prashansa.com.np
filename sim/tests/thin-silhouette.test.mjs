import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LiveDepthQuery} from '../src/depth-core.js';
import {objectSilhouette,fillTriangle} from '../src/depth-object-silhouette.js';
// r68: a thin road line seen along the ground from a distance must trace as ONE outline (it fell apart into pieces with holes).
const strip=(x0,x1,y,step,len=8)=>{const pos=[],idx=[];const n=Math.ceil(len/step);for(let a=0;a<=n;a++){const z=-a*step;pos.push(x0,y,z,x1,y,z)}for(let a=0;a<n;a++){const i=a*2;idx.push(i,i+1,i+2,i+1,i+3,i+2)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);return g};
test('a 2.3 cm line on a road, 8 m long, seen from the robot camera height, is one piece with no holes',()=>{
 const scene=new T.Scene(),road=new T.Mesh(strip(-.6,.6,.001,.035),new T.MeshBasicMaterial({side:T.DoubleSide})),line=new T.Mesh(strip(-.572,-.549,.003,.035),new T.MeshBasicMaterial({side:T.DoubleSide}));
 scene.add(road,line);scene.updateMatrixWorld(true);
 const cam=new T.PerspectiveCamera(70,1,.1,100);cam.position.set(0,.17,.4);cam.lookAt(-.3,0,-4);cam.updateMatrixWorld(true);
 const s=objectSilhouette([line],cam,{query:new LiveDepthQuery(scene,{maxRange:20}),ids:[line.uuid]});
 assert.equal(s.loops.filter(l=>!l.hole).length,1,'one piece');assert.equal(s.loops.filter(l=>l.hole).length,0,'no holes');
 assert.equal(s.occlusion.removed,0,'the road beside the line does not hide it');
});
test('a sliver thinner than 1.5 mask pixels marks the pixels along its edges; a wide triangle is filled as before',()=>{
 const w=40,h=40,run=(a,b,c,edges=true)=>{const m=new Uint8Array(w*h),d=new Float32Array(w*h).fill(Infinity);fillTriangle(m,d,w,h,a,b,c,null,edges);return m.reduce((s,v)=>s+v,0)};
 assert.ok(run([2,10.1,1],[30,10.3,1],[30,10.4,1])>=28,'a 28 px long sliver stays continuous');assert.ok(run([2,10.1,1],[30,10.3,1],[30,10.4,1],false)<5,'without edge marking (a sliver touching a wide face) it is left as before');
 assert.equal(run([0,0,1],[20,0,1],[0,20,1]),210,'a wide triangle: exactly the pixel centres inside');
});
