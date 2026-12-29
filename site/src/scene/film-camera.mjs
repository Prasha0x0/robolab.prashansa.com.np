import * as T from 'three';
import {ease} from './timeline.mjs';
import {laneZ,startX} from './track.mjs';
import {scanEye,scanTarget} from './scan-camera.mjs';
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const mix=T.MathUtils.lerp;

export function positionCamera(camera,position,f,aspect){
  const compact=aspect<=1;
  const target=position.clone().add(vec(.025,.11,0));
  const extra=compact ? Math.max(1.65,1.12/aspect) : Math.max(1,1.4/aspect);
  const rangeFraming=1+ease(f.t,8.45,9.9)*(.37+.66*(1-f.drive));
  const openingAim=vec(startX+.015,.105,laneZ);
  const wide=openingAim.clone().add(vec(.37,.36,-.62).multiplyScalar(extra));
  const low=target.clone().add(vec(.95,.82,-1.08).multiplyScalar(compact ? extra : 1));
  const close=target.clone().add(vec(.24,.32,-.49).multiplyScalar(extra*rangeFraming));
  const eye=wide.clone().lerp(low,ease(f.t,0,2.8)).lerp(close,ease(f.t,2.6,5.5));
  const aim=openingAim.clone().lerp(target,f.approach*(1-f.return));
  // Swing past the flank into the onboard lens. At the cut the point grid uses
  // this same lens position and field of view.
  const optical=f.optical*(1-f.return);
  eye.lerp(target.clone().add(vec(-.32,.19,-.38).multiplyScalar(compact ? extra*1.5 : 1)),ease(f.t,14,14.8));
  eye.lerp(position.clone().add(vec(.133,.1725894-.004,0)),ease(f.t,14.65,15.7));
  aim.lerp(eye.clone().add(vec(1,0,0)),compact ? ease(f.t,14.8,15.7)*(1-f.return) : optical);
  if(f.lift>0){
    eye.fromArray(scanEye(f.lift,compact?Math.min(1.14,extra):1));
    aim.fromArray(scanTarget);
  }
  eye.lerp(wide,f.return);aim.lerp(openingAim,f.return);
  camera.position.copy(eye); camera.lookAt(aim);
  camera.fov=mix(mix(41,70,optical),49,f.lift*(1-f.return)); camera.aspect=aspect; camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]-=(compact?0:.40)*(1-optical*(1-f.lift));
  if(compact)camera.projectionMatrix.elements[9]-=.36*(1-optical*(1-f.lift));
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
  return optical;
}
