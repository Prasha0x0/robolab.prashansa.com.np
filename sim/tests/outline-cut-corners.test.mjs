import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';
import {tracePartOutline,cpuNearest,hasRoundSurface} from '../src/part-outline.js';
import {DepthSnapshot} from '../src/depth-core.js';
import {roundCutCorners} from '../src/outline-adjust.js';
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true}),style:{}})};
const {cappedTubeGeometry}=await import('../src/bridge.js');
const W=800,H=450;
const camera=()=>{const c=new T.PerspectiveCamera(50,W/H,.05,50);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();return c};
const src=m=>({id:m.uuid,position:m.geometry.attributes.position,index:m.geometry.index,matrixWorld:m.matrixWorld,side:T.FrontSide,geometry:m.geometry});
const mat=()=>new T.MeshBasicMaterial({side:T.FrontSide});
// a part (rail or board) that runs behind two posts; returns the traced outline of the part, visible pixels only
function behindPosts(geo,{curve=false}={}){
 const c=camera(),part=new T.Mesh(geo,mat());
 const posts=[-.42,.42].map(x=>{const p=new T.Mesh(new T.BoxGeometry(.09,.6,.09),mat());p.position.set(x,0,-1.4);return p});
 const s=new T.Scene();s.add(part,...posts);s.updateMatrixWorld(true);
 const sources=[src(part),...posts.map(src)],q=new DepthSnapshot(s);let hit=null,hy=.5;
 for(let k=0;k<300&&!hit;k++){hy=.43+k*.0006;const h=q.point(c,.5,hy);if(h&&h.face_index!=null)hit=h}q.dispose();
 assert.ok(hit,'the part can be clicked');
 const r=tracePartOutline({source:sources[0],faceIndex:hit.face_index,camera:c,imageSize:[W,H],click:[.5,hy],nearest:cpuNearest(sources,c,[W,H])});assert.ok(r.ok);
 return {r,part:sources[0],c,pts:r.anchors.map(a=>[a.p[0]*W,a.p[1]*H])};
}
const turns=P=>P.map((b,i)=>{const a=P[(i+P.length-1)%P.length],c=P[(i+1)%P.length],u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]],l=Math.hypot(...u)*Math.hypot(...v);return l?Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/l)))*180/Math.PI:0});
const railGeo=()=>{const cu=new T.CatmullRomCurve3([new T.Vector3(-.6,0,0),new T.Vector3(0,.06,0),new T.Vector3(.6,0,0)],false,'centripetal'),g=cappedTubeGeometry(cu,35,.025,16);g.rotateZ(.08);g.translate(0,0,-1.5);return g};

test('a round rail that runs behind posts has rounded ends, not sharp hooks',()=>{
 const {r,pts}=behindPosts(railGeo());
 assert.equal(r.kind,'polygon');
 assert.ok(Math.max(...turns(pts))<60,'no corner sharper than 60 degrees (worst '+Math.max(...turns(pts)).toFixed(1)+')');
 assert.ok(r.stats.rounded_cut_points>=12,'both ends were rounded ('+r.stats.rounded_cut_points+' points added)');
});
test('a straight round pipe behind posts is rounded too (it is no longer an exact rectangle)',()=>{
 const g=new T.CylinderGeometry(.03,.03,1.4,24);g.rotateZ(Math.PI/2);g.rotateZ(.05);g.translate(0,0,-1.5);
 const {r,pts}=behindPosts(g);assert.notEqual(r.kind,'rectangle');assert.ok(Math.max(...turns(pts))<60);
});
test('flat boards behind posts keep their square corners and stay exact rectangles',()=>{
 const g=new T.BoxGeometry(1.4,.05,.03);g.translate(0,0,-1.5);
 const {r,part,c}=behindPosts(g);assert.equal(r.kind,'rectangle');assert.equal(r.anchors.length,4);assert.equal(hasRoundSurface(part,c),false);
});
test('hasRoundSurface tells a round rail from a box',()=>{
 const c=camera(),rail=new T.Mesh(railGeo(),mat()),box=new T.Mesh(new T.BoxGeometry(.3,.3,.3),mat());box.position.set(.1,.1,-1);box.rotation.set(.4,.5,.2);rail.updateMatrixWorld(true);box.updateMatrixWorld(true);
 assert.equal(hasRoundSurface(src(rail),c),true);assert.equal(hasRoundSurface(src(box),c),false);
});
test('roundCutCorners rounds only the corners at a cut edge and leaves the rest alone',()=>{
 const poly=[[0,0],[100,0],[100,20],[0,20]],isCut=(a,b)=>a[0]===0&&b[0]===0;   // the left side (x = 0) is a cut
 const out=roundCutCorners(poly,isCut);
 assert.deepEqual(out.filter(p=>p[0]>=50),[[100,0],[100,20]].map(p=>p),'the far corners are untouched');
 assert.ok(out.length>poly.length);for(const p of out)assert.ok(p[0]>=-1e-9&&p[0]<=100+1e-9&&p[1]>=-1e-9&&p[1]<=20+1e-9,'the arc stays inside the shape');
 const left=out.map((p,i)=>[p,turns(out)[i]]).filter(([p])=>p[0]<50).map(([,t])=>t);assert.ok(Math.max(...left)<45,'the end is a smooth arc');
 assert.deepEqual(roundCutCorners(poly,()=>false),poly);
});
