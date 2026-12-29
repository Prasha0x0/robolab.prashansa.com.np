import test from 'node:test';
import assert from 'node:assert/strict';
import {patchGrid,patchPositions,samplePatchBatch,LATTICE_ORDER,PATCH_LATTICE} from '../src/depth-patch-core.js';
// V15.10.22 r45: dots in a patch come from one fixed 9 x 9 lattice in one coarse-to-fine order, so every count's dots
// line up with the dots of the other counts, and regions that share a patch share its rays.
const g=patchGrid(896,896),cell=g.cells[100],full={id:101,full:true,rects:[]},key=p=>p.u.toFixed(9)+','+p.v.toFixed(9);
// r72: the default layout is now the uniform grid; these tests describe the 9 x 9 lattice / random layout, so they ask for it
const at=(m,sel=full)=>pp(cell,sel,String(m),0,'random'),pp=(c,s,m,min=0)=>patchPositions(c,s,m,min,'random');
test('the order covers the whole 9 x 9 lattice once, centre first, then the 3 x 3 grid',()=>{
 assert.equal(LATTICE_ORDER.length,PATCH_LATTICE*PATCH_LATTICE);assert.equal(new Set(LATTICE_ORDER.map(p=>p.key)).size,81);
 assert.deepEqual([LATTICE_ORDER[0].x,LATTICE_ORDER[0].y],[4,4]);
 assert.deepEqual(new Set(LATTICE_ORDER.slice(0,9).map(p=>p.x+','+p.y)),new Set(['1,1','4,1','7,1','1,4','4,4','7,4','1,7','4,7','7,7']));
});
test('a larger count keeps every dot of a smaller count in the same place',()=>{
 for(let m=1;m<64;m++){const small=new Set(at(m).map(key)),big=new Set(at(m+1).map(key));assert.equal(small.size,m);assert.equal(big.size,m+1);for(const k of small)assert.ok(big.has(k),`count ${m} dot missing at ${m+1}`)}
});
test('r47: each patch has its own fixed random order of places, the same every time',async()=>{
 const {patchOrder}=await import('../src/depth-patch-core.js');
 const o=patchOrder(101).map(p=>p.key),again=patchOrder(101).map(p=>p.key),other=patchOrder(102).map(p=>p.key);
 assert.equal(new Set(o).size,81);assert.deepEqual(o,again,'same order every time');assert.notDeepEqual(o.slice(0,10),other.slice(0,10),'neighbouring patches differ');
 assert.notDeepEqual(o.slice(0,9).sort((a,b)=>a-b),[10,13,16,37,40,43,64,67,70],'not the old 3 x 3 grid any more');
 const ten=at(10);assert.equal(ten.length,10);assert.deepEqual(ten.map(p=>p.dot),[0,1,2,3,4,5,6,7,8,9],'each dot has its colour rank');
});
test('a partly covered patch keeps those of its first dots that lie inside, at least one, on the same lattice',()=>{
 const [x0,y0,x1,y1]=cell.bounds,half={id:101,full:false,rects:[[x0,y0,(x0+x1)/2,y1]]},all=new Set(at(81).map(key));
 for(const m of[1,4,10,16,25]){const full10=at(m).map(key),ps=at(m,half);assert.ok(ps.length>=1);for(const p of ps){assert.ok(all.has(key(p)));assert.ok(p.u<=(x0+x1)/2)}
  const inside=full10.filter(k=>+k.split(',')[0]<=(x0+x1)/2);if(inside.length)assert.deepEqual(ps.map(key),inside,'exactly the full patch dots that are inside')}
 const tiny={id:101,full:false,rects:[[x0,y0,x0+(x1-x0)*.12,y0+(y1-y0)*.12]]};assert.equal(at(10,tiny).length,1,'a sliver still gets one dot');
 const lo=new Set(at(9,half).map(key));for(const k of lo)assert.ok(new Set(at(16,half).map(key)).has(k),'nested inside a part too');
});
test('regions that share a patch cast its rays once (one frozen scene and camera)',async()=>{
 let cast=0;const query={point(_c,u,v){cast++;return{u,v,mesh_id:'m',surface:'S',range_m:2,z_depth_m:2,world_xyz_m:[0,0,-2]}}};
 const rays=new Map(),opts={mode:'16',rays,yieldFrame:async()=>{},layout:'random'};
 const a=await samplePatchBatch(query,{},g,[full],opts);const first=cast;
 const b=await samplePatchBatch(query,{},g,[full],opts);
 assert.equal(first,16);assert.equal(cast,16,'the second region reuses all 16 rays');assert.equal(b.reused_samples,16);assert.equal(b.valid_samples,16);assert.equal(a.attempted_samples,16);
 const c=await samplePatchBatch(query,{},g,[full],{...opts,mode:'25'});assert.equal(cast,25,'a denser region casts only the 9 new dots');assert.equal(c.reused_samples,16);
});
test('r46: the Depth panel can show the measured sample dots (on by default, saved like the other options)',async()=>{
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.ok(u.includes('<input id="patchShowDots" type="checkbox">Sample dots'));assert.match(u,/showValues:true,showDots:true,/);
 assert.equal((u.match(/\['patchShowDots','showDots'\]/g)||[]).length,2,'loaded and saved');
 assert.match(u,/if\(settings\.showDots&&liveBatch\?\.samples\?\.length&&liveBatch\.camera_world_matrix\?\.every/,'only drawn when the camera matches the measurement');
});
test('r47: the sample CSV ends with the dot rank column',async()=>{const {patchSamplesCSV}=await import('../src/depth-patch-core.js');
 const csv=patchSamplesCSV({id:1,sim_time_s:0,viewport_px:[896,896],samples:[{patch_id:5,dot:3,u:.5,v:.5,range_m:1,z_depth_m:1,mesh_id:'m',surface:'S',world_xyz_m:[0,0,0]}]}).split('\n');
 assert.ok(csv[0].endsWith(',dot'));assert.ok(csv[1].endsWith(',3'))});
test('r48: each dot shows its distance (labels option, and a box for the dot under the pointer)',async()=>{
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.ok(u.includes('<input id="patchDotLabels" type="checkbox">Dot distances'));assert.match(u,/showDots:true,dotLabels:false,/);
 assert.equal((u.match(/\['patchDotLabels','dotLabels'\]/g)||[]).length,2,'loaded and saved');
 assert.match(u,/const dist=s=>format\(statKey\(\)==='range'\?s\.range_m:s\.z_depth_m\)/,'labels use the panel metric and units');
 assert.match(u,/'Range '\+format\(s\.range_m\)\+' · Z '\+format\(s\.z_depth_m\)/,'the hover box shows both');
});
test('r65: a % mode keeps that share of the places inside the region (rounded up, at least 1), nested, and accepted by the sampler',async()=>{
 const {patchPercent}=await import('../src/depth-patch-core.js');
 assert.equal(patchPercent('p50'),50);assert.equal(patchPercent('50'),0);assert.equal(patchPercent('p0'),0);assert.equal(patchPercent('p101'),0);
 assert.equal(at('p100').length,81);assert.equal(at('p50').length,41);assert.equal(at('p5').length,5);
 const [x0,y0,x1,y1]=cell.bounds,strip={id:101,full:false,rects:[[x0,y0,x0+(x1-x0)*.25,y1]]};   // a strip a quarter of the patch wide
 const inside=at('p100',strip).length;assert.ok(inside>=18&&inside<=27,'about a quarter of the 81 places: '+inside);
 assert.equal(at('p50',strip).length,Math.ceil(inside/2),'half of the places on the strip, not half of 81');
 for(const[a,b]of[['p10','p25'],['p25','p50'],['p50','p100']]){const small=new Set(at(a,strip).map(key)),big=new Set(at(b,strip).map(key));for(const k of small)assert.ok(big.has(k),a+' dot kept at '+b)}
 const tiny={id:101,full:false,rects:[[x0,y0,x0+(x1-x0)*.12,y0+(y1-y0)*.12]]};assert.equal(at('p5',tiny).length,1,'at least one dot');
 const query={point(_c,u,v){return{u,v,mesh_id:'m',surface:'S',range_m:1,z_depth_m:1,world_xyz_m:[0,0,0]}}};
 const b=await samplePatchBatch(query,{},g,[full],{mode:'p25',yieldFrame:async()=>{},layout:'random'});assert.equal(b.valid_samples,Math.ceil(.25*81));assert.equal(b.attempted_samples,81,'every place is checked to count the object');
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.ok(u.includes('<input id="patchPctOn" type="checkbox"> Keep <input id="patchPct" type="number" min="1" max="100"'),'r71: a tick box and a typed %');
 assert.match(u,/settings\.mode=\$\('patchPctOn'\)\.checked\?'p'\+pct:\$\('patchAdaptive'\)\.checked\?'adaptive':String\(count\);/,'a ticked % replaces the count');
 assert.match(u,/\$\('patchPctOn'\)\.checked=!!pc;\$\('patchPct'\)\.value=pc\?pc\[1\]:\(settings\.pctValue\|\|50\);/,'restored after a reload');
});
test('r66: a saved % mode survives a reload (the settings check accepts p1 … p100)',async()=>{
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.ok(u.includes("settings.mode!=='adaptive'&&!/^p(100|[1-9]\\d?)$/.test(settings.mode)&&"));
 const ok=m=>/^p(100|[1-9]\d?)$/.test(m);assert.ok(ok('p5')&&ok('p50')&&ok('p100'));assert.ok(!ok('p0')&&!ok('p101')&&!ok('p05'));
});
test('r67: Keep % is per object per patch: each object keeps that share of ITS places in the patch',async()=>{
 const [x0,,x1]=cell.bounds,mid=x0+(x1-x0)*.3;let cast=0;
 // a patch shared by two objects: A on the left 30 %, B on the rest
 const query={point(_c,u,v){cast++;const id=u<mid?'A':'B';return{u,v,mesh_id:id,surface:id,range_m:1,z_depth_m:1,world_xyz_m:[0,0,0]}}};
 const all=at('p100'),nA=all.filter(p=>p.u<mid).length,nB=81-nA;
 const b=await samplePatchBatch(query,{},g,[full],{mode:'p50',yieldFrame:async()=>{},layout:'random'});
 const kept=id=>b.samples.filter(s=>s.mesh_id===id).length;
 assert.equal(kept('A'),Math.ceil(nA/2));assert.equal(kept('B'),Math.ceil(nB/2));assert.equal(cast,81,'each place cast once');
 assert.deepEqual(b.patches[0].object_places,{A:nA,B:nB});assert.equal(b.patches[0].keep_percent,50);
 // only the selected object counts: with a target, B's places are neither kept nor counted
 const t=await samplePatchBatch(query,{},g,[full],{mode:'p50',targetMeshIds:['A'],yieldFrame:async()=>{},layout:'random'});
 assert.equal(t.valid_samples,Math.ceil(nA/2));assert.deepEqual(t.patches[0].object_places,{A:nA});
 // nested: a higher % keeps every dot of a lower one
 const k=async m=>new Set((await samplePatchBatch(query,{},g,[full],{mode:m,yieldFrame:async()=>{},layout:'random'})).samples.map(s=>s.u.toFixed(9)+','+s.v.toFixed(9)));
 const lo=await k('p20'),hi=await k('p60');for(const x of lo)assert.ok(hi.has(x));
 // a tiny object with one place still keeps it
 const one={point(_c,u,v){return{u,v,mesh_id:u<x0+(x1-x0)/9?'T':'B',surface:'S',range_m:1,z_depth_m:1,world_xyz_m:[0,0,0]}}};
 const o=await samplePatchBatch(one,{},g,[full],{mode:'p5',yieldFrame:async()=>{},layout:'random'});assert.ok(o.samples.filter(s=>s.mesh_id==='T').length>=1);
});
test('r70: Minimum dots per patch tops a partly covered patch up to M dots on the region (count mode), fixed, never above a full patch',async()=>{
 const {patchMinimum,patchFullCount}=await import('../src/depth-patch-core.js');
 const [x0,y0,x1,y1]=cell.bounds,sliver={id:101,full:false,rects:[[x0,y0,x0+(x1-x0)*.08,y1]]},half={id:101,full:false,rects:[[x0,y0,(x0+x1)/2,y1]]};
 const own=pp(cell,sliver,'10');assert.ok(own.length<4,'without a minimum the sliver gets only a few ('+own.length+')');
 const topped=pp(cell,sliver,'10',6);assert.equal(topped.length,6,'topped up to 6');for(const p of topped)assert.ok(p.u<=x0+(x1-x0)*.08+1e-12,'all on the region');
 assert.deepEqual(topped.slice(0,own.length).map(key),own.map(key),'its own dots stay first');assert.deepEqual(pp(cell,sliver,'10',6).map(key),topped.map(key),'the same places every time');
 assert.deepEqual(pp(cell,full,'10',6).map(key),at(10).map(key),'a full patch is unchanged');
 const h=pp(cell,half,'10',4);assert.ok(h.length>=4);assert.equal(pp(cell,sliver,'4',16).length,4,'never more than a full patch gets (4)');
 assert.equal(patchMinimum('10',16),10);assert.equal(patchMinimum('p50',16),16);assert.equal(patchFullCount('p50'),41);assert.equal(patchMinimum('10',0),0);
 const query={point(_c,u,v){return{u,v,mesh_id:'m',surface:'S',range_m:1,z_depth_m:1,world_xyz_m:[0,0,0]}}};
 const b=await samplePatchBatch(query,{},g,[sliver],{mode:'10',minDots:6,yieldFrame:async()=>{},layout:'random'});assert.equal(b.valid_samples,6);assert.equal(b.patches[0].minimum_dots,6);
 const off=await samplePatchBatch(query,{},g,[sliver],{mode:'10',yieldFrame:async()=>{},layout:'random'});assert.equal(off.valid_samples,own.length,'minimum Off: as before');
});
test('r70: in % mode each object in a patch keeps its share, topped up to the minimum',async()=>{
 const [x0,,x1]=cell.bounds,edge=x0+(x1-x0)*.1;
 const query={point(_c,u,v){const id=u<edge?'A':'B';return{u,v,mesh_id:id,surface:id,range_m:1,z_depth_m:1,world_xyz_m:[0,0,0]}}};   // A: a thin 10 % strip
 const nA=at('p100').filter(p=>p.u<edge).length;
 const plain=await samplePatchBatch(query,{},g,[full],{mode:'p20',yieldFrame:async()=>{},layout:'random'}),kA=plain.samples.filter(s=>s.mesh_id==='A').length;assert.equal(kA,Math.max(1,Math.ceil(.2*nA)));
 const m=await samplePatchBatch(query,{},g,[full],{mode:'p20',minDots:8,yieldFrame:async()=>{},layout:'random'});
 assert.equal(m.samples.filter(s=>s.mesh_id==='A').length,8,'A topped up to 8');assert.equal(m.samples.filter(s=>s.mesh_id==='B').length,Math.ceil(.2*(81-nA)),'B already had more: unchanged');
 for(const s of m.samples.filter(s=>s.mesh_id==='A'))assert.ok(s.u<edge);
});
test('r70: the panel has the minimum box (default 4), saved, checked on load and sent to both samplers; the % stays optional (Off by default)',async()=>{
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8'),c=readFileSync(new URL('../src/depth-region-capture.js',import.meta.url),'utf8');
 assert.ok(u.includes('<input id="patchMinOn" type="checkbox"> Minimum <input id="patchMinDots" type="number" min="1" max="81"'));assert.match(u,/defaults=\{mode:'10',minDots:4,/);
 assert.equal((u.match(/mode,minDots:settings\.minDots,/g)||[]).length,2,'live view and recording');assert.match(c,/cancelled,onProgress,probes,rays,minDots,layout\}\)/);
 assert.ok(u.includes('<input id="patchPctOn" type="checkbox"> Keep')&&/defaults=\{mode:'10',/.test(u),'the % is optional: a tick box, off by default (the default mode is a count)');
});
test('r71: the dot settings are typed numbers with on/off tick boxes, clamped to their ranges',async()=>{
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.ok(u.includes('<label>Samples per patch<input id="patchSamples" type="number" min="1" max="64"'),'the count is typed, no 64-item list');
 assert.ok(u.includes('<input id="patchAdaptive" type="checkbox"> Adaptive · 9–25'),'adaptive kept as a tick box');
 assert.ok(!/<select id="patch(Samples|Pct|MinDots)"/.test(u),'no long lists left');
 assert.match(u,/const count=clampInt\(\$\('patchSamples'\)\.value,1,64,10\),pct=clampInt\(\$\('patchPct'\)\.value,1,100,50\),min=clampInt\(\$\('patchMinDots'\)\.value,1,81,4\);/);
 assert.match(u,/settings\.minDots=\$\('patchMinOn'\)\.checked\?min:0;/,'the minimum is on only while ticked');
 const clampInt=(v,lo,hi,d)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):d};
 assert.equal(clampInt('200',1,64,10),64);assert.equal(clampInt('0',1,64,10),1);assert.equal(clampInt('abc',1,64,10),10);assert.equal(clampInt('12.6',1,64,10),13);
});
test('r72: the dots are uniform per patch by default: an even grid for any count, the same in every patch; random is a tick box',async()=>{
 const {gridPlaces,patchTarget}=await import('../src/depth-patch-core.js').then(m=>({...m,patchTarget:m.patchFullCount}));
 const xy=n=>gridPlaces(n).map(p=>[+p.fx.toFixed(4),+p.fy.toFixed(4)]);
 assert.deepEqual(xy(1),[[.5,.5]],'1 dot: the centre');
 assert.deepEqual(xy(4),[[.25,.25],[.75,.25],[.25,.75],[.75,.75]],'4: a 2 x 2 grid');
 assert.equal(new Set(xy(9).map(p=>p[0])).size,3);assert.equal(new Set(xy(9).map(p=>p[1])).size,3,'9: 3 x 3');
 assert.equal(new Set(xy(16).map(p=>p[0])).size,4);assert.equal(new Set(xy(16).map(p=>p[1])).size,4,'16: 4 x 4');
 const ten=xy(10);assert.equal(ten.length,10);assert.deepEqual(ten.slice(8),[[.375,.8333],[.625,.8333]],'10: 4 + 4 + 2, the short row centred');
 // even: in an n x n grid every dot is exactly one cell from its neighbours
 for(const n of[4,9,16,25,36,49,64]){const g=xy(n),k=Math.sqrt(n);let m=Infinity;for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)m=Math.min(m,Math.hypot(g[i][0]-g[j][0],g[i][1]-g[j][1]));assert.ok(Math.abs(m-1/k)<2e-4,n+' dots: spacing '+m)}
 const c=g.cells[100],c2=g.cells[7],f1={id:101,full:true,rects:[]},f2={id:8,full:true,rects:[]},rel=(cc,ps)=>ps.map(p=>[((p.u-cc.bounds[0])/(cc.bounds[2]-cc.bounds[0])).toFixed(4),((p.v-cc.bounds[1])/(cc.bounds[3]-cc.bounds[1])).toFixed(4)].join());
 assert.deepEqual(rel(c,patchPositions(c,f1,'16')),rel(c2,patchPositions(c2,f2,'16')),'the same pattern in every patch');
 const [x0,y0,x1,y1]=c.bounds,half={id:101,full:false,rects:[[x0,y0,(x0+x1)/2,y1]]};assert.equal(patchPositions(c,half,'16').length,8,'half a patch: the 8 grid dots on it');
 assert.equal(patchPositions(c,{id:101,full:false,rects:[[x0,y0,x0+(x1-x0)*.08,y1]]},'16',6).length,6,'a sliver topped up to the minimum');
 assert.equal(patchPositions(c,f1,'p50').length,41,'a % in the uniform layout: a grid of that % of 81');
 const query={point(_c,u,v){return{u,v,mesh_id:'m',surface:'S',range_m:1,z_depth_m:1,world_xyz_m:[0,0,0]}}};
 const b=await samplePatchBatch(query,{},g,[f1],{mode:'p50',yieldFrame:async()=>{}});assert.equal(b.valid_samples,41);assert.equal(b.attempted_samples,41,'no extra rays to find the objects');assert.equal(b.dot_layout,'uniform');
 const {readFileSync}=await import('node:fs');const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.ok(u.includes('<input id="patchRandom" type="checkbox"> Scatter dots randomly in each patch (unticked = uniform)'));assert.match(u,/defaults=\{mode:'10',minDots:4,layout:'uniform',/);
 assert.equal((u.match(/mode,minDots:settings\.minDots,layout:settings\.layout,/g)||[]).length,2,'live view and recording');
});
test('r72: adaptive in the uniform layout checks an even 3 x 3 first (the 9 it may stop at cover the whole patch)',()=>{
 const ps=patchPositions(cell,full,'adaptive'),first=ps.slice(0,9),[x0,y0,x1,y1]=cell.bounds;assert.equal(ps.length,25);
 const fx=new Set(first.map(p=>((p.u-x0)/(x1-x0)).toFixed(3))),fy=new Set(first.map(p=>((p.v-y0)/(y1-y0)).toFixed(3)));
 assert.deepEqual([...fx].sort(),['0.100','0.500','0.900']);assert.deepEqual([...fy].sort(),['0.100','0.500','0.900']);
});
