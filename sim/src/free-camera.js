import * as T from 'three';

// Free-fly camera for the depth tool. Game-editor style controls with a level horizon (no roll), smooth acceleration,
// optional bounds so the camera cannot get lost, and saved viewpoints. It only produces a pose; depth-tool.js applies it
// to a THREE.PerspectiveCamera that copies the robot camera's lens.

export const FREE_DEFAULTS=Object.freeze({speed:2.2,fastScale:4,slowScale:.25,lookSensitivity:.0032,truckSensitivity:.004,dollyPerNotch:.35,damping:10,minY:.05,maxPitch:Math.PI/2-.02,
 // V15.10.22: ground(x, z) gives the surface height under the camera (the track's ramps, bridges and bumps). The camera
 // stays at least `clearance` above it. level: W / S move level with the ground (not along the view's pitch), so the
 // camera never dives into a ramp or under a bridge; follow: the camera keeps its height above the ground while it
 // moves (it rides up onto a bridge), unless you press up / down.
 ground:null,clearance:.08,level:false,follow:false,followRate:12});
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

export class FreeCamera{
 constructor({position=[0,1.4,0],yaw=0,pitch=0,bounds=null,speed=FREE_DEFAULTS.speed,options={}}={}){
  this.options={...FREE_DEFAULTS,...options};this.position=new T.Vector3(...position);this.yaw=yaw;this.pitch=pitch;this.speed=speed;
  this.velocity=new T.Vector3();this.bounds=bounds?new T.Box3(new T.Vector3(...bounds.min),new T.Vector3(...bounds.max)):null;this.views=[];this.clampPosition();
 }
 // direction vectors (world space); yaw 0 looks down -Z like a default three.js camera
 forward(){const c=Math.cos(this.pitch);return new T.Vector3(-Math.sin(this.yaw)*c,Math.sin(this.pitch),-Math.cos(this.yaw)*c)}
 right(){return new T.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw))}
 quaternion(){return new T.Quaternion().setFromEuler(new T.Euler(this.pitch,this.yaw,0,'YXZ'))}
 groundAt(x=this.position.x,z=this.position.z){const g=this.options.ground?.(x,z);return Number.isFinite(g)?g:0}
 flatForward(){return new T.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw))}
 clampPosition(){
  if(this.bounds)this.position.clamp(this.bounds.min,this.bounds.max);
  if(this.position.y<this.options.minY)this.position.y=this.options.minY;
  if(this.options.ground){const lo=this.groundAt()+this.options.clearance;if(this.position.y<lo)this.position.y=lo}
  return this;
 }
 setBounds(bounds){this.bounds=bounds?new T.Box3(new T.Vector3(...bounds.min),new T.Vector3(...bounds.max)):null;return this.clampPosition()}
 // mouse-look: dx/dy in pixels
 look(dx,dy){if(this.orbit)return this.orbitRotate(-dx*this.options.lookSensitivity,-dy*this.options.lookSensitivity);this.yaw-=dx*this.options.lookSensitivity;this.pitch=clamp(this.pitch-dy*this.options.lookSensitivity,-this.options.maxPitch,this.options.maxPitch);return this}
 // slide sideways / up-down (middle mouse drag)
 truck(dx,dy,scale=1){
this.hag=null;if(this.orbit){const k=this.options.truckSensitivity*scale*Math.max(.3,this.orbit.dist/3);this.orbit.target.addScaledVector(this.right(),-dx*k).addScaledVector(this.flatForward(),dy*k);this.orbit.target.y=this.groundAt(this.orbit.target.x,this.orbit.target.z);return this.orbitPlace()}  const k=this.options.truckSensitivity*scale*Math.max(.4,this.speed/FREE_DEFAULTS.speed);
  this.position.addScaledVector(this.right(),-dx*k);this.position.y+=dy*k;return this.clampPosition();
 }
 // wheel: move along the view direction. notches > 0 moves forward.
 dolly(notches,scale=1){this.hag=null;if(this.orbit)return this.orbitZoom(Math.exp(-notches*.18*scale));this.position.addScaledVector(this.forward(),notches*this.options.dollyPerNotch*scale*Math.max(.4,this.speed/FREE_DEFAULTS.speed));this.velocity.set(0,0,0);return this.clampPosition()}
 // keyboard: input = {forward, back, left, right, up, down, fast, slow} booleans. Returns true while the camera is moving.
 step(dt,input={}){
  dt=clamp(dt,0,.1);
  if(this.orbit){const k=dt*(input.fast?3:input.slow?.35:1),turn=1.3*k;let moved=false;   // orbit: A / D circle, W / S closer / further, Q / E tilt
   if(input.left){this.orbitRotate(turn,0);moved=true}if(input.right){this.orbitRotate(-turn,0);moved=true}
   if(input.up){this.orbitRotate(0,-turn*.6);moved=true}if(input.down){this.orbitRotate(0,turn*.6);moved=true}
   if(input.forward){this.orbitZoom(Math.exp(-1.2*k));moved=true}if(input.back){this.orbitZoom(Math.exp(1.2*k));moved=true}
   this.velocity.set(0,0,0);return moved}
  const o=this.options,want=new T.Vector3(),fwd=o.level?this.flatForward():this.forward();
  if(this.hag==null)this.hag=Math.max(o.clearance,this.position.y-this.groundAt());   // the height above the ground to keep
  if(input.forward)want.add(fwd);if(input.back)want.sub(fwd);
  if(input.right)want.add(this.right());if(input.left)want.sub(this.right());
  if(input.up)want.y+=1;if(input.down)want.y-=1;
  if(want.lengthSq()>0)want.normalize().multiplyScalar(this.speed*(input.fast?o.fastScale:input.slow?o.slowScale:1));
  const blend=1-Math.exp(-o.damping*dt);this.velocity.lerp(want,blend);
  if(this.velocity.lengthSq()<1e-6&&want.lengthSq()===0){this.velocity.set(0,0,0);return false}
  this.position.addScaledVector(this.velocity,dt);
  // keep the height above the ground while moving level (no up / down key): ride over ramps and bridges
  if(input.up||input.down)this.hag=Math.max(o.clearance,this.position.y-this.groundAt());
  else if(o.follow&&o.ground){const target=this.groundAt()+this.hag;this.position.y+=(target-this.position.y)*(1-Math.exp(-o.followRate*dt))}
  this.clampPosition();return true;
 }
 lookAt(target,distance=null){
this.hag=null;  const t=new T.Vector3(...target),d=t.clone().sub(this.position);if(d.lengthSq()<1e-12)return this;
  if(distance!==null){d.normalize();this.position.copy(t).addScaledVector(d,-distance);this.clampPosition();d.copy(t).sub(this.position)}
  this.yaw=Math.atan2(-d.x,-d.z);this.pitch=clamp(Math.atan2(d.y,Math.hypot(d.x,d.z)),-this.options.maxPitch,this.options.maxPitch);return this;
 }
 // copy position and heading from another camera (e.g. the robot camera). Roll is dropped so the horizon stays level.
 setFromCamera(camera){
this.hag=null;this.orbit=null;  camera.updateWorldMatrix(true,false);const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();camera.matrixWorld.decompose(p,q,s);
  const f=new T.Vector3(0,0,-1).applyQuaternion(q);this.position.copy(p);this.yaw=Math.atan2(-f.x,-f.z);this.pitch=clamp(Math.asin(clamp(f.y,-1,1)),-this.options.maxPitch,this.options.maxPitch);this.velocity.set(0,0,0);return this.clampPosition();
 }
 apply(camera){camera.position.copy(this.position);camera.quaternion.copy(this.quaternion());camera.updateMatrixWorld(true);if(camera.matrixWorldInverse)camera.matrixWorldInverse.copy(camera.matrixWorld).invert();return camera}
 pose(){return{position:this.position.toArray(),yaw:this.yaw,pitch:this.pitch}}
 setPose(pose){this.hag=null;this.orbit=null;this.position.set(...pose.position);this.yaw=pose.yaw;this.pitch=pose.pitch;this.velocity.set(0,0,0);return this.clampPosition()}
 // saved viewpoints for jumping around the environment
 saveView(name){const view={name:name||'View '+(this.views.length+1),...this.pose()};this.views.push(view);return this.views.length-1}
 jump(index){const v=this.views[index];if(!v)return false;this.setPose(v);return true}
 // V15.10.22: orbit around a spot. The camera circles the target 360° at a distance, always looking at it; it
 // stays above the ground (and looks down at least slightly). target: [x, y, z] or null = the spot in the middle of
 // the view (where the view ray meets the ground, else 3 m ahead).
 pickTarget(maxDist=40){const f=this.forward(),p=this.position.clone();for(let d=0;d<=maxDist;d+=.05){p.copy(this.position).addScaledVector(f,d);if(p.y<=this.groundAt(p.x,p.z))return p.setY(this.groundAt(p.x,p.z))}
  p.copy(this.position).addScaledVector(this.flatForward(),3);return p.setY(this.groundAt(p.x,p.z))}
 orbitStart(target=null){const t=target?new T.Vector3(...target):this.pickTarget();this.orbit={target:t,dist:Math.max(.3,this.position.distanceTo(t))};
  this.lookAt(t.toArray());this.pitch=clamp(this.pitch,-this.options.maxPitch,-.05);return this.orbitPlace()}
 orbitStop(){this.orbit=null;this.hag=null;return this}
 orbitPlace(){const o=this.orbit;this.position.copy(o.target).addScaledVector(this.forward(),-o.dist);this.clampPosition();this.velocity.set(0,0,0);return this}
 orbitRotate(dYaw,dPitch){this.yaw+=dYaw;this.pitch=clamp(this.pitch+dPitch,-this.options.maxPitch,-.05);return this.orbitPlace()}
 orbitZoom(f){this.orbit.dist=clamp(this.orbit.dist*f,.3,40);return this.orbitPlace()}
 // aerial view: up to `height` m above the ground, looking down at 50°, stepped back so the spot that was in front stays in view
 aerial(height=2.5){this.hag=null;this.orbit=null;const g=this.groundAt(),back=height/Math.tan(50*Math.PI/180)*.6,f=this.flatForward();this.position.addScaledVector(f,-back);this.position.y=this.groundAt()+height;this.pitch=-50*Math.PI/180;this.velocity.set(0,0,0);return this.clampPosition()}
 topDown(height=null){this.hag=null;this.orbit=null;const y=height??Math.max(6,this.position.y+4);this.position.y=y;this.pitch=-this.options.maxPitch;this.velocity.set(0,0,0);return this.clampPosition()}
}

// Scene extent used to keep the free camera inside the environment (with generous margin). Ignores helpers and tiny meshes.
export function sceneBounds(scene,{margin=3,maxExtent=80,ceiling=30}={}){
 const box=new T.Box3(),tmp=new T.Box3();let any=false;
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(!o.isMesh||o.userData.noDepth||o.userData.editorAuxiliary||!o.visible)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);if(!Number.isFinite(tmp.min.x+tmp.max.x))return;if(tmp.max.x-tmp.min.x>maxExtent*2||tmp.max.z-tmp.min.z>maxExtent*2)return;box.union(tmp);any=true});
 if(!any)return{min:[-20,.05,-20],max:[20,ceiling,20]};
 return{min:[box.min.x-margin,.05,box.min.z-margin],max:[box.max.x+margin,Math.min(ceiling,box.max.y+margin+6),box.max.z+margin]};
}
