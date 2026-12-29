import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {objectSilhouette,projectMask,maskLoops,loopArea,simplifyClosed} from '../src/depth-object-silhouette.js';
import {projectSelectionOutline} from '../src/depth-selection-outline.js';
import {regionPatchSelections,regionPatchSelectionsMulti,patchGrid} from '../src/depth-patch-core.js';
import {DepthSnapshot} from '../src/depth-core.js';

const camera=()=>{const c=new T.PerspectiveCamera(60,640/480,.05,50);c.position.set(0,0,5);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();return c};
const mesh=(geometry,x=0,y=0,z=0)=>{const m=new T.Mesh(geometry,new T.MeshBasicMaterial());m.position.set(x,y,z);m.updateMatrixWorld(true);return m};
const sceneOf=(...meshes)=>{const s=new T.Scene();meshes.forEach(m=>s.add(m));s.updateMatrixWorld(true);return s};
const bboxArea=loop=>{const xs=loop.map(p=>p[0]),ys=loop.map(p=>p[1]);return(Math.max(...xs)-Math.min(...xs))*(Math.max(...ys)-Math.min(...ys))};

test('a sphere\'s outline hugs its round silhouette instead of its bounding rectangle',()=>{
 const c=camera(),s=objectSilhouette([mesh(new T.SphereGeometry(1,48,32))],c),outer=s.loops.filter(l=>!l.hole);
 assert.equal(outer.length,1);
 const ratio=loopArea(outer[0].points)/bboxArea(outer[0].points);
 assert.ok(Math.abs(ratio-Math.PI/4)<.03,'area ratio '+ratio.toFixed(3)+' is a circle\'s π/4, a rectangle would be 1');
 assert.ok(outer[0].points.length>16&&outer[0].points.length<200);
});
test('a rotated box follows its true diamond-shaped silhouette',()=>{
 const m=mesh(new T.BoxGeometry(1,1,.02));m.rotation.z=Math.PI/4;m.updateMatrixWorld(true);
 const l=objectSilhouette([m],camera()).loops[0];assert.ok(loopArea(l.points)/bboxArea(l.points)<.58,'a diamond fills half of its bounding box');
});
test('concave models keep their concavity and holes are reported separately',()=>{
 const shape=new T.Shape();shape.moveTo(-1,-1);shape.lineTo(1,-1);shape.lineTo(1,1);shape.lineTo(-1,1);shape.closePath();
 const hole=new T.Path();hole.absarc(0,0,.5,0,Math.PI*2,true);shape.holes.push(hole);
 const loops=objectSilhouette([mesh(new T.ShapeGeometry(shape,24))],camera()).loops;
 assert.equal(loops.filter(l=>!l.hole).length,1);assert.equal(loops.filter(l=>l.hole).length,1);
 const ell=new T.Shape();[[-1,-1],[1,-1],[1,-.3],[-.3,-.3],[-.3,1],[-1,1]].forEach(([x,y],i)=>i?ell.lineTo(x,y):ell.moveTo(x,y));ell.closePath();
 const l=objectSilhouette([mesh(new T.ShapeGeometry(ell))],camera()).loops[0];assert.ok(loopArea(l.points)/bboxArea(l.points)<.65,'an L shape fills about half of its box');
});
test('separate parts become separate outlines; part outside the frustum and behind the camera is clipped safely',()=>{
 const loops=objectSilhouette([mesh(new T.BoxGeometry(.5,.5,.5),-1.2),mesh(new T.BoxGeometry(.5,.5,.5),1.2)],camera()).loops.filter(l=>!l.hole);
 assert.equal(loops.length,2);
 const behind=objectSilhouette([mesh(new T.BoxGeometry(1,1,1),0,0,8)],camera());assert.equal(behind.loops.length,0);
 const crossing=objectSilhouette([mesh(new T.BoxGeometry(2,2,12))],camera());assert.ok(crossing.loops.length>=1,'a model that crosses the near plane still produces an outline');
});
test('simplification keeps the outline within one mask pixel and is much shorter than the pixel staircase',()=>{
 const info=projectMask([mesh(new T.SphereGeometry(1,48,32))],camera());const loops=maskLoops(info);
 assert.ok(loops[0].points.length<150);
 const circle=Array.from({length:400},(_,i)=>[.5+.3*Math.cos(i/400*6.2832),.5+.3*Math.sin(i/400*6.2832)]);
 const out=simplifyClosed(circle,.002);assert.ok(out.length<60&&out.length>10);assert.ok(Math.abs(loopArea(out)-Math.PI*.09)<.01);
});
test('Object mode outline no longer returns the bounding rectangle',()=>{
 const s=mesh(new T.SphereGeometry(1,48,32)),scene=sceneOf(s),c=camera();
 const outline=projectSelectionOutline(scene,c,{kind:'object',mesh_ids:[s.uuid]});
 assert.equal(outline.status,'complete');assert.match(outline.source,/silhouette/);
 const poly=outline.coverage_polygon;assert.ok(poly.length>16,'many points follow the surface: '+poly.length);assert.ok(loopArea(poly)/bboxArea(poly)<.82);
 assert.ok(outline.paths.length>=1&&outline.segments>16);
});
test('a disconnected object selects patches from every part of its silhouette',()=>{
 const a=mesh(new T.BoxGeometry(.5,.5,.5),-1.2),b=mesh(new T.BoxGeometry(.5,.5,.5),1.2),scene=sceneOf(a,b),c=camera();
 const outline=projectSelectionOutline(scene,c,{kind:'object',mesh_ids:[a.uuid,b.uuid]}),parts=outline._coverage_polygons;
 assert.equal(parts.length,2);const grid=patchGrid(640,480),both=regionPatchSelectionsMulti(grid,parts),one=regionPatchSelections(grid,parts[0]);
 assert.ok(both.length>one.length*1.5,'both pieces are covered, not just the largest');
 const rect=regionPatchSelections(grid,[[Math.min(...parts.flat().map(p=>p[0])),0],[Math.max(...parts.flat().map(p=>p[0])),0],[Math.max(...parts.flat().map(p=>p[0])),1],[Math.min(...parts.flat().map(p=>p[0])),1]]);
 assert.ok(both.length<rect.length*.6,'far fewer patches than the old rectangle');
});
test('parts hidden behind another object are removed from the outline',()=>{
 const target=mesh(new T.BoxGeometry(2,2,.2),0,0,0),wall=mesh(new T.BoxGeometry(1,3,.2),.5,0,2),scene=sceneOf(target,wall),c=camera();
 const snap=new DepthSnapshot(scene);
 const plain=objectSilhouette([target],c,{ids:[target.uuid]}).loops[0],trimmed=objectSilhouette([target],c,{query:snap,ids:[target.uuid]}).loops.filter(l=>!l.hole);
 const fullArea=loopArea(plain.points),visibleArea=trimmed.reduce((n,l)=>n+loopArea(l.points),0);
 assert.ok(visibleArea<fullArea*.75&&visibleArea>fullArea*.3,'about half of the target is behind the wall: '+(visibleArea/fullArea).toFixed(2));
});

