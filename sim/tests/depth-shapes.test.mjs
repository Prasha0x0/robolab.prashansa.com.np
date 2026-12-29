import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as S from '../src/depth-shape-editor.js';
import {insidePolygon} from '../src/depth-core.js';
import {regionPatchSelections,patchGrid} from '../src/depth-patch-core.js';

const near=(a,b,t)=>Math.abs(a-b)<=t;
const rectAnchors=()=>S.rectangleAnchors(.2,.2,.8,.7);

test('a rectangle outline flattens to exactly its four corners',()=>{
 const poly=S.anchorsToPolygon(rectAnchors());assert.equal(poly.length,4);assert.ok(near(S.polygonArea(poly),.3,1e-12));
});
test('a Bézier ellipse matches the analytic area and splitting an edge keeps the exact shape',()=>{
 const e=S.ellipseAnchors(.5,.5,.3,.2),exact=Math.PI*.3*.2;
 assert.ok(near(S.polygonArea(S.anchorsToPolygon(e,{tolerance:.0003})),exact,exact*.002));
 const before=S.polygonArea(S.anchorsToPolygon(e,{tolerance:.0002}));S.splitSegment(e,0,.37);
 assert.ok(near(S.polygonArea(S.anchorsToPolygon(e,{tolerance:.0002})),before,2e-4));assert.equal(e.length,5);
});
test('freehand strokes become few smooth anchors; sharp corners stay corners',()=>{
 const circle=[];for(let i=0;i<=200;i++){const t=i/200*2*Math.PI;circle.push([.5+.25*Math.cos(t)+.002*Math.sin(i*7),.5+.25*Math.sin(t)+.002*Math.cos(i*5)])}
 const a=S.fitStroke(circle);assert.ok(a.length>=8&&a.length<=48);assert.ok(a.every(p=>p.smooth));
 const built=S.buildRegionPolygon(a,{viewW:640,viewH:480});assert.ok(built.polygon&&near(S.polygonArea(built.polygon),Math.PI*.0625,.01));
 const V=[[.2,.2],[.8,.25],[.5,.8]],tri=[];for(let k=0;k<3;k++)for(let i=0;i<40;i++){const p=V[k],q=V[(k+1)%3];tri.push([p[0]+(q[0]-p[0])*i/40,p[1]+(q[1]-p[1])*i/40])}
 assert.ok(S.fitStroke(tri).filter(p=>!p.smooth).length>=3);
});
test('self-crossing, tiny and under-specified outlines are refused with a reason',()=>{
 const bow=S.rectangleAnchors(0,0,1,1).map((a,i)=>({...a,p:[[.1,.1],[.9,.9],[.9,.1],[.1,.9]][i]}));
 assert.match(S.buildRegionPolygon(bow,{viewW:640,viewH:480}).error,/crosses itself/);
 assert.match(S.buildRegionPolygon(S.rectangleAnchors(.5,.5,.5005,.5005),{viewW:640,viewH:480}).error,/too small/);
 assert.match(S.buildRegionPolygon(rectAnchors().slice(0,2),{viewW:640,viewH:480}).error,/three points/);
 assert.equal(S.isSimplePolygon([[0,0],[1,0],[1,1],[0,1]]),true);
});
test('output is always inside the image and capped in size, even for curves that bulge past the edge',()=>{
 const e=S.ellipseAnchors(.95,.5,.3,.3),b=S.buildRegionPolygon(e,{viewW:640,viewH:480});
 assert.ok(b.polygon.every(p=>p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1));
 const big=[];for(let i=0;i<300;i++){const t=i/300*2*Math.PI;big.push({p:[.5+.4*Math.cos(t),.5+.4*Math.sin(t)],i:null,o:null,smooth:false})}
 assert.ok(S.buildRegionPolygon(big,{viewW:640,viewH:480}).polygon.length<=S.MAX_POLYGON_POINTS);
});
test('curved outlines work with the existing sampler and patch grid',()=>{
 const poly=S.buildRegionPolygon(S.ellipseAnchors(.5,.5,.3,.2),{viewW:640,viewH:480}).polygon;
 assert.equal(insidePolygon(.5,.5,poly),true);assert.equal(insidePolygon(.5,.2,poly),false);assert.equal(insidePolygon(.79,.5,poly),true);assert.equal(insidePolygon(.82,.5,poly),false);
 const sel=regionPatchSelections(patchGrid(640,480),poly);assert.ok(sel.length>20&&sel.length<256,'only patches touched by the ellipse are eligible');
});
test('the interactive editor builds, edits and measures a curve outline',()=>{
 let measured=null,said='';const ed=S.createShapeEditor({onMeasure:p=>{measured=p},onStatus:t=>{said=t}});
 const r={left:0,top:0,width:640,height:480},ev=(x,y,extra={})=>({clientX:x*640,clientY:y*480,detail:1,altKey:false,...extra});
 ed.setMode('curve');
 for(const [x,y] of [[.2,.2],[.8,.2],[.8,.8]]){ed.handle('pointerdown',ev(x,y),r);ed.handle('pointerup',ev(x,y),r)}
 ed.handle('pointerdown',ev(.2,.8),r);ed.handle('pointermove',ev(.1,.9),r);ed.handle('pointerup',ev(.1,.9),r);   // drag = smooth anchor
 assert.equal(ed.count(),4);assert.equal(ed.anchors()[3].smooth,true);
 ed.handle('pointerdown',ev(.2,.2),r);assert.equal(ed.isClosed(),true,'clicking the first point closes the outline');ed.handle('pointerup',ev(.2,.2),r);
 // drag a corner, then undo
 const before=ed.anchors()[1].p.slice();ed.handle('pointerdown',ev(.8,.2),r);ed.handle('pointermove',ev(.9,.15),r);ed.handle('pointerup',ev(.9,.15),r);
 assert.ok(near(ed.anchors()[1].p[0],.9,1e-9));assert.equal(ed.undo(),true);assert.deepEqual(ed.anchors()[1].p,before);
 assert.equal(ed.measure(),true);assert.ok(measured.length>=4&&S.isSimplePolygon(measured));assert.ok(ed.state().measured);
 ed.key({key:'Escape'});assert.equal(ed.count(),0);
});
test('freehand drawing fits an editable outline on release and ignores accidental taps',()=>{
 let said='';const ed=S.createShapeEditor({onMeasure(){},onStatus:t=>{said=t}});ed.setMode('freehand');
 const r={left:0,top:0,width:640,height:480},ev=(x,y)=>({clientX:x*640,clientY:y*480,detail:1});
 ed.handle('pointerdown',ev(.5,.5),r);ed.handle('pointerup',ev(.5,.5),r);assert.equal(ed.count(),0);assert.match(said,/longer outline/);
 ed.handle('pointerdown',ev(.7,.5),r);for(let i=1;i<=60;i++){const t=i/60*2*Math.PI;ed.handle('pointermove',ev(.5+.2*Math.cos(t),.5+.2*Math.sin(t)),r)}ed.handle('pointerup',ev(.7,.5),r);
 assert.ok(ed.count()>=6&&ed.isClosed());assert.equal(ed.measure(),true);
});
test('the depth tool routes the new modes without changing the existing ones',async()=>{
 const tool=await fs.readFile(new URL('../src/depth-tool.js',import.meta.url),'utf8');
 for(const m of['rectangle','object','polygon','point','freehand','curve'])assert.ok(tool.includes(`value="${m}"`),m);
 assert.match(tool,/editorOn\(\)&&shapes\.key\(e\)/,'keys reach the editor for shapes AND for the precise part outline');assert.match(tool,/shapes\.reset\(\)/);
 assert.match(tool,/selection=\{kind:'region',polygon,viewport:measurementViewport,selection_key:key,mesh_hint:hint,hint_fresh:fresh\}/,'re-measuring the same outline replaces its region');assert.match(tool,/const key=shapes\.tag\(\)\|\|'outline_'\+shapes\.id\(\)/,'re-measuring the same outline replaces its region');
 assert.match(tool,/const isEditable=\(\)=>isShapeMode\(\)\|\|isPartMode\(\)/);assert.match(tool,/isPartMode=\(\)=>\$\('depthMode'\)\.value==='object'&&\$\('depthObjectScope'\)\.value==='precise'/);
 assert.match(tool,/value="precise"/,'precise is an option');assert.match(tool,/<option value="part">Whole clicked mesh/,'the old whole-mesh outline remains available');
});
