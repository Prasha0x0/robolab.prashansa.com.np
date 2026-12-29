import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LiveDepthQuery} from '../src/depth-core.js';
import {TrailRun} from '../src/trail-run.js';
import {wireRecordingControls} from '../src/recording-controls.js';
// Pressing "Replay trail" also starts the recording, the same way the Record button does.
const tool=fs.readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8'),track=fs.readFileSync(new URL('../src/track.js',import.meta.url),'utf8');
const a=tool.indexOf("const trailRun=new TrailRun({palette:dotPalette});"),b=tool.indexOf(" // V15.10.22 r43: the editable outline");
const h0=tool.indexOf("if(trail){$('depthTrailBox').hidden=false;"),end="$('depthTrailMeasure').onchange=$('depthTrailMeasureN').onchange=saveMeasure;\n }",h1=tool.indexOf(end,h0)+end.length;
assert(a>0&&b>a&&h0>0&&h1>h0);
const body=tool.slice(a,b)+"\n"+tool.slice(h0,h1)+";return{trailRun,trailTick,syncTrailUi,state:()=>({replaying,replayNote,replayRec})}";
// the real depth panel code, a real scene, a mock robot and a mock environment. `rec`: what trail.startRecording answers (undefined = this environment has none)
function panel({rec,playOk=true,startThrows=false}={}){
 const scene=new T.Scene(),floor=new T.Mesh(new T.BoxGeometry(30,.1,30),new T.MeshBasicMaterial());floor.position.y=-.05;scene.add(floor);
 const robot=new T.Mesh(new T.BoxGeometry(.3,.1,.2),new T.MeshBasicMaterial());scene.add(robot);scene.updateMatrixWorld(true);
 const ui={},el=id=>ui[id]??(ui[id]={textContent:'',disabled:false,hidden:true,checked:true,value:'0.1'}),log=[];
 ['depthTrailBox','depthTrailStep','depthTrailShow','depthTrailRec','depthTrailPlay','depthTrailClear','depthTrailInfo','depthResult'].forEach(el);ui.depthTrailRec.textContent='● Start trail run';
 let rx=0,t=0,done=false;
 const trail={contacts:()=>[['left',.1],['right',-.1]].map(([side,bb])=>({side,x:rx+.1,z:bb})),y:()=>0,play:pts=>{log.push('play');t=0;done=false;return playOk},progress:()=>({t,done}),
  ...(rec!==undefined?{startRecording:()=>{log.push('startRecording');if(startThrows)throw Error('boom');return rec}}:{})};
 const env={$:el,trail,THREE:T,TrailRun,dotPalette:{n:0},createQuery:()=>new LiveDepthQuery(scene,{exclude:[robot],maxRange:1}),refreshDots:()=>{},draw:()=>{},clock:()=>t};
 const names=Object.keys(env),app=new Function(...names,body)(...names.map(k=>env[k]));
 const frame=()=>app.trailTick(),drive=n=>{for(let i=0;i<n;i++){rx+=.01;frame()}};
 return{app,ui,log,frame,drive,finish:()=>{t=1;done=true;frame()},progress:v=>{t=v;frame();app.syncTrailUi()},recordTrail(){ui.depthTrailRec.onclick();drive(200);ui.depthTrailRec.onclick()}};
}
test('Replay trail starts the recording right after the route starts, and says so',()=>{
 const p=panel({rec:'started'});p.recordTrail();assert.deepEqual(p.log,[],'nothing happens while the trail is being recorded');
 p.ui.depthTrailPlay.onclick();
 assert.deepEqual(p.log,['play','startRecording'],'the bot is put at the start first, then the recording starts');
 assert.equal(p.app.state().replaying,true);assert.match(p.ui.depthResult.textContent,/Replaying the trail.*recording started/);
 p.progress(.4);assert.match(p.ui.depthTrailInfo.textContent,/Replaying 40%/);
 p.finish();assert.equal(p.app.state().replaying,false);assert.match(p.ui.depthTrailInfo.textContent,/Replay finished · recording is on: press Stop & export/,'tells you the recording is still running');
});
test('if a recording is already on it is left alone, and the finish message does not ask you to stop one the replay did not start',()=>{
 const p=panel({rec:'already'});p.recordTrail();p.ui.depthTrailPlay.onclick();
 assert.deepEqual(p.log,['play','startRecording']);assert.match(p.ui.depthResult.textContent,/recording was already on/);
 p.finish();assert.match(p.ui.depthTrailInfo.textContent,/Replay finished/);assert.doesNotMatch(p.ui.depthTrailInfo.textContent,/Stop & export/);
});
test('a busy Record button (an export is running) or a failing start never stops the replay',()=>{
 for(const [opts,text] of [[{rec:'busy'},/recording not started \(Record is busy/],[{rec:'started',startThrows:true},/recording could not start/]]){
  const p=panel(opts);p.recordTrail();p.ui.depthTrailPlay.onclick();
  assert.deepEqual(p.log,['play','startRecording']);assert.equal(p.app.state().replaying,true,'the replay runs anyway');assert.match(p.ui.depthResult.textContent,text);assert.equal(p.app.state().replayRec,false);
  p.finish();assert.doesNotMatch(p.ui.depthTrailInfo.textContent,/Stop & export/);
 }
});
test('nothing is started when there is no trail to replay, or when the replay itself could not start',()=>{
 const none=panel({rec:'started'});none.ui.depthTrailPlay.onclick();assert.deepEqual(none.log,[]);assert.match(none.ui.depthResult.textContent,/Record a trail first/);
 const bad=panel({rec:'started',playOk:false});bad.recordTrail();bad.ui.depthTrailPlay.onclick();assert.deepEqual(bad.log,['play'],'no recording for a replay that did not start');assert.match(bad.ui.depthResult.textContent,/Could not start the replay/);
});
test('an environment without a recording hook (no startRecording) replays exactly as before',()=>{
 const p=panel({});p.recordTrail();p.ui.depthTrailPlay.onclick();assert.deepEqual(p.log,['play']);assert.match(p.ui.depthResult.textContent,/^Replaying the trail: the bot is back at the start and follows the path$/);
 p.finish();assert.match(p.ui.depthTrailInfo.textContent,/Replay finished/);assert.doesNotMatch(p.ui.depthTrailInfo.textContent,/Stop & export/);
});
test('every Replay press starts a recording again (when none is running)',()=>{
 const p=panel({rec:'started'});p.recordTrail();p.ui.depthTrailPlay.onclick();p.finish();p.ui.depthTrailPlay.onclick();assert.deepEqual(p.log,['play','startRecording','play','startRecording']);
});
// ---- the Track environment's hook: it must press the real Record button, only when that is the right thing to do ----
const hookSrc=(()=>{const i=track.indexOf(" startRecording:()=>"),j=track.indexOf(",\n progress:()=>({t,done:",i);assert(i>0&&j>i);return track.slice(i+" startRecording:".length,j)})();
const makeHook=state=>new Function('state','$',`const recOn=undefined;return (function(){const get=()=>state.recOn;return ${hookSrc.replaceAll('recOn','state.recOn')}})()`)(state,id=>id==='bRec'?state.button:null);
test('the Track hook presses Record once when idle, and refuses when recording is on or the button is locked',()=>{
 const st={recOn:false,clicks:0,button:{disabled:false,click(){st.clicks++}}};const hook=makeHook(st);
 assert.equal(hook(),'started');assert.equal(st.clicks,1);
 st.recOn=true;assert.equal(hook(),'already');assert.equal(st.clicks,1,'never presses Record while recording: that would stop and export it');
 st.recOn=false;st.button.disabled=true;assert.equal(hook(),'busy');assert.equal(st.clicks,1);
 st.button=null;assert.equal(hook(),'busy','no Record button, no crash');
});
test('end to end with the real Record button wiring: Replay clears old data, then records; a second Replay while recording changes nothing',async()=>{
 const log=[];let recOn=false,busy=false;const btn=()=>({disabled:false,onclick:null,click(){if(!this.disabled)this.onclick()}}),record=btn(),exportButton=btn(),clear=btn();
 wireRecordingControls({record,exportButton,clear,isRecording:()=>recOn,isBusy:()=>busy,setRecording:on=>{log.push('setRecording('+on+')');recOn=on},exportData:async()=>{log.push('export')},clearData:async()=>{log.push('clearData')},onNewRecording:()=>log.push('onNewRecording')});
 const st={get recOn(){return recOn},button:record},hook=makeHook(st);
 assert.equal(hook(),'started');assert.equal(record.disabled,true,'the Record button locks while it starts, like a real press');await new Promise(r=>setTimeout(r,5));
 assert.deepEqual(log,['clearData','onNewRecording','setRecording(true)'],'the same start sequence as pressing Record by hand');assert.equal(recOn,true);assert.equal(record.disabled,false);
 assert.equal(hook(),'already');await new Promise(r=>setTimeout(r,5));assert.deepEqual(log,['clearData','onNewRecording','setRecording(true)'],'nothing more happened');
});
