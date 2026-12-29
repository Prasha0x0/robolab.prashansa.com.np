import * as T from 'three';
import {buildTrack, startX, laneZ, travel} from './track.mjs';
import {frame} from './timeline.mjs';
import {overview,scanEye,scanTarget} from './scan-camera.mjs';
import meta from '../../../data/sample/metadata.json' with {type:'json'};

export function bake() {
  const room = new T.Scene(), solids = buildTrack(room);
  // Expand instances for individual bounds during the offline casts.
  const surfaces=[];
  for(const object of solids){
    if(!object.isInstancedMesh){surfaces.push(object);continue;}
    for(let i=0;i<object.count;i++){
      const instance=new T.Mesh(object.geometry,object.material);
      object.getMatrixAt(i,instance.matrixWorld);
      instance.matrixWorld.premultiply(object.matrixWorld);
      surfaces.push(instance);
    }
  }
  const bounds=surfaces.map(()=>new T.Box3());
  // Instance transforms are already in world space. Use their geometry bounds directly.
  surfaces.forEach((mesh,i)=>{
    mesh.geometry.computeBoundingBox();
    bounds[i].copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  });
  const candidates=[];
  function firstHit(){
    candidates.length=0;
    for(let i=0;i<surfaces.length;i++)if(ray.ray.intersectsBox(bounds[i]))candidates.push(surfaces[i]);
    return ray.intersectObjects(candidates,false)[0];
  }
  const ray = new T.Raycaster(), origin = new T.Vector3(), dir = new T.Vector3();
  const mm = n => Math.round(n * 1000);
  const casts = [];
  const {tof, camera, robot} = meta;
  ray.far = tof.range_m[1];
  for (let tick = 0; tick <= 15; tick++) {
    const chassisX = startX + frame(9 + tick / tof.parameters.hz).drive * travel;
    const fans = [];
    for (const [x,y,z,heading] of tof.mounts_source_xyz_offset_yaw) {
      origin.set(chassisX+x,robot.wheel_radius_m+.0680894+z,laneZ-y);
      const ends = [];
      for (let i=0;i<tof.rays_per_sensor;i++) {
        const a = heading + T.MathUtils.degToRad(tof.fov_deg*(i/8-.5));
        dir.set(Math.cos(a),0,-Math.sin(a));
        ray.set(origin,dir);
        const hit = firstHit();
        ends.push(hit ? mm(hit.distance) : null);
      }
      fans.push(ends);
    }
    casts.push(fans);
  }
  // Sample the mounted camera in optical coordinates. Store axial depth in mm.
  const cols=154, rows=77, depth=[];
  const [x,y,z] = camera.mount_body_xyz_m;
  origin.set(startX+travel+x,z,laneZ-y);
  ray.far=24;
  for (let j=0;j<rows;j++) for (let i=0;i<cols;i++) {
    const u=(i+.5)*camera.width/cols, v=(j+.5)*camera.height/rows;
    dir.set(1,(camera.cy-v)/camera.fy,(u-camera.cx)/camera.fx).normalize();
    ray.set(origin,dir);
    const hit=firstHit();
    depth.push(hit ? mm(hit.distance*dir.x) : 0);
  }
  // A second geometry query sees the floor and sides occluded in the onboard view.
  // Each texel holds optical depth in mm along this wider survey camera's axis.
  const surveyCamera=new T.PerspectiveCamera(overview.fov,overview.aspect,.005,24);
  surveyCamera.position.fromArray(scanEye(1));
  surveyCamera.lookAt(new T.Vector3(...scanTarget));surveyCamera.updateMatrixWorld();
  const survey=new Uint16Array(overview.cols*overview.rows);
  const ndc=new T.Vector2(),forward=surveyCamera.getWorldDirection(new T.Vector3());
  for(let j=0;j<overview.rows;j++)for(let i=0;i<overview.cols;i++){
    ndc.set(2*(i+.5)/overview.cols-1,1-2*(j+.5)/overview.rows);
    ray.setFromCamera(ndc,surveyCamera);
    const hit=firstHit();
    if(hit)survey[j*overview.cols+i]=mm(hit.distance*ray.ray.direction.dot(forward));
  }
  return {ranges:{casts,cols,rows,depth},survey};
}
