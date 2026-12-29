import * as T from 'three';
import {surfaceLabel} from './depth-core.js';
// V15.10.22 r47: where every dot is in every recorded image, so the outline viewer can draw them (View > Original image + dots).
// One row per dot per recorded image, for the dots that are inside that picture: depth/image-dots.csv (+ depth/image-dots.format.json) in the dataset zip.
// The dots themselves (their world positions, one table at export time) are still in visual/depth-dots.csv; this file adds their pixel position in each image.
// Two kinds of dot: "sample" (clicked by the person) and "trail" (dropped under a front wheel by Trail run).
const num=(v,digits=6)=>Number.isFinite(v)?+v.toFixed(digits):'';
// "hsl(137.5 95% 50%)" -> "#rrggbb"
export function dotHex(colour){
 const m=/hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)/.exec(colour||'');if(!m)return '';
 const h=(+m[1]%360)/360,s=+m[2]/100,l=+m[3]/100,a=s*Math.min(l,1-l),f=n=>{const k=(n+h*12)%12;return l-a*Math.max(-1,Math.min(k-3,9-k,1))};
 return '#'+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
}
// the dot's world position now: SampleDots caches it (worldOf), otherwise it is worked out from the surface it is attached to
const worldOf=(dots,d)=>{const w=dots.worldOf?.(d);if(w)return{x:w[0],y:w[1],z:w[2]};d.mesh.updateWorldMatrix(true,false);return new T.Vector3(...d.local).applyMatrix4(d.mesh.matrixWorld)};
export const DOT_IMAGE_COLUMNS=['image','image_name','capture_id','telemetry_frame_id','run_id','image_source_frame_index','image_capture_sim_s','dot_kind','dot_id','side','trail_seq','colour_hex','state','u','v','pixel_x','pixel_y','range_m','z_depth_m','world_x_m','world_y_m','world_z_m','surface','mesh_id','local_x_m','local_y_m','local_z_m','placed_sim_s','placed_range_m','placed_z_depth_m','image_width','image_height'];
// sets: [{kind:'sample'|'trail',dots:SampleDots,only?:Set of dot ids}]. camera: the capture camera (aspect already matched to the image). Returns rows for DOT_IMAGE_COLUMNS.
export function dotImageRows(entry,camera,sets,{inLimit=()=>true}={}){
 const rows=[],w=entry.width,h=entry.height;
 for(const {kind,dots,only=null} of sets){
  const byId=new Map(dots.items.map(d=>[d.id,d]));
  for(const p of dots.project(camera,{inLimit,only})){
   if(p.state==='outside_view'||p.state==='hidden')continue;                // not in this picture: left out, so a long trail does not bloat every image
   const d=byId.get(p.id),pos=worldOf(dots,d);
   rows.push([entry.image,entry.image_name,entry.capture_id,entry.frame_id,entry.run_id,entry.source_frame_index,entry.capture_sim_s,
    kind,d.id,d.side??'',d.seq??'',dotHex(d.colour),p.state,num(p.u),num(p.v),num(p.u*w,2),num(p.v*h,2),num(p.range_m),num(p.z_m),
    num(pos.x),num(pos.y),num(pos.z),surfaceLabel(d.mesh),d.mesh.uuid,num(d.local[0]),num(d.local[1]),num(d.local[2]),
    num(d.placed_sim_s??d.made_s),num(d.placed_range_m),num(d.placed_z_depth_m),w,h]);
  }
 }
 return rows;
}
export const DOT_FORMAT={schema:'robolab-image-dots-1',file:'depth/image-dots.csv',columns:DOT_IMAGE_COLUMNS,
 rows:'one row per dot that is inside the picture when an image is captured (also when no outline region is selected). Dots outside the picture, or whose object left the scene, are left out. When the trail panel\'s "show only near" is set, only the trail dots near the wheels are listed.',
 kinds:{sample:'a dot clicked by the person (Depth panel > Sample dots)',trail:'a dot dropped automatically under a front wheel during a Trail run; side = left or right, trail_seq counts that wheel\'s dots from 1'},
 colour_hex:'the colour the dot is drawn in; every dot has its own',
 state:{visible:'in the picture, inside the depth range and not behind anything',occluded:'in the picture and in range but hidden behind another surface (measured several times a second)',out_of_range:'in the picture but farther than the depth range'},
 coordinates:'u,v are 0..1 across the camera image (u right, v down), pixel_x = u*image_width, pixel_y = v*image_height. range_m is the distance from the camera centre, z_depth_m the distance along the optical axis. world_*_m is the dot\'s position in the world at the moment of the image; local_*_m is its fixed position in the coordinates of the surface it is attached to.',
 placed:'placed_sim_s is the simulation time the dot was put down; placed_range_m and placed_z_depth_m are the depth read from the camera at that moment (clicked dots only, blank for trail dots)',
 see_also:'visual/depth-dots.csv lists every dot once (world position at export time) and the trail path'};
