import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DepthSnapshot,cameraForViewport} from '../src/depth-core.js';
import {buildSurfacePatch} from '../src/surface-selection.js';
import {projectSelectionOutline} from '../src/depth-selection-outline.js';
import {visibleSelectionOutline} from '../src/depth-visibility.js';
import {drawDepthSnap,snapPath} from '../src/depth-snap-image.js';
import {perimeterParam,perimeterPoint,closureIntervals,joinOutline} from '../src/camera-edge-closure.js';

const W=640,H=480,EPS=1e-9;
const mat=()=>new T.MeshBasicMaterial({side:T.DoubleSide});
const camera=(x=0,y=1,z=0,pitch=20)=>{const b=new T.PerspectiveCamera(60,W/H,.01,60);b.position.set(x,y,z);b.rotation.set(-pitch*Math.PI/180,0,0);b.updateMatrixWorld(true);return cameraForViewport(b,W,H);};
const empty=new T.Scene();
const rect=polygon=>({kind:'region',follow:false,polygon});
const flagged=path=>path.filter(p=>p[2]);
const isClosed=p=>Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-8;
const outline=polygon=>projectSelectionOutline(empty,camera(),rect(polygon));
// Every closure vertex must lie exactly on the window edge named.
const onEdge=(path,edge)=>flagged(path).every(p=>edge==='bottom'?p[1]===1:edge==='top'?p[1]===0:edge==='left'?p[0]===0:p[0]===1);

