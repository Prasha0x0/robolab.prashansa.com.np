// The plate is perpendicular to the sensor centre line. The wall and fan
// occupy a horizontal plane. Distances are measured along individual rays.
export function scanPlate(forward, lateral, config) {
  const max=config.range_m[1],halfWidth=.16;
  const rays=Array.from({length:config.rays_per_sensor},(_,i)=>{
    const angle=(i/(config.rays_per_sensor-1)-.5)*config.fov_deg*Math.PI/180;
    const toPlane=forward/Math.cos(angle);
    const hit=toPlane<=max && Math.abs(forward*Math.tan(angle)-lateral)<=halfWidth;
    const distance=hit?toPlane:max;
    return {x:distance*Math.cos(angle),y:distance*Math.sin(angle),hit,distance};
  });
  return {rays,nearest:Math.min(...rays.map(r=>r.distance)),hits:rays.filter(r=>r.hit).length};
}
