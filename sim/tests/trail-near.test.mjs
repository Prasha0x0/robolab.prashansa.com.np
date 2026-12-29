import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Trail run: "Show only dots within N cm of the front wheels" (0 = the whole track). Dots are kept; only drawing is limited.
const src=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
test('the box is in the Trail run panel, 0 by default, remembered in the browser',()=>{
 assert.ok(src.includes('Show only dots within <input id="depthTrailNear" type="number" min="0" max="2000" step="1" value="0"'));
 assert.match(src,/localStorage\.setItem\('robolab\.trail\.near',String\(v\)\)/);assert.match(src,/localStorage\.getItem\('robolab\.trail\.near'\)/);
});
test('a trail dot is drawn only within N cm (floor distance) of the nearer front-wheel contact',()=>{
 // r61: one function gives the near set to both the drawing and the occlusion test, from the kept world points
 assert.match(src,/function nearTrail\(\)\{const near=Math\.max\(0,Number\(\$\('depthTrailNear'\)\?\.value\)\|\|0\)\/100;if\(!\(near>0\)\)return null;/);
 assert.match(src,/const w=trailRun\.dots\.worldOf\(d\);if\(!w\)continue;for\(const c of wheels\)if\(Math\.hypot\(w\[0\]-c\.x,w\[2\]-c\.z\)<=lim\)\{keep\.add\(d\.id\);break\}/);
 assert.match(src,/list\.project\(cam,\{inLimit:dotLimit,only:keep\}\)\)\{if\(d\.state!=='visible'\)continue;/);
 // the rule
 const wheels=[{x:0,z:.125},{x:0,z:-.125}],near=.1,shown=p=>wheels.some(c=>Math.hypot(p.x-c.x,p.z-c.z)<=near+1e-9);
 assert.equal(shown({x:.1,z:.125}),true,'10 cm ahead of a wheel');assert.equal(shown({x:.11,z:.125}),false);assert.equal(shown({x:-.05,z:-.125}),true,'behind counts too');
});
test('clicked dots and trail dots show their depth (panel metric and units) and a Range · Z box on hover',()=>{
 assert.ok(src.includes('<input id="depthDotDepths" type="checkbox" checked> Show each dot'),'on by default');
 assert.match(src,/const z=\$\('depthMetric'\)\.value==='z_depth_m',val=d=>format\(z\?d\.z_m:d\.range_m\)/);
 assert.match(src,/lines=\[m\?'Range '\+format\(d\.range_m\)\+' · Z '\+format\(d\.z_m\):'Not measured yet/);
 assert.match(src,/painted\.push\(\[x,y,d,outer,!measured\|\|measured\.has\(d\.id\)\]\)/,'only dots that are actually drawn get a depth');
});
test('Export dots CSV: clicked dots, trail dots and the trail path, also saved in the dataset as visual/depth-dots.csv',()=>{
 assert.ok(src.includes('<button type="button" id="depthDotsExport"'),'button');
 assert.ok(src.includes("rows=['kind,id,side,order,colour,x_m,y_m,z_m,surface,state,range_m,z_depth_m,made_time_s,export_time_s,measured_range_m,measured_z_depth_m,measured_time_s,measured_state']"),'columns');
 assert.match(src,/add\('clicked',dots,[^;]*;add\('trail',trailRun\.dots,/);assert.match(src,/trailRun\.path\.forEach\(\(p,i\)=>rows\.push\(\['trail_path'/);
 assert.match(src,/recordingFiles:async\(\)=>\[\.\.\.\(\(await patches\.recordingFiles\(\)\)\|\|\[\]\),\.\.\.\(hasDots\(\)\?\[\['visual\/depth-dots\.csv',dotsCSV\(\)\]\]:\[\]\)\]/,'awaited, and only when there are dots');
 assert.match(src,/a\.download='robolab-depth-dots\.csv'/);
});
test('r60: each dot keeps the time it was made',async()=>{
 const {TrailRun}=await import('../src/trail-run.js');const r=new TrailRun();r.start(.05);const mesh={updateWorldMatrix(){},matrixWorld:{clone(){return{invert(){return{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}}}}}};
 const at=(x,z)=>({point:[x,0,z],mesh});
 for(let k=0;k<=4;k++)r.tick([{side:'left',x:0,z:k*.051},{side:'right',x:.2,z:k*.051}],at,10+k);
 const t=r.dots.items.filter(d=>d.side==='left').map(d=>d.made_s);assert.deepEqual(t,[10,11,12,13,14]);assert.deepEqual(r.path.map(p=>p.t),[10,11,12,13,14]);
 assert.match(src,/dots\.add\(hit,q\.meshes\.find\(m=>m\.uuid===hit\.mesh_id\),\{made_s:clock\(\)\}\)/);assert.match(src,/trailRun\.tick\(trail\.contacts\(\),trailSurface,clock\(\)\)/);
});
test('r62: measure only the nearest N trail dots ahead (on, 2, by default); the others are kept and measured when the robot comes near',()=>{
 assert.ok(src.includes('<input id="depthTrailMeasure" type="checkbox" checked> Measure only the nearest <input id="depthTrailMeasureN" type="number" min="1" max="50" step="1" value="2"'));
 assert.match(src,/filter\(p=>p\.state==='visible'\|\|p\.state==='occluded'\)\.sort\(\(a,b\)=>a\.range_m-b\.range_m\);return new Set\(ahead\.slice\(0,n\)/,'the nearest in front of the camera');
 assert.match(src,/trailRun\.dots\.refresh\(c,q,\{inLimit:dotLimit,maxTests:n,only:measuredIds\}\)/,'only those are ray-tested');
 assert.match(src,/d\.measured=\{range_m:p\.range_m,z_m:p\.z_m,t,state:p\.state\}/,'their reading is kept on the dot');
 assert.match(src,/for\(const\[x,y,d,o,m\]of painted\)\{if\(!m\)continue;/,'only measured dots get a depth label');
 assert.match(src,/localStorage\.setItem\('robolab\.trail\.measure'/);
});
