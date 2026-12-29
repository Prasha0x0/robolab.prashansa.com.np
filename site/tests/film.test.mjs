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

test('the rover stays above the portrait copy through the turn into the lens',async()=>{
  const T=await import('three');
  const {gunzipSync}=await import('node:zlib');
  const parts=JSON.parse(gunzipSync(await readFile(new URL('../src/scene/rover.bin',import.meta.url))));
  const {positionCamera}=await import('../src/scene/film-camera.mjs');
  const {startX,travel,laneZ}=await import('../src/scene/track.mjs');
  const corners=parts.map(part=>{
    const box=new T.Box3();
    for(const mesh of part.meshes){
      for(let i=0;i<mesh.vertices.length;i+=3)
        box.expandByPoint(new T.Vector3().fromArray(mesh.vertices,i).multiplyScalar(.0001));
    }
    return [box.min.x,box.max.x].flatMap(x=>[box.min.y,box.max.y].flatMap(y=>
      [box.min.z,box.max.z].map(z=>new T.Vector3(x,y,z).add(new T.Vector3(...part.pivot)))));
  }).flat();
  const camera=new T.PerspectiveCamera(41,1,.005,50);
  for(const aspect of [320/844,375/667,480/896,650/700,768/1024,1]){
    for(let t=0;t<=14.75;t+=.25){
      const f=frame(t),position=new T.Vector3(startX+travel*f.drive,.004,laneZ);
      positionCamera(camera,position,f,aspect);
      for(const corner of corners){
        const {x,y}=corner.clone().add(position).project(camera);
        assert.ok(Math.abs(x)<.97 && y>-.18 && y<.84,
          `Rover bounds at ${t} s, aspect ${aspect}: (${x}, ${y})`);
      }
    }
  }
});

test('the film uses three consecutive moving acquisitions with four valid ranges and matching depth', async () => {
  const root = new URL('../../data/film/', import.meta.url);
  const [heading, ...selected] = (await readFile(new URL('data.csv', root), 'utf8')).trim().split(/\r?\n/);
  const [sourceHeading, ...source] = (await readFile(new URL('telemetry.csv', root), 'utf8')).trim().split(/\r?\n/);
  assert.equal(sourceHeading, heading);
  assert.equal(selected.length, 3);
  const start = source.indexOf(selected[0]);
  assert.ok(start >= 0);
  assert.deepEqual(selected, source.slice(start, start + 3));
  const keys = heading.split(',');
  let previous;
  for (const line of selected) {
    const values = line.split(',');
    const row = Object.fromEntries(keys.map((key, i) => [key, values[i]]));
    const frame = JSON.parse(await readFile(new URL(row.patch_file, root), 'utf8'));
    assert.equal(frame.capture_id, row.frame_id);
    assert.equal(frame.image, row.image);
    assert.equal(frame.rgb_pixel_aligned, true);
    assert.equal(row.image_source_frame_index, row.patch_source_frame_index);
    assert.ok(frame.depth.valid_samples > 0 && Math.abs(Number(row.v_mps)) > .01);
    assert.deepEqual([...(await readFile(new URL(row.image, root))).subarray(0, 8)], [137,80,78,71,13,10,26,10]);
    for (const side of ['front','left','right','back']) {
      assert.equal(row['tof_'+side+'_status'], 'ok');
      const distance = Number(row['tof_'+side+'_m']);
      assert.ok(distance >= .03 && distance <= 2);
    }
    if (previous) {
      assert.equal(Number(row.sample), Number(previous.sample) + 1);
      assert.ok(Number(row.sensor_sequence) > Number(previous.sensor_sequence));
      assert.ok(Math.hypot(row.x_m - previous.x_m, row.y_m - previous.y_m) > .001);
    }
    previous = row;
  }
});

test('the range shot keeps the crate in frame through both drag limits',async()=>{
  const T=await import('three');
  const {positionCamera}=await import('../src/scene/film-camera.mjs');
  const {buildTrack,startX,travel,laneZ}=await import('../src/scene/track.mjs');
  const track=new T.Scene();
  buildTrack(track);
  const bounds=new T.Box3();
  for(const part of track.children.filter(part=>part.userData.crateX!==undefined))bounds.expandByObject(part);
  const camera=new T.PerspectiveCamera(41,1,.005,50);
  for(const [width,height] of [[320,568],[390,844],[768,1024],[1280,800],[1440,900]]){
    for(const seconds of [9,10,11,12,13]){
      const f=frame(seconds);
      positionCamera(camera,new T.Vector3(startX+travel*f.drive,.004,laneZ),f,width/height);
      for(const offset of [-.2,0,.65]){
        for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])
          for(const z of [bounds.min.z,bounds.max.z]){
            const p=new T.Vector3(x+offset,y,z).project(camera);
            const left=(p.x+1)*width/2,top=(1-p.y)*height/2;
            const clear=width>height ? left>width*.393 && top<height*.90 : top<height*.65;
            assert.ok(left>4 && left<width-4 && top>4 && clear,
              `Crate corner at ${width}×${height}, ${seconds} s, offset ${offset}: (${left}, ${top})`);
          }
      }
    }
  }
});