// ---- geometry: every window edge, corners, concave, multiple --------------------------------
test('fully visible rectangle: complete original outline and no closure',()=>{
 const o=outline([[.2,.2],[.8,.2],[.8,.8],[.2,.8]]);
 assert.equal(o.paths.length,1);assert.ok(isClosed(o.paths[0]));
 assert.equal(o.snap_paths,undefined);assert.equal(o.camera_edge_closure,undefined);
});
test('fully visible trapezoid: complete original outline and no closure',()=>{
 const o=outline([[.3,.2],[.7,.2],[.85,.85],[.15,.85]]);
 assert.ok(isClosed(o.paths[0]));assert.equal(o.snap_paths,undefined);
});
test('bottom cutoff: dashed closure runs along the bottom edge between the two exact intersections',()=>{
 const poly=[[.3,.4],[.7,.4],[.8,1.2],[.2,1.2]],o=outline(poly);
 // slanted sides meet v=1 at t=.75: u = .7+.1*.75 and .3-.1*.75
 const right=.7+.1*.75,left=.3-.1*.75;
 assert.deepEqual(o.camera_edge_closure.edges,['bottom']);
 assert.equal(o.camera_edge_closure.segments.length,1);
 const [a,b,c,d]=o.camera_edge_closure.segments[0];assert.equal(b,1);assert.equal(d,1);
 assert.ok(Math.abs(Math.min(a,c)-left)<1e-9&&Math.abs(Math.max(a,c)-right)<1e-9);
 assert.equal(o.snap_paths.length,1);assert.ok(isClosed(o.snap_paths[0]));assert.ok(onEdge(o.snap_paths[0],'bottom'));
 // the two slanted sides remain exactly the original contour
 assert.ok(o.paths.every(p=>!isClosed(p)&&p.every(v=>v.length===2)));
});
test('top cutoff: closure along the top edge',()=>{
 const o=outline([[.2,-.2],[.8,-.2],[.7,.6],[.3,.6]]);
 assert.deepEqual(o.camera_edge_closure.edges,['top']);assert.ok(onEdge(o.snap_paths[0],'top'));assert.ok(isClosed(o.snap_paths[0]));
});
test('left cutoff: closure along the left edge',()=>{
 const o=outline([[-.2,.3],[.5,.3],[.5,.7],[-.2,.7]]);
 assert.deepEqual(o.camera_edge_closure.edges,['left']);assert.ok(onEdge(o.snap_paths[0],'left'));assert.ok(isClosed(o.snap_paths[0]));
 const vs=o.camera_edge_closure.segments[0].filter((_,i)=>i%2);assert.ok(Math.abs(Math.min(...vs)-.3)<EPS&&Math.abs(Math.max(...vs)-.7)<EPS);
});
test('right cutoff: closure along the right edge',()=>{
 const o=outline([[.5,.3],[1.2,.3],[1.2,.7],[.5,.7]]);
 assert.deepEqual(o.camera_edge_closure.edges,['right']);assert.ok(onEdge(o.snap_paths[0],'right'));assert.ok(isClosed(o.snap_paths[0]));
});
test('bottom-left corner cutoff: closure follows both window edges through the corner',()=>{
 const o=outline([[-.2,.5],[.4,.5],[.4,1.2],[-.2,1.2]]);
 assert.deepEqual([...o.camera_edge_closure.edges].sort(),['bottom','left']);
 const segs=o.camera_edge_closure.segments;assert.equal(segs.length,2);
 assert.ok(segs.some(s=>s.includes(0)&&s[1]===1&&s[3]===1||s[1]===1&&s[3]===1));
 assert.ok(flagged(o.snap_paths[0]).some(p=>p[0]===0&&p[1]===1),'corner vertex is part of the closure');assert.ok(isClosed(o.snap_paths[0]));
});
test('bottom-right corner cutoff: closure follows both window edges through the corner',()=>{
 const o=outline([[.6,.5],[1.2,.5],[1.2,1.2],[.6,1.2]]);
 assert.deepEqual([...o.camera_edge_closure.edges].sort(),['bottom','right']);
 assert.ok(flagged(o.snap_paths[0]).some(p=>p[0]===1&&p[1]===1));assert.ok(isClosed(o.snap_paths[0]));
});
test('concave object: separate closures per leg and no false bridge across the notch',()=>{
 // an arch: both legs leave through the bottom edge, the notch between them stays outside the object
 const o=outline([[.2,.3],[.8,.3],[.8,1.3],[.6,1.3],[.6,.6],[.4,.6],[.4,1.3],[.2,1.3]]);
 const segs=o.camera_edge_closure.segments;assert.equal(segs.length,2);
 const spans=segs.map(s=>[Math.min(s[0],s[2]),Math.max(s[0],s[2])]).sort((a,b)=>a[0]-b[0]);
 assert.ok(Math.abs(spans[0][0]-.2)<EPS&&Math.abs(spans[0][1]-.4)<1e-6);assert.ok(Math.abs(spans[1][0]-.6)<1e-6&&Math.abs(spans[1][1]-.8)<EPS);
 for(const [lo,hi] of spans)assert.ok(!(lo<.5&&hi>.5),'no segment spans the notch');
 assert.equal(o.snap_paths.length,1,'one continuous outline');assert.ok(isClosed(o.snap_paths[0]));
});
test('two disconnected visible components are closed independently',()=>{
 const a=outline([[.1,.5],[.3,.5],[.3,1.2],[.1,1.2]]),b=outline([[.6,.5],[.9,.5],[.9,1.2],[.6,1.2]]);
 for(const o of [a,b]){assert.equal(o.camera_edge_closure.segments.length,1);assert.ok(isClosed(o.snap_paths[0]));}
 assert.notDeepEqual(a.camera_edge_closure.segments,b.camera_edge_closure.segments);
});
test('an object that surrounds the whole view creates no frame-sized rectangle',()=>{
 const o=outline([[-1,-1],[2,-1],[2,2],[-1,2]]);assert.equal(o.paths.length,0);assert.equal(o.snap_paths,undefined);
});
test('perimeter helpers are exact inverses and corners are unambiguous',()=>{
 for(const [u,v] of [[0,0],[.3,0],[1,0],[1,.4],[1,1],[.2,1],[0,1],[0,.6]]){const s=perimeterParam(u,v),p=perimeterPoint(s);assert.ok(Math.abs(p[0]-u)<1e-12&&Math.abs(p[1]-v)<1e-12);}
 assert.equal(perimeterParam(.5,.5),null);
 assert.deepEqual(closureIntervals({crossings:[],groups:[[[[0,0],[1,0],[1,1],[0,1]]]]}),[]);
});
test('joined outline starts at open ends and never splits a chain mid-way',()=>{
 const seg=(a,b,c=false)=>({p:a,q:b,closure:c});
 const paths=joinOutline([seg([.5,.5],[.6,.5]),seg([.6,.5],[.6,.6]),seg([.4,.5],[.5,.5])]);
 assert.equal(paths.length,1);assert.equal(paths[0].length,4);
});

// ---- real scene: floor patch, moving out of / back into the frame ---------------------------------------
async function floorRegion(){
 const scene=new T.Scene(),floor=new T.Mesh(new T.PlaneGeometry(40,40),mat());floor.rotation.x=-Math.PI/2;scene.add(floor);scene.updateMatrixWorld(true);
 const poly=[[.3,.55],[.7,.55],[.7,.9],[.3,.9]],c0=camera(),q=new DepthSnapshot(scene),r=q.region(c0,{polygon:poly,width:W,height:H,grid:12}),d=await buildSurfacePatch(q,c0,r);q.dispose();
 const parts=d.patches.map(p=>({mesh_id:p.mesh_id,geometry_id:p.geometry_id,boundary:p.boundary,face_ids:[...new Set(p.face_ids)]}));
 return{scene,floor,parts,region:{kind:'region',follow:true,polygon:poly,surface_parts:parts,mesh_ids:[parts[0].mesh_id]}};
}
async function capture(scene,region,cam){const q=new DepthSnapshot(scene);try{const o=projectSelectionOutline(q,cam,region);return await visibleSelectionOutline(q,cam,region,o,{width:W,height:H});}finally{q.dispose();}}

