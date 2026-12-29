import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {LiveDepthQuery} from '../src/depth-core.js';
import {SampleDots} from '../src/sample-dots.js';
import {TrailRun} from '../src/trail-run.js';
import {ImageDepthRecorder} from '../src/image-depth-recording.js';
import {parseCSV} from '../src/lab-core.js';
import {dotHex,dotImageRows,DOT_IMAGE_COLUMNS,DOT_FORMAT} from '../src/dot-export.js';
// a wall 3 m ahead (labelled), a clicked dot in the middle of it, and a short trail on a floor; one colour counter shared like in the depth tool
function world(){
 const scene=new T.Scene(),wall=new T.Mesh(new T.BoxGeometry(8,8,.2),new T.MeshBasicMaterial());wall.position.z=-3;wall.userData.label='test wall';scene.add(wall);
 const floor=new T.Mesh(new T.BoxGeometry(20,.1,20),new T.MeshBasicMaterial());floor.position.y=-3.05;floor.userData.label='test floor';scene.add(floor);
 const camera=new T.PerspectiveCamera(90,1,.01,100);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
 const palette={n:0},q=new LiveDepthQuery(scene,{maxRange:20}),hit=q.point(camera,.5,.5),sample=new SampleDots({palette});
 Object.assign(sample.add(hit,q.meshes.find(m=>m.uuid===hit.mesh_id),{made_s:12.5}),{placed_range_m:hit.range_m,placed_z_depth_m:hit.z_depth_m});
 const trail=new TrailRun({palette});trail.start(.1);const surfaceAt=(x,z)=>q.ray(new T.Vector3(x,-2,z),new T.Vector3(0,-1,0),5);
 for(let i=0;i<=100;i++){const x=-.5+i*.01;trail.tick([{side:'left',x,z:-1.6},{side:'right',x,z:-1.4}],surfaceAt,20+i*.1)}
 trail.stop();return{scene,wall,floor,camera,sample,trail,q};
}
const entry={image:'images/img_0001.png',image_name:'img_0001.png',capture_id:'f1',frame_id:'f1',run_id:'run1',source_frame_index:42,capture_sim_s:3.25,width:640,height:480};
const at=(columns,row,name)=>row[columns.indexOf(name)];
const down=()=>{const c=new T.PerspectiveCamera(90,1,.01,100);c.position.set(0,0,-1.5);c.lookAt(0,-3,-1.5);c.updateMatrixWorld(true);return c};   // a camera looking down at the trail
test('a clicked dot and a trail dot never share a colour, and the colour becomes a hex code',()=>{
 assert.equal(dotHex('hsl(0 100% 50%)'),'#ff0000');assert.equal(dotHex('hsl(120 100% 50%)'),'#00ff00');assert.equal(dotHex('nonsense'),'');
 const w=world(),all=[...w.trail.dots.items,...w.sample.items];assert.equal(new Set(all.map(d=>d.colour)).size,all.length,'unique colours');assert.equal(new Set(all.map(d=>dotHex(d.colour))).size,all.length,'unique hex codes');
});
test('one row per dot per image: its place in that image, its depth, its surface and when it was placed (made_s)',()=>{
 const w=world(),C=DOT_IMAGE_COLUMNS,rows=dotImageRows(entry,w.camera,[{kind:'sample',dots:w.sample},{kind:'trail',dots:w.trail.dots}]);
 assert.ok(rows.every(r=>r.length===C.length),'every row has every column');const s=rows.find(r=>at(C,r,'dot_kind')==='sample');
 assert.equal(at(C,s,'image'),'images/img_0001.png');assert.equal(at(C,s,'capture_id'),'f1');assert.equal(at(C,s,'image_source_frame_index'),42);assert.equal(at(C,s,'image_capture_sim_s'),3.25);
 assert.equal(at(C,s,'state'),'visible');assert.ok(Math.abs(at(C,s,'u')-.5)<.01&&Math.abs(at(C,s,'v')-.5)<.01);assert.ok(Math.abs(at(C,s,'pixel_x')-320)<4&&Math.abs(at(C,s,'pixel_y')-240)<4);
 assert.ok(Math.abs(at(C,s,'range_m')-2.9)<.02&&Math.abs(at(C,s,'z_depth_m')-2.9)<.02);assert.equal(at(C,s,'surface'),'test wall');assert.equal(at(C,s,'mesh_id'),w.wall.uuid);
 assert.ok(Math.abs(at(C,s,'world_z_m')+2.9)<.02);assert.equal(at(C,s,'placed_sim_s'),12.5,'made_s is exported as placed_sim_s');assert.ok(Math.abs(at(C,s,'placed_range_m')-2.9)<.02);
 assert.ok(!rows.some(r=>at(C,r,'dot_kind')==='trail'),'the trail on the floor is outside this picture of the wall');
 const trail=dotImageRows(entry,down(),[{kind:'trail',dots:w.trail.dots}]);assert.ok(trail.length>=18&&trail.every(r=>r.length===C.length));
 assert.deepEqual([...new Set(trail.map(r=>at(C,r,'side')))].sort(),['left','right']);assert.equal(at(C,trail[0],'surface'),'test floor');assert.equal(at(C,trail[0],'placed_range_m'),'','trail dots have no camera depth at placement');assert.ok(at(C,trail[0],'placed_sim_s')>=20,'the trail dot time (made_s) is kept');
 const left=trail.filter(r=>at(C,r,'side')==='left').map(r=>at(C,r,'trail_seq'));assert.deepEqual(left,left.map((_,i)=>i+1));
});
test('the world position is the same whether the dots object caches it (worldOf) or not',()=>{
 const w=world(),plain={items:w.sample.items,project:(c,o)=>w.sample.project(c,o)},a=dotImageRows(entry,w.camera,[{kind:'sample',dots:w.sample}]),b=dotImageRows(entry,w.camera,[{kind:'sample',dots:plain}]);
 for(const c of ['world_x_m','world_y_m','world_z_m'])assert.ok(Math.abs(at(DOT_IMAGE_COLUMNS,a[0],c)-at(DOT_IMAGE_COLUMNS,b[0],c))<1e-6,c);
});
test('the "only" set limits which trail dots are listed (the trail panel\'s show only near)',()=>{
 const w=world(),C=DOT_IMAGE_COLUMNS,all=dotImageRows(entry,down(),[{kind:'trail',dots:w.trail.dots}]),keep=new Set(w.trail.dots.items.slice(0,6).map(d=>d.id));
 const some=dotImageRows(entry,down(),[{kind:'trail',dots:w.trail.dots,only:keep}]);assert.ok(some.length>0&&some.length<all.length);assert.ok(some.every(r=>keep.has(at(C,r,'dot_id'))));
});
test('state follows the depth range; dots outside the picture or on a removed object get no row',()=>{
 const w=world(),C=DOT_IMAGE_COLUMNS,rowsFor=inLimit=>dotImageRows(entry,w.camera,[{kind:'sample',dots:w.sample}],{inLimit});
 assert.equal(at(C,rowsFor()[0],'state'),'visible');assert.equal(at(C,rowsFor(r=>r<=1)[0],'state'),'out_of_range');
 w.camera.rotation.y=Math.PI;w.camera.updateMatrixWorld(true);assert.equal(rowsFor().length,0,'looking away');w.camera.rotation.y=0;w.camera.updateMatrixWorld(true);
 w.scene.remove(w.wall);assert.equal(rowsFor().length,0,'its object left the scene');
});
test('the dataset gets depth/image-dots.csv for every image, even with no outline region selected, and nothing without dots',async()=>{
 const w=world(),prepare=()=>({status:'no_region'}),sets=[{kind:'sample',dots:w.sample},{kind:'trail',dots:w.trail.dots}];
 const withDots=new ImageDepthRecorder({prepare,dots:e=>dotImageRows(e,w.camera,sets)});
 await withDots.capture({...entry,image:'images/a.png'});await withDots.capture({...entry,image:'images/b.png',frame_id:'f2',source_frame_index:43,capture_sim_s:3.5});
 const files=await withDots.files(),names=files.map(f=>f[0]);assert.ok(names.includes('depth/image-dots.csv'));assert.ok(names.includes('depth/image-dots.format.json'));
 const csv=parseCSV(files.find(f=>f[0]==='depth/image-dots.csv')[1].replace(/^\ufeff/,''));assert.deepEqual(csv.columns,DOT_IMAGE_COLUMNS);
 const col=n=>csv.columns.indexOf(n),per=n=>csv.rows.filter(r=>r[col('image')]===n).length;assert.ok(per('images/a.png')>=1);assert.equal(per('images/b.png'),per('images/a.png'));
 assert.ok(csv.rows.filter(r=>r[col('image')]==='images/b.png').every(r=>r[col('capture_id')]==='f2'&&Number(r[col('image_capture_sim_s')])===3.5),'rows are linked to their own image');
 assert.equal(JSON.parse(files.find(f=>f[0]==='depth/image-dots.format.json')[1]).schema,DOT_FORMAT.schema);
 const none=new ImageDepthRecorder({prepare,dots:()=>[]});await none.capture({...entry,image:'images/c.png'});assert.ok(!(await none.files()).some(f=>f[0].startsWith('depth/image-dots')),'no dots, no file');
 const plain=new ImageDepthRecorder({prepare});await plain.capture({...entry,image:'images/d.png'});assert.ok(!(await plain.files()).some(f=>f[0].startsWith('depth/image-dots')));
 const broken=new ImageDepthRecorder({prepare,dots:()=>{throw Error('boom')}});await assert.doesNotReject(broken.capture({...entry,image:'images/e.png'}),'a failing dot provider never breaks the capture');
});
test('the depth tool and the patch UI are wired to it: the dots reach the recorder through the robot camera, the existing visual/depth-dots.csv export is untouched',()=>{
 const tool=fs.readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8'),ui=fs.readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.match(tool,/dotRows:\(entry,cam\)=>buildDotRows\(entry,cam\)/);assert.match(tool,/dotImageRows\(entry,cam,\[\{kind:'sample',dots\},\{kind:'trail',dots:trailRun\.dots,only:trail\?nearTrail\(\):null\}\]/);
 assert.match(tool,/const dotPalette=\{n:0\},dots=new SampleDots\(\{palette:dotPalette\}\)/);assert.match(tool,/new TrailRun\(\{palette:dotPalette\}\)/,'one colour counter for clicked and trail dots');
 assert.equal(ui.split('dots:entry=>dotRows?dotRows(entry,captureCamera(entry.width,entry.height)):[]').length-1,2,'both recorders ask for dot rows');assert.equal(ui.split('cameraForViewport(camera,').length-1,1,'the robot camera is still used in one place only');
 // r62 adds the measured_* columns at the END of the dots CSV ("Measure only the nearest N dots"); every earlier column stays first, in the same order
 assert.ok(tool.includes("rows=['kind,id,side,order,colour,x_m,y_m,z_m,surface,state,range_m,z_depth_m,made_time_s,export_time_s,measured_range_m,measured_z_depth_m,measured_time_s,measured_state']"),'the existing dots CSV columns are unchanged, measured_* only added at the end');
});
