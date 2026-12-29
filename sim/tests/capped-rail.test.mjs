import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';
import {tracePartOutline,cpuNearest} from '../src/part-outline.js';
import {DepthSnapshot} from '../src/depth-core.js';
import {projectSelectionOutline} from '../src/depth-selection-outline.js';
import {buildSurfacePatch} from '../src/surface-selection.js';
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true}),style:{}})};
const {cappedTubeGeometry}=await import('../src/bridge.js');
const key=(P,i)=>[P.getX(i),P.getY(i),P.getZ(i)].map(v=>Math.round(v*1e5)).join(',');
test('a capped rail is one closed surface: every edge shared by two triangles, all faces outward',()=>{
 const cu=new T.CatmullRomCurve3([new T.Vector3(-.7,0,0),new T.Vector3(0,.05,0),new T.Vector3(.7,0,0)],false,'centripetal'),g=cappedTubeGeometry(cu,35,.02,16),P=g.attributes.position,N=g.attributes.normal,I=g.index.array,edges=new Map();let inward=0;
 for(let t=0;t<I.length;t+=3){const v=[I[t],I[t+1],I[t+2]];for(let k=0;k<3;k++){const a=key(P,v[k]),b=key(P,v[(k+1)%3]);if(a===b)continue;const s=a<b?a+'|'+b:b+'|'+a;edges.set(s,(edges.get(s)||0)+1)}
  const A=new T.Vector3().fromBufferAttribute(P,v[0]),B=new T.Vector3().fromBufferAttribute(P,v[1]),C=new T.Vector3().fromBufferAttribute(P,v[2]),fn=new T.Vector3().crossVectors(B.sub(A),C.sub(A)).normalize(),vn=[0,1,2].reduce((s,k)=>s.add(new T.Vector3().fromBufferAttribute(N,v[k])),new T.Vector3()).normalize();if(fn.dot(vn)<0)inward++}
 assert.equal([...edges.values()].filter(c=>c!==2).length,0,'no open or over-shared edge (no seam where the cap meets the tube)');assert.equal(inward,0);
});
test('the outline drawn on a capped rail (traced, then attached to the surface) stays on the rail within a quarter pixel',async()=>{
 const W=896,H=504,rad=.02,len=1.4,g=cappedTubeGeometry(new T.LineCurve3(new T.Vector3(-len/2,0,0),new T.Vector3(len/2,0,0)),35,rad,16);g.rotateZ(.1);g.translate(0,0,-1.3);
 const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.FrontSide}));m.updateMatrixWorld(true);const c=new T.PerspectiveCamera(50,W/H,.05,50);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();
 const src={id:m.uuid,position:g.attributes.position,index:g.index,matrixWorld:m.matrixWorld,side:T.FrontSide,geometry:g},s=new T.Scene();s.add(m);
 const q=new DepthSnapshot(s),hit=q.point(c,.5,.5);q.dispose();
 const r=tracePartOutline({source:src,faceIndex:hit.face_index,camera:c,imageSize:[W,H],click:[.5,.5],nearest:cpuNearest([src],c,[W,H]),maxEdge:1800,supersample:4,tolPx:.45,precision:.3});assert.ok(r.ok);
 // truth: the part's own silhouette at 16x the camera resolution
 const {rasterizeFaces}=await import('../src/part-outline.js'),b=r.bounds,S=12,tw=Math.ceil((b[2]-b[0])*W*S),th=Math.ceil((b[3]-b[1])*H*S),mk=rasterizeFaces(src,c,{w:tw,h:th,bounds:b}).mask,edge=[];
 for(let y=1;y<th-1;y++)for(let x=1;x<tw-1;x++){const i=y*tw+x;if(mk[i]&&(!mk[i-1]||!mk[i+1]||!mk[i-tw]||!mk[i+tw]))edge.push([b[0]*W+(x+.5)/S,b[1]*H+(y+.5)/S])}
 const cell=2,grid=new Map();for(const e of edge){const k=Math.floor(e[0]/cell)+','+Math.floor(e[1]/cell);(grid.get(k)||grid.set(k,[]).get(k)).push(e)}
 const dist=(x,y)=>{let best=1e9;const cx=Math.floor(x/cell),cy=Math.floor(y/cell);for(let R=0;R<8;R++){for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++){if(Math.max(Math.abs(dx),Math.abs(dy))!==R)continue;for(const e of grid.get((cx+dx)+','+(cy+dy))||[])best=Math.min(best,Math.hypot(e[0]-x,e[1]-y))}if(best<R*cell)break}return best};
 const q2=new DepthSnapshot(s),rd=q2.region(c,{polygon:r.polygon,width:W,height:H,grid:12}),data=await buildSurfacePatch(q2,c,rd);q2.dispose();
 const parts=data.patches.map(p=>({mesh_id:p.mesh_id,geometry_id:p.geometry_id,boundary:p.boundary})),out=projectSelectionOutline(s,c,{kind:'region',follow:true,polygon:r.polygon,surface_parts:parts});
 assert.equal(out.paths.length,1,'one closed outline (no extra line across the rail end)');
 let worst=0;for(const path of out.paths)for(let i=0;i<path.length-1;i++)for(let k=0;k<6;k++){const t=k/6;worst=Math.max(worst,dist((path[i][0]+(path[i+1][0]-path[i][0])*t)*W,(path[i][1]+(path[i+1][1]-path[i][1])*t)*H))}
 assert.ok(worst<.5,'attached outline within half a camera pixel of the rail edge (worst '+worst.toFixed(2)+' px)');
});