test('straight edges come out as a few clean points, not a pixel staircase',()=>{
 for(const deg of[20,30,45]){const m=mesh(new T.BoxGeometry(2,.8,.02));m.rotation.z=deg*Math.PI/180;m.updateMatrixWorld(true);
  const loop=objectSilhouette([m],camera()).loops[0];assert.ok(loop.points.length<=24,deg+'° rectangle traced with '+loop.points.length+' points')}
});

test('a polygon the triangulator rejects still selects its patches (no more 0 / 256)',()=>{
 const grid=patchGrid(640,480);
 const bad=[[.2,.2],[.2,.2],[.6,.2],[.6,.6],[.6,.6],[.2,.6],[.4,.4],[.2,.2]];   // duplicate and self-touching vertices
 const out=regionPatchSelections(grid,bad);assert.ok(out.length>20,'selected '+out.length);
 assert.ok(out.every(s=>s.rects.length===1));
 const good=regionPatchSelections(grid,[[.2,.2],[.6,.2],[.6,.6],[.2,.6]]);assert.ok(good.length>20);
});

test('skinned models are outlined where they stand (posed vertices), not at their rest pose',()=>{
 const geometry=new T.BoxGeometry(.6,.6,.2),n=geometry.attributes.position.count;
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(n*4),4));
 const w=new Float32Array(n*4);for(let i=0;i<n;i++)w[i*4]=1;geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));
 const bone=new T.Bone(),skeleton=new T.Skeleton([bone]),skinned=new T.SkinnedMesh(geometry,new T.MeshBasicMaterial());
 skinned.add(bone);skinned.bind(skeleton);const scene=sceneOf(skinned);
 const centre=l=>l.points.reduce((a,p)=>a+p[0],0)/l.points.length;
 const c=camera(),before=centre(objectSilhouette([skinned],c).loops[0]);
 bone.position.x=1.2;scene.updateMatrixWorld(true);
 const after=centre(objectSilhouette([skinned],c).loops[0]);
 assert.ok(after>before+.12,'moving the bone moves the outline: '+before.toFixed(3)+' → '+after.toFixed(3));
});
