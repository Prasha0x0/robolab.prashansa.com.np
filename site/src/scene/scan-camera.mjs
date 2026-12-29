// Orbit around the crate from the mounted lens. All coordinates are metres.
import {laneZ,startX,travel} from './track.mjs';
export const lensX=startX+travel+.133;
export const lensHeight=.1725894;
export const scanTarget=[-2.07,lensHeight,laneZ];
export const overview={cols:330,rows:178,aspect:2.8,fov:66};

export function scanEye(lift,extra=1) {
  const radius=(-2.07-lensX)*(1-lift)+1.52*extra*lift;
  const yaw=lift*39*Math.PI/180, elevation=lift*34*Math.PI/180;
  return [
    scanTarget[0]-radius*Math.cos(elevation)*Math.cos(yaw),
    lensHeight+radius*Math.sin(elevation),
    laneZ-radius*Math.cos(elevation)*Math.sin(yaw)
  ];
}
