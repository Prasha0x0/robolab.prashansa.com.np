import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LiveDepthQuery} from '../src/depth-core.js';
import {TrailRun} from '../src/trail-run.js';
const src=fs.readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
const a=src.indexOf("const trailRun=new TrailRun({palette:dotPalette});"),b=src.indexOf(" // V15.10.22 r43: the editable outline");
const h0=src.indexOf("if(trail){$('depthTrailBox').hidden=false;"),end="$('depthTrailMeasure').onchange=$('depthTrailMeasureN').onchange=saveMeasure;\n }",h1=src.indexOf(end,h0)+end.length;
assert(a>0&&b>a&&h0>0&&h1>h0);
const body=src.slice(a,b)+"\n"+src.slice(h0,h1)+";return{trailRun,trailTick,syncTrailUi,state:()=>({replaying,replayNote})}";
const scene=new T.Scene(),floor=new T.Mesh(new T.BoxGeometry(30,.1,30),new T.MeshBasicMaterial());floor.position.y=-.05;scene.add(floor);
const robot=new T.Mesh(new T.BoxGeometry(.3,.1,.2),new T.MeshBasicMaterial());scene.add(robot);scene.updateMatrixWorld(true);
const ui={},el=id=>ui[id]??(ui[id]={textContent:'',disabled:false,hidden:true,checked:true,value:'0.1'});
['depthTrailBox','depthTrailStep','depthTrailShow','depthTrailRec','depthTrailPlay','depthTrailClear','depthTrailInfo','depthResult'].forEach(el);ui.depthTrailRec.textContent='● Start trail run';
let rx=0,rz=0,yaw=0,t=0,done=false,played=null,boom=false;
const trail={contacts:()=>{if(boom)throw Error('sensor lost');const hx=Math.cos(yaw),hz=-Math.sin(yaw),sx=Math.sin(yaw),sz=Math.cos(yaw);return[['left',.1],['right',-.1]].map(([side,b])=>({side,x:rx+hx*.1+sx*b,z:rz+hz*.1+sz*b}))},y:()=>0,
 play:pts=>{played=pts;t=0;done=false;return true},progress:()=>({t,done})};
const env={$:el,trail,THREE:T,TrailRun,dotPalette:{n:0},createQuery:()=>new LiveDepthQuery(scene,{exclude:[robot],maxRange:1}),refreshDots:()=>{},draw:()=>{},clock:()=>t};
const names=Object.keys(env),app=new Function(...names,body)(...names.map(k=>env[k]));
const frame=()=>app.trailTick();
// The depth panel's Trail run, driven the way the app drives it: the real panel code, a real scene, a mock robot and a mock route follower.
test('trail run: start, drive, stop, replay, finish, clear, and a failing sensor never breaks the frame loop',()=>{
assert.equal(ui.depthTrailBox.hidden,false);assert.equal(ui.depthTrailRec.textContent,'● Start trail run');assert.equal(ui.depthTrailPlay.disabled,true);
for(let i=0;i<20;i++){rx+=.01;frame()}assert.equal(app.trailRun.dots.count(),0,'nothing before Start');
ui.depthTrailStep.value='0.1';ui.depthTrailRec.onclick();assert.equal(app.trailRun.state,'recording');assert.match(ui.depthResult.textContent,/Trail run started/);
const startX=rx+.01+.1;                                   // front axle centre at the first recorded frame
for(let i=0;i<200;i++){rx+=.01;frame()}const endX=rx+.1;
assert.ok(app.trailRun.dots.count()>=38&&app.trailRun.dots.count()<=42,'dots '+app.trailRun.dots.count());
assert.ok(app.trailRun.dots.items.every(d=>d.mesh===floor),'dots are on the floor, not on the robot');
app.syncTrailUi();assert.match(ui.depthTrailInfo.textContent,/Recording · \d+ dots · 2\.0 m/);assert.equal(ui.depthTrailRec.textContent,'■ Stop trail run');assert.equal(ui.depthTrailPlay.disabled,true,'no replay while recording');
ui.depthTrailRec.onclick();assert.equal(app.trailRun.state,'ready');assert.match(ui.depthResult.textContent,/Trail recorded/);assert.equal(ui.depthTrailPlay.disabled,false);assert.equal(ui.depthTrailClear.disabled,false);
assert.match(ui.depthTrailInfo.textContent,/Trail ready · \d+ dots · 2\.0 m/);
const n=app.trailRun.dots.count();for(let i=0;i<50;i++){rx+=.01;frame()}assert.equal(app.trailRun.dots.count(),n,'nothing is recorded after Stop');
ui.depthTrailPlay.onclick();assert.ok(Array.isArray(played)&&played.length>=15,'route points '+played?.length);
assert.ok(Math.hypot(played[0].x-startX,played[0].z)<.02,'route starts where the trail started: '+played[0].x+' vs '+startX);assert.ok(Math.abs(played.at(-1).x-endX)<.02,'and ends where it ended: '+played.at(-1).x+' vs '+endX);
assert.equal(app.state().replaying,true);assert.equal(ui.depthTrailPlay.disabled,true);assert.equal(ui.depthTrailRec.disabled,true);
t=.4;frame();app.syncTrailUi();assert.match(ui.depthTrailInfo.textContent,/Replaying 40%/);
t=1;done=true;frame();assert.equal(app.state().replaying,false);assert.match(ui.depthTrailInfo.textContent,/Replay finished/);assert.equal(ui.depthTrailPlay.disabled,false);
ui.depthTrailRec.onclick();boom=true;assert.doesNotThrow(frame);assert.notEqual(app.trailRun.state,'recording','a failing sensor stops the recording');boom=false;
ui.depthTrailClear.onclick();assert.equal(app.trailRun.dots.count(),0);
});