test('moving out of frame adds the closure; returning restores the original contour with no artificial segment',async()=>{
 const {scene,region,parts}=await floorRegion(),boundaryBefore=structuredClone(parts.map(p=>p.boundary));
 const inside=await capture(scene,region,camera(0,1,0));
 assert.equal(inside.snap_paths,undefined);assert.equal(inside.paths.length,1);assert.ok(isClosed(inside.paths[0]));
 const cut=await capture(scene,region,camera(0,1,-1.2));
 assert.ok(cut.camera_edge_closure&&cut.snap_paths,'closure appears when the object leaves the frame');
 assert.ok(cut.paths.every(p=>!isClosed(p)&&p.every(v=>v.length===2)),'original visible contour is not altered');
 assert.ok(onEdge(cut.snap_paths[0],'bottom'));assert.ok(isClosed(cut.snap_paths[0]));
 // the closure runs between the actual crossing points of the two slanted sides with v=1
 const ends=cut.paths.flat().filter(p=>Math.abs(p[1]-1)<1e-9);assert.equal(new Set(ends.map(p=>p[0].toFixed(9))).size,2,'exactly two contour intersections with the bottom edge');
 const [a,,c]=cut.camera_edge_closure.segments[0];assert.ok(Math.abs(Math.min(a,c)-Math.min(ends[0][0],ends[1][0]))<1e-9&&Math.abs(Math.max(a,c)-Math.max(ends[0][0],ends[1][0]))<1e-9);
 const back=await capture(scene,region,camera(0,1,0));
 assert.equal(back.snap_paths,undefined,'no camera-edge segment remains');assert.deepEqual(back.paths,inside.paths,'original projected contour restored exactly');
 assert.deepEqual(parts.map(p=>p.boundary),boundaryBefore,'stored object geometry was never touched');
});
test('an occluder in front of part of the window edge removes only that stretch of closure',async()=>{
 const {scene,region}=await floorRegion(),cam=camera(0,1,-1.2),clear=await capture(scene,region,cam);
 const blocker=new T.Mesh(new T.BoxGeometry(.5,.5,.2),mat());blocker.position.set(0,.25,-1.9);scene.add(blocker);scene.updateMatrixWorld(true);
 const cut=await capture(scene,region,cam);
 const len=r=>r.camera_edge_closure.segments.reduce((n,s)=>n+Math.abs(s[2]-s[0]),0);
 assert.ok(cut.camera_edge_closure&&len(cut)<len(clear)-1e-3,'blocked stretch is not closed');
});
test('a flat shape cut by the window edge closes into ONE loop that meets the contour exactly',async()=>{
 const scene=new T.Scene(),shape=new T.Shape([[-.5,-.4],[.5,-.4],[.3,.4],[-.3,.4]].map(p=>new T.Vector2(...p))),mesh=new T.Mesh(new T.ShapeGeometry(shape),mat());mesh.position.set(2.2,1,-4);scene.add(mesh);scene.updateMatrixWorld(true);
 const c0=camera(0,1,0,0),poly=[[.73,.38],[.91,.38],[.91,.62],[.73,.62]],q=new DepthSnapshot(scene),r=q.region(c0,{polygon:poly,width:W,height:H,grid:12}),d=await buildSurfacePatch(q,c0,r);q.dispose();
 const parts=d.patches.map(p=>({mesh_id:p.mesh_id,geometry_id:p.geometry_id,boundary:p.boundary,face_ids:[...new Set(p.face_ids)]})),region={kind:'region',follow:true,polygon:poly,surface_parts:parts,mesh_ids:[parts[0].mesh_id]};
 const out=await capture(scene,region,camera(-1.2,1,0,0));
 assert.ok(out.camera_edge_closure.edges.includes('right'));
 assert.equal(out.snap_paths.length,1,'one continuous outline');assert.ok(isClosed(out.snap_paths[0]));
 const onRight=out.paths.flat().filter(p=>Math.abs(p[0]-1)<1e-9).map(p=>p[1]).sort((a,b)=>a-b),seg=out.camera_edge_closure.segments[0],cv=[seg[1],seg[3]].sort((a,b)=>a-b);
 assert.ok(Math.abs(onRight[0]-cv[0])<1e-9&&Math.abs(onRight.at(-1)-cv[1])<1e-9,'closure starts and ends exactly at the contour intersections');
});
test('Problem B: a tessellated selected surface keeps a complete closed outline at its own pose',async()=>{
 const scene=new T.Scene(),ball=new T.Mesh(new T.SphereGeometry(.8,48,32),mat());ball.position.set(0,1,-3);scene.add(ball);scene.updateMatrixWorld(true);
 let checked=0;
 // The first two selections are the ones where the old 0.03 % depth tolerance opened a closed outline (a ray at a clip vertex hit a selected triangle ~9 mm in front).
 for(const [pitch,x0,y0,x1,y1] of [[15,.46727,.31024,.86933,.63254],[0,.47885,.28885,.82673,.47675],[0,.47,.31,.87,.63],[15,.3,.35,.7,.65],[30,.35,.3,.75,.62]]){
  const poly=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],c=camera(0,1,0,pitch),q=new DepthSnapshot(scene),r=q.region(c,{polygon:poly,width:W,height:H,grid:12});if(!r.count){q.dispose();continue;}
  const d=await buildSurfacePatch(q,c,r);q.dispose();const parts=d.patches.map(p=>({mesh_id:p.mesh_id,geometry_id:p.geometry_id,boundary:p.boundary,face_ids:[...new Set(p.face_ids)]}));
  const region={kind:'region',follow:true,polygon:poly,surface_parts:parts,mesh_ids:[parts[0].mesh_id]},q2=new DepthSnapshot(scene),geo=projectSelectionOutline(q2,c,region),vis=await visibleSelectionOutline(q2,c,region,geo,{width:W,height:H});q2.dispose();
  assert.equal(vis.paths.filter(p=>!isClosed(p)).length,geo.paths.filter(p=>!isClosed(p)).length,'visibility must not open a closed loop of a convex surface seen at its selection pose');
  assert.equal(vis.paths.length,geo.paths.length);checked++;
 }
 assert.ok(checked>=4);
});

