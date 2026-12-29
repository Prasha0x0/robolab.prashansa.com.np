import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {duration,chapterStarts,ease,frame} from '../src/scene/timeline.mjs';
const load = async path => JSON.parse(await readFile(new URL(path,import.meta.url)));
test('chapter cuts include their first frame and seeking clamps to the reel',()=>{
  chapterStarts.forEach((start,i)=>assert.equal(frame(start).chapter,i));
  assert.deepEqual(frame(-1),frame(0)); assert.deepEqual(frame(200),frame(duration));
});
test('scrubbing the clock in reverse reproduces every state',()=>{
  const times=Array.from({length:105},(_,i)=>i/4);
  assert.deepEqual(times.map(frame),[...times].reverse().map(frame).reverse());
  for (const t of times) for(const [key,value] of Object.entries(frame(t))) {
    if (!['t','chapter'].includes(key)) assert.ok(value>=0 && value<=1,key);
  }
});
test('range holds before capture, depth precedes the fold, and the log clears',()=>{
  assert.equal(frame(13).drive,1); assert.equal(frame(13).rays,1);
  assert.equal(frame(15.7).optical,1); assert.equal(frame(18.99).lift,1);
  assert.equal(frame(18.99).fold,0); assert.equal(frame(22).table,0);
  assert.equal(frame(24).table,1); assert.equal(frame(26).return,1);
  assert.equal(ease(0,0,1),0);assert.equal(ease(.5,0,1),.5);
});
test('stored ray acquisitions use the recorded sensor layout and range cap',async()=>{
  const {tof}=await load('../../data/sample/metadata.json');
  const {casts,depth,cols,rows}=await load('../src/scene/ranges.json');
  assert.equal(casts.length,1+3.75*tof.parameters.hz);
  for(const fans of casts) {
    assert.equal(fans.length,tof.count);
    for(const fan of fans) {
      assert.equal(fan.length,tof.rays_per_sensor);
      for(const mm of fan) assert.ok(mm===null || (mm>=30 && mm<=2000));
    }
    assert.equal(fans[0][4],Math.min(...fans[0]));
  }
  assert.ok(casts[0][0][4]>casts.at(-1)[0][4]);
  assert.ok(casts.at(-1)[3].every(d=>d===null));
  assert.equal(depth.length,cols*rows);
  assert.ok(depth.some(d=>d>2000));assert.ok(depth.some(d=>d>0 && d<1000));
});
test('moving camera rows match measured depth in both rooms',async()=>{
  const index=await load('../../data/sample/index.json');
  const csv=await readFile(new URL('../../data/sample/data.csv',import.meta.url),'utf8');
  const [keys,...values]=csv.trim().split(/\r?\n/).map(line=>line.split(','));
  assert.equal(keys.length,119);
  const rows=values.map(v=>Object.fromEntries(keys.map((key,i)=>[key,v[i]])));
  for(const run of index.runs){
    const selected=rows.filter(row=>row.run_id===run.run_id);
    assert.equal(selected.length,run.included_frames);
    const first=selected[0],last=selected.at(-1);
    assert.ok(Math.hypot(first.x_m-last.x_m,first.y_m-last.y_m)>1);
    for(const row of selected){
      const frame=index.frames.find(f=>f.frame_id===row.frame_id);
      assert.ok(frame.regions.some(r=>r.valid_samples>0 && r.median_range_m>0));
    }
    const saved=await load('../../data/sample/'+(run.room==='track'?'depth':'apartment-depth')+'.json');
    assert.equal(saved.capture_id,first.frame_id);
    assert.ok(saved.depth.valid_samples>0);
    for(const [i,key] of ['front','left','right','back'].entries()){
      const reading=saved.telemetry['tof_'+key+'_m'], channel=saved.tof[i].value;
      if(channel===null)assert.equal(reading,'');
      else assert.ok(Math.abs(channel-reading)<.0005);
    }
  }
});

test('the lift orbits from the mounted lens and exposes three faces of the obstacle',async()=>{
  const T=await import('three');
  const {scanEye,scanTarget,lensX,lensHeight}=await import('../src/scene/scan-camera.mjs');
  const {buildTrack,laneZ}=await import('../src/scene/track.mjs');
  assert.deepEqual(scanEye(0),[lensX,lensHeight,laneZ]);
  const lift=frame(18.8).lift;
  const eye=new T.Vector3(...scanEye(lift)),target=new T.Vector3(...scanTarget);
  const offset=target.clone().sub(eye);
  assert.ok(Math.atan2(offset.z,offset.x)>Math.PI/6);
  assert.ok(Math.atan2(-offset.y,Math.hypot(offset.x,offset.z))>Math.PI/6);
  const room=new T.Scene(),surfaces=buildTrack(room);
  const camera=new T.PerspectiveCamera(49,1.6,.005,50);
  camera.position.copy(eye);camera.lookAt(target);
  camera.projectionMatrix.elements[8]-=.40;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();camera.updateMatrixWorld();
  const ray=new T.Raycaster(), ndc=new T.Vector2(),faces={x:0,y:0,z:0};
  let fenceHits=0;
  for(let y=0;y<26;y++)for(let x=0;x<42;x++){
    ray.setFromCamera(ndc.set((x+.5)/42*2-1,1-(y+.5)/26*2),camera);
    const first=ray.intersectObjects(surfaces,false)[0];
    assert.ok(first,'The track must extend across the viewport');
    if(first.object.name==='Obstacle box'){
      for(const axis of ['x','y','z'])if(Math.abs(first.face.normal[axis])>.99)faces[axis]++;
    }
    if(['Fence post','Upper rail'].includes(first.object.name))fenceHits++;
  }
  assert.ok(Object.values(faces).every(hits=>hits>=5),JSON.stringify(faces));
  assert.ok(fenceHits>=20);
});

test('the raised survey has geometry from foreground to background in every strip',async()=>{
  const {gunzipSync}=await import('node:zlib');
  const {overview}=await import('../src/scene/scan-camera.mjs');
  const bytes=gunzipSync(await readFile(new URL('../src/scene/lift.bin',import.meta.url)));
  assert.equal(bytes.length,overview.cols*overview.rows*2);
  for(let x=0;x<overview.cols;x++){
    const column=Array.from({length:overview.rows},(_,y)=>bytes.readUInt16LE(2*(y*overview.cols+x)));
    assert.ok(column.every(d=>d>0));
    assert.ok(Math.max(...column)-Math.min(...column)>1000);
  }
});
