import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';
import {BufferGeometryUtils} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {tracePartOutline,cpuNearest} from '../src/part-outline.js';
import {DepthSnapshot} from '../src/depth-core.js';
import {projectMask,maskLoops,loopArea} from '../src/depth-object-silhouette.js';
import {smoothArcs} from '../src/outline-adjust.js';
const W=800,H=450;
const cam=()=>{const c=new T.PerspectiveCamera(50,W/H,.05,50);c.position.set(0,0,0);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();return c};
const rail=rot=>{const rad=.02,len=1,t=new T.CylinderGeometry(rad,rad,len,20);t.rotateZ(Math.PI/2);const a=new T.SphereGeometry(rad,16,12);a.translate(-len/2,0,0);const b=new T.SphereGeometry(rad,16,12);b.translate(len/2,0,0);const g=BufferGeometryUtils.mergeBufferGeometries([t,a,b]);g.rotateZ(rot);g.translate(0,0,-1.2);return g};
function trace(geo){const m=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.FrontSide}));m.updateMatrixWorld(true);const c=cam();
 const src={id:m.uuid,position:m.geometry.attributes.position,index:m.geometry.index,matrixWorld:m.matrixWorld,side:m.material.side,geometry:m.geometry};
 const s=new T.Scene();s.add(m);const q=new DepthSnapshot(s);const hit=q.point(c,.5,.5);q.dispose();
 return tracePartOutline({source:src,faceIndex:hit.face_index,camera:c,imageSize:[W,H],click:[.5,.5],nearest:cpuNearest([src],c,[W,H])})}
test('a long thin rail with round ends is NOT turned into an exact rectangle',()=>{for(const rot of[0,.12]){const r=trace(rail(rot));assert.equal(r.ok,true);assert.notEqual(r.kind,'rectangle');assert.ok(r.anchors.length>=12,'the round ends keep several points ('+r.anchors.length+')')}});
test('planks, posts and boards with square corners still snap to exact rectangles',()=>{for(const [w,h,d,z] of[[1,.04,.04,1.2],[.2,.8,.2,1.5],[1.2,.5,.05,1.5]]){const g=new T.BoxGeometry(w,h,d);g.translate(0,0,-z);assert.equal(trace(g).kind,'rectangle')}});
test('smoothArcs rounds short gentle bends and leaves straight edges and sharp corners alone',()=>{
 const square=[[0,0],[100,0],[100,100],[0,100]];assert.deepEqual(smoothArcs(square),square);
 const arc=Array.from({length:7},(_,i)=>{const a=-Math.PI/2+i*Math.PI/6;return[100+8*Math.cos(a),10+8*Math.sin(a)+8]});
 const shape=[[0,0],...arc,[0,26]];const out=smoothArcs(shape);assert.ok(out.length>shape.length,'arc vertices were rounded');assert.deepEqual(out[0],[0,0]);assert.deepEqual(out.at(-1),[0,26])});
test('whole-mesh silhouette of a capped rail: few points, round ends, area kept',()=>{
 const m=new T.Mesh(rail(.15),new T.MeshBasicMaterial());m.updateMatrixWorld(true);const c=cam();
 const truth=(()=>{const i=projectMask([m],c,{maxEdge:2304});let n=0;for(const v of i.mask)n+=v;return n/(i.w*i.h)})();
 const loops=maskLoops(projectMask([m],c)).filter(l=>!l.hole),area=loops.reduce((s,l)=>s+loopArea(l.points),0),pts=loops.reduce((s,l)=>s+l.points.length,0);
 assert.ok(Math.abs(area/truth-1)<.03,'area within 3% of the true silhouette ('+(area/truth).toFixed(3)+')');assert.ok(pts<=60,'a clean outline, not a pixel staircase ('+pts+' points)');assert.ok(pts>=14,'round ends keep points ('+pts+')')});