// ---- rendering --------------------------------------------------------------------------------------------------
const recorder=()=>{const calls=[],ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(...a)=>calls.push([k,...a]),set:(t,k,v)=>(t[k]=v,true)});return{calls,ctx};};
test('closure stroke is inset by exactly half the line width; the real contour is not moved',()=>{
 for(const lineWidth of [1,2,4]){
  const {calls,ctx}=recorder(),reading={selection_outline:{paths:[[[.2,1],[.3,.5],[.7,.5],[.8,1]]],snap_paths:[[[.2,1],[.3,.5],[.7,.5],[.8,1],[.8,1,1],[.2,1,1]]]}};
  drawDepthSnap(ctx,reading,{width:W,height:H,lineWidth});
  const ys=calls.filter(c=>c[0]==='lineTo'||c[0]==='moveTo').map(c=>c[2]);
  assert.ok(ys.some(y=>Math.abs(y-(H-lineWidth/2))<1e-9),'closure vertex is half a stroke inside the bottom edge');
  assert.ok(ys.some(y=>y===H),'real crossing point stays exactly on the edge');
  assert.equal(calls.filter(c=>c[0]==='closePath').length,1);
 }
});
test('readings without a closure draw exactly as before',()=>{
 const {calls,ctx}=recorder();drawDepthSnap(ctx,{selection_outline:{paths:[[[0,.2],[.6,.2],[.6,1]]]}},{width:W,height:H});
 assert.equal(calls.filter(c=>c[0]==='closePath').length,0);assert.deepEqual(calls.find(c=>c[0]==='moveTo'),['moveTo',0,96]);
});
test('closure inset follows the window edge under lens distortion',()=>{
 const {calls,ctx}=recorder(),camModel={fx:500,fy:500,cx:W/2,cy:H/2,D:[-.2,.05,0,0]};
 snapPath(ctx,[[0,.5],[0,.5,1],[0,.8,1]],W,H,camModel,false,1);
 const plain=recorder();snapPath(plain.ctx,[[0,.5],[0,.5],[0,.8]],W,H,camModel,false,0);
 const inset=calls.filter(c=>c[0]==='lineTo').at(-1),base=plain.calls.filter(c=>c[0]==='lineTo').at(-1);
 assert.ok(inset[1]>base[1]&&inset[1]-base[1]<2.5,'moved inward by about one pixel through the distortion model');
});
