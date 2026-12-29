import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ImageDepthRecorder,outlineRows,OUTLINE_COLUMNS} from '../src/image-depth-recording.js';
import {patchGrid,samplePatchBatch} from '../src/depth-patch-core.js';
import {DepthSnapshot,cameraForViewport} from '../src/depth-core.js';
import {parseCSV} from '../src/lab-core.js';
import {captureTiming} from '../src/capture-timing.js';
const grid=patchGrid(640,480),selection=[{id:120,full:true,rects:[]}];
function fixture(){const scene=new T.Scene(),mesh=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshBasicMaterial());mesh.position.z=-3;scene.add(mesh);const camera=new T.PerspectiveCamera(70,4/3,.01,50);camera.updateMatrixWorld(true);return{scene,mesh,camera};}
const context=(n=1)=>({image:`images/run_img_${n}.png`,width:640,height:480,frame_id:`run_${n}`,run_id:'run',source_frame_index:n*10,capture_sim_s:n*.2,sampled_at_iso:'2026-10-27T00:00:00Z',image_interval_s:.2,rgb_pixel_aligned:true,camera:{fx:343,fy:343},tof:[{value:.7,acquired:n*.2-.03,delivered:n*.2-.01,status:'ok'}],telemetry:{image:`images/run_img_${n}.png`,run_id:'run',frame_id:`run_${n}`,sim_time_s:n*.2,image_capture_sim_s:n*.2,tof_front_m:.7,sensor_age_s:.03,pwm_left:90}});
const prepare=(f,mode='4')=>c=>{const q=new DepthSnapshot(f.scene,{indexed:true}),camera=cameraForViewport(f.camera,640,480);return{dispose:()=>q.dispose(),sample:async()=>({...await samplePatchBatch(q,camera,grid,selection,{mode,simTime:c.capture_sim_s,budgetMs:Infinity}),id:c.source_frame_index,source_frame_index:c.source_frame_index,camera_world_matrix:camera.matrixWorld.toArray(),projection_matrix:camera.projectionMatrix.toArray()})};};

// A prepare() whose reading also carries an outline, like the real depth tool does.
const withOutline=(f,outline,extra={})=>{const base=prepare(f);return c=>{const p=base(c);return{dispose:p.dispose,sample:async()=>({...await p.sample(),...outline,...extra})};};};
const closed=[[0.2,0.3],[0.8,0.3],[0.8,1],[0.2,1],[0.2,0.3]];
const selection_outline={paths:[[[0.8,1],[0.8,0.3],[0.2,0.3],[0.2,1]]],by_region:[{region_id:7,paths:[[[0.8,1],[0.8,0.3],[0.2,0.3],[0.2,1]]]}],
 snap_paths:[[[0.8,1],[0.8,0.3],[0.2,0.3],[0.2,1],[0.2,1,1],[0.8,1,1]]],camera_edge_closure:{synthetic:true,segments:[[0.2,1,0.8,1]],edges:['bottom']}};
const table=text=>{const t=parseCSV(text);return t.rows.map(r=>Object.fromEntries(t.columns.map((k,i)=>[k,r[i]])));};

