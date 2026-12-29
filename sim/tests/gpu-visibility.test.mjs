import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DepthSnapshot} from '../src/depth-core.js';
import {projectSelectionOutline} from '../src/depth-selection-outline.js';
import {setOutlineOccluder,liveSceneSignature,interactiveSilhouette,applyIdMask,objectSilhouette} from '../src/depth-object-silhouette.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const camera=()=>{const c=new T.PerspectiveCamera(60,640/480,.05,50);c.position.set(0,0,5);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();return c};
const lowestV=o=>Math.max(...o.paths.flatMap(p=>p.map(pt=>pt[1])));

test('applyIdMask drops pixels where another opaque part is drawn, keeps empty pixels, glass and the target',()=>{
 const info={w:4,h:1,win:[0,0,1,1],mask:Uint8Array.from([1,1,1,1])};
 // ids per pixel: target(1), other(2), nothing(0), glass(3)
 const idMask={width:4,height:1,bounds:[0,0,1,1],ids:Uint32Array.from([1,2,0,3]),transparent:new Set([3])};
 assert.equal(applyIdMask(info,idMask,new Set([1])),1);
 assert.deepEqual([...info.mask],[1,0,1,1]);
});

test('applyIdMask follows the window: a mask rendered for another window is sampled by uv',()=>{
 const info={w:2,h:1,win:[.5,0,1,1],mask:Uint8Array.from([1,1])};
 const idMask={width:4,height:1,bounds:[0,0,1,1],ids:Uint32Array.from([9,9,1,2])};   // uv .5-.75 -> id 1 (target), .75-1 -> id 2 (other)
 applyIdMask(info,idMask,new Set([1]));assert.deepEqual([...info.mask],[1,0]);
});

// a platform made of INSTANCES: the ray snapshot skips instanced meshes (it cannot hide anything), the GPU id mask draws it
function instancedScene(){
 const s=new T.Scene(),post=new T.Mesh(new T.BoxGeometry(.4,3,.4),new T.MeshBasicMaterial());
 const plat=new T.InstancedMesh(new T.BoxGeometry(6,1.5,1),new T.MeshBasicMaterial(),1);plat.setMatrixAt(0,new T.Matrix4().makeTranslation(0,-1.2,2));plat.instanceMatrix.needsUpdate=true;
 s.add(post,plat);s.updateMatrixWorld(true);return{s,post,plat};
}
// a stand-in for DepthBoundaryRenderer.render: nearest of post / platform per pixel by real ray casts, ids 1 = post, 2 = platform
function fakeGpu(s,post,plat){return (cam,win,edge)=>{const w=96,h=96,ids=new Uint32Array(w*h),rc=new T.Raycaster(),v=new T.Vector2();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){v.set(((win[0]+(x+.5)/w*(win[2]-win[0]))*2-1),1-(win[1]+(y+.5)/h*(win[3]-win[1]))*2);rc.setFromCamera(v,cam);const hit=rc.intersectObjects([post,plat],false)[0];ids[y*w+x]=!hit?0:hit.object===post?1:2}
 return{width:w,height:h,bounds:win,ids,parts:new Map([[1,{id:1,mesh_id:post.uuid}],[2,{id:2,mesh_id:plat.uuid}]])}}}

test('a post hidden by an INSTANCED platform: rays cannot see it, the GPU id mask can',async()=>{
 const {s,post,plat}=instancedScene(),c=camera(),region={kind:'object',region_id:1,mesh_ids:[post.uuid],included:true};
 const run=async gpu=>{await sleep(400);let snap=null;setOutlineOccluder({signature:()=>liveSceneSignature(s),get:()=>snap??(snap=new DepthSnapshot(s)),gpu});try{return lowestV(interactiveSilhouette(()=>projectSelectionOutline(s,c,region)))}finally{setOutlineOccluder(null);snap?.dispose()}};
 const rays=await run(null);
 const v=new T.Vector3(0,-.45,1.5).project(c),platTopFar=(1-v.y)/2;   // far edge of the platform top: where the post disappears behind it
 assert.ok(rays>platTopFar+.05,'rays alone leave the hidden part outlined: '+rays.toFixed(3)+' vs '+platTopFar.toFixed(3));
 const gpu=await run(fakeGpu(s,post,plat));
 assert.ok(gpu<=platTopFar+.02,'the GPU mask ends the outline where the platform hides the post: '+gpu.toFixed(3)+' vs '+platTopFar.toFixed(3));
});

test('every region settles on its own: drawing several regions in one frame still reaches the accurate trace',async()=>{
 const s=new T.Scene(),a=new T.Mesh(new T.BoxGeometry(.4,1,.4),new T.MeshBasicMaterial()),b=new T.Mesh(new T.BoxGeometry(.4,1,.4),new T.MeshBasicMaterial());a.position.x=-1;b.position.x=1;s.add(a,b);s.updateMatrixWorld(true);
 const c=camera();
 let last;const t0=performance.now();while(performance.now()-t0<700){last=interactiveSilhouette(()=>[objectSilhouette([a],c,{ids:[a.uuid]}),objectSilhouette([b],c,{ids:[b.uuid]})]);await sleep(16)}
 const px=Math.max(...last[0].mask_px);assert.ok(px>1200,'settled tier is finer than the moving tier (960 px): '+px);
});
