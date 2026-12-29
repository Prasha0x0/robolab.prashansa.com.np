import test from 'node:test';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
import assert from 'node:assert/strict';
import * as T from 'three';
import {DepthSnapshot} from '../src/depth-core.js';
import {projectSelectionOutline} from '../src/depth-selection-outline.js';
import {setOutlineOccluder,liveSceneSignature,interactiveSilhouette} from '../src/depth-object-silhouette.js';

const camera=()=>{const c=new T.PerspectiveCamera(60,640/480,.05,50);c.position.set(0,0,5);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();return c};
const mesh=(g,x=0,y=0,z=0)=>{const m=new T.Mesh(g,new T.MeshBasicMaterial());m.position.set(x,y,z);m.updateMatrixWorld(true);return m};
const lowestV=o=>Math.max(...o.paths.flat().filter((_,i)=>i%2===1&&false).concat(o.paths.flatMap(p=>p.map(pt=>pt[1]))));
// a tall post whose lower half is hidden behind a low platform in front of it (the posts that go under the track platform)
function scene(){const s=new T.Scene(),post=mesh(new T.BoxGeometry(.4,3,.4),0,0,0),platform=mesh(new T.BoxGeometry(6,1.5,1),0,-1.2,2);s.add(post,platform);s.updateMatrixWorld(true);return{s,post,platform}}

test('the drawn object outline stops where another object hides the mesh',async()=>{
 const {s,post}=scene(),c=camera(),region={kind:'object',region_id:1,mesh_ids:[post.uuid],included:true};
 const free=interactiveSilhouette(()=>projectSelectionOutline(s,c,region));
 await sleep(400);   // a later frame: past the tracing budget window and the settle time
 let snap=null;setOutlineOccluder({signature:()=>liveSceneSignature(s),get:()=>snap??(snap=new DepthSnapshot(s))});
 let hidden;try{hidden=interactiveSilhouette(()=>projectSelectionOutline(s,c,region))}finally{setOutlineOccluder(null);snap?.dispose()}
 const bottomFree=lowestV(free),bottomHidden=lowestV(hidden);
 // projected platform top (world y = -0.45, z = 2.5 front face) in uv
 const v=new T.Vector3(0,-.45,2.5).project(c),platTopV=(1-v.y)/2;
 assert.ok(bottomFree>platTopV+.05,'without occlusion the outline runs behind the platform: '+bottomFree.toFixed(3)+' vs '+platTopV.toFixed(3));
 assert.ok(bottomHidden<=platTopV+.01,'with occlusion the outline ends at the platform edge: '+bottomHidden.toFixed(3)+' vs '+platTopV.toFixed(3));
});

test('a mover that comes in front of the mesh changes the drawn outline (cache notices occluders)',async()=>{
 const {s,post,platform}=scene(),c=camera(),region={kind:'object',region_id:1,mesh_ids:[post.uuid],included:true};
 const draw=()=>{let snap=null;setOutlineOccluder({signature:()=>liveSceneSignature(s),get:()=>snap??(snap=new DepthSnapshot(s))});try{return lowestV(interactiveSilhouette(()=>projectSelectionOutline(s,c,region)))}finally{setOutlineOccluder(null);snap?.dispose()}};
 const before=draw();await sleep(400);platform.position.y=-2.6;platform.updateMatrixWorld(true);const after=draw();
 assert.ok(after>before+.05,'platform moved down, more of the post is visible: '+before.toFixed(3)+' -> '+after.toFixed(3));
});

test('an object that is completely hidden gets NO outline (never a box around what cannot be seen)',async()=>{
 const s=new T.Scene(),post=mesh(new T.BoxGeometry(.4,1,.4),0,0,0),wall=mesh(new T.BoxGeometry(4,4,.2),0,0,2);s.add(post,wall);s.updateMatrixWorld(true);
 const c=camera(),region={kind:'object',region_id:1,mesh_ids:[post.uuid],included:true};
 await sleep(400);let snap=null;setOutlineOccluder({signature:()=>liveSceneSignature(s),get:()=>snap??(snap=new DepthSnapshot(s))});
 let o;try{o=interactiveSilhouette(()=>projectSelectionOutline(s,c,region))}finally{setOutlineOccluder(null);snap?.dispose()}
 assert.equal(o.paths.length,0,'no dotted line for a hidden model');assert.equal(o.coverage_polygon,null);
});

test('the drawing asks for an occlusion snapshot that ignores the depth sensor range',async()=>{
 const fs=await import('node:fs'),ui=fs.readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.match(ui,/const snapshot=\(maxRange=range\(\)\)=>/);
 assert.match(ui,/function withOcclusion\(fn\)\{[^\n]*snapshot\(Infinity\)/);
});