test('recording stores the outline as numbers and writes no snap picture',async()=>{
 const f=fixture(),rec=new ImageDepthRecorder({prepare:withOutline(f,{selection_outline,snap_options:{geometry:'selection'}})});
 await rec.capture(context(1));await rec.capture(context(2));
 const files=new Map(await rec.files());
 assert.ok(![...files.keys()].some(k=>k.startsWith('snaps/')),'no snap PNG or snap metadata in the recording');
 const frames=table(files.get('image_frames.csv'));assert.ok(frames.every(r=>r.snap_status==='disabled'&&r.snap_file===''),'snap columns kept (blank/disabled) so readers do not break');
 const rows=table(files.get('depth/image-outlines.csv'));assert.deepEqual(Object.keys(rows[0]),OUTLINE_COLUMNS);
 for(const image of ['run_img_1.png','run_img_2.png']){
  const mine=rows.filter(r=>r.image_name===image),orig=mine.filter(r=>r.layer==='original'),drawn=mine.filter(r=>r.layer==='drawn');
  assert.equal(orig.length,4);assert.ok(orig.every(r=>r.camera_edge_closure==='0'&&r.region_id==='7'));
  assert.equal(drawn.length,6);assert.equal(drawn.filter(r=>r.camera_edge_closure==='1').length,2);
  assert.deepEqual(drawn.map(r=>[+r.u,+r.v]),selection_outline.snap_paths[0].map(p=>[p[0],p[1]]),'coordinates survive the CSV exactly');
  assert.ok(mine.every(r=>r.image_width==='640'&&r.image_height==='480'));
 }
 assert.equal(JSON.parse(files.get('depth/image-outlines.format.json')).schema,'robolab-image-outlines-1');
});
test('original rows never carry closure points even when a closure exists',()=>{
 const rows=outlineRows({image:'i',image_name:'i',capture_id:'c',width:10,height:10},{selection_outline});
 assert.ok(rows.filter(r=>r[5]==='original').every(r=>r[10]===0));assert.equal(rows.filter(r=>r[5]==='drawn'&&r[10]===1).length,2);
});
test('a fully visible outline has identical original and drawn layers',()=>{
 const so={paths:[closed]},rows=outlineRows({image:'i',image_name:'i',capture_id:'c',width:10,height:10},{selection_outline:so});
 const o=rows.filter(r=>r[5]==='original').map(r=>[r[8],r[9]]),d=rows.filter(r=>r[5]==='drawn').map(r=>[r[8],r[9]]);assert.deepEqual(o,d);
});
test('surface geometry contours are exported too, only when that geometry is active',()=>{
 const sc={paths:[closed],snap_paths:[closed]},entry={image:'i',image_name:'i',capture_id:'c',width:10,height:10};
 assert.equal(outlineRows(entry,{snap_options:{geometry:'surface'},snap_contours:sc}).filter(r=>r[4]==='surface').length,10);
 assert.equal(outlineRows(entry,{snap_options:{geometry:'selection'},snap_contours:sc}).length,0,'selection geometry does not duplicate the contour');
});
test('no outline in the reading means no outline file and nothing else changes',async()=>{
 const f=fixture(),rec=new ImageDepthRecorder({prepare:prepare(f)});await rec.capture(context(1));
 const files=new Map(await rec.files());assert.ok(!files.has('depth/image-outlines.csv'));assert.ok(files.has('depth/image-patches.csv')&&files.has('image_frames.csv')&&files.has('depth/sync-report.json'));
});
test('the Snapshot button path can still draw a snap on demand',async()=>{
 const f=fixture(),rec=new ImageDepthRecorder({prepare:withOutline(f,{selection_outline}),snap:async()=>new Blob(['png'])});const e=await rec.capture(context(1));
 assert.ok(e.snap_blob);const files=new Map(await rec.files());assert.ok([...files.keys()].some(k=>k.startsWith('snaps/')));
});
test('sync report carries a per-stage timing log',async()=>{
 captureTiming.reset();captureTiming.mark('flip_rows',5);captureTiming.mark('flip_rows',9);
 const f=fixture(),rec=new ImageDepthRecorder({prepare:withOutline(f,{selection_outline})});await rec.capture(context(1));
 const rep=JSON.parse(new Map(await rec.files()).get('depth/sync-report.json'));
 assert.ok(rep.depth_stage_timing_ms.sample.count===1&&rep.depth_stage_timing_ms.csv_json.count===1&&rep.depth_stage_timing_ms.prepare.count===1);
 assert.equal(rep.image_capture_stage_timing_ms.flip_rows.count,2);assert.equal(rep.image_capture_stage_timing_ms.flip_rows.mean_ms,7);assert.equal(rep.outline_csv_images,1);
 captureTiming.reset();
});
test('capture timing keeps only the latest 300 samples',()=>{
 captureTiming.reset();for(let i=0;i<500;i++)captureTiming.mark('x',i);const s=captureTiming.summary().x;assert.equal(s.count,300);assert.equal(s.max_ms,499);captureTiming.reset();
});
