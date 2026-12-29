import * as T from 'three';
import {visibleInScene} from './depth-core.js';
// V15.10.22 r45: sample dots. The person clicks a few spots on a surface; each becomes a dot with its own colour that is attached to that surface (it keeps
// its place on the object as the bot or the object moves) and, like an outline, is only drawn while it is inside the depth range, in view and not hidden behind something.
export const MAX_SAMPLE_DOTS=100;
// golden-angle hues: every dot gets a different colour, and neighbours in the list are far apart on the colour wheel
export const dotColour=i=>`hsl(${((i*137.508)%360).toFixed(1)} 95% ${i%2?58:50}%)`;
const attached=o=>{for(let n=o;n;n=n.parent)if(n.isScene)return true;return false};
export class SampleDots{
 // palette: a {n} counter that can be shared by several collections (clicked dots and trail dots) so that no two dots anywhere get the same colour
 constructor({limit=MAX_SAMPLE_DOTS,palette=null}={}){this.limit=limit;this.palette=palette||{n:0};this.items=[];this.serial=0;this.shown=0;this.round=0}
 count(){return this.items.length}

 add(hit,mesh,meta={}){
  if(!hit?.world_xyz_m||!mesh)throw Error('No surface under that spot');
  if(this.items.length>=this.limit)throw Error('Sample dot limit reached ('+this.limit+'). Remove a dot first.');
  mesh.updateWorldMatrix(true,false);
  const local=new T.Vector3(...hit.world_xyz_m).applyMatrix4(mesh.matrixWorld.clone().invert());
  const item={id:++this.serial,colour:dotColour(this.palette.n++),mesh,local:local.toArray(),occluded:false,...meta};
  this.items.push(item);return item;
 }
 remove(id){const i=this.items.findIndex(d=>d.id===id);if(i<0)return false;this.items.splice(i,1);return true}
 removeLast(){return this.items.length?this.items.pop():null}
 clear(){this.items=[];this.shown=0}
 prune(){const before=this.items.length;this.items=this.items.filter(d=>d.mesh&&attached(d.mesh));return before-this.items.length}   // the object was removed from the scene (for example the track was rebuilt)
 // r61: the world point of each dot is kept from the moment it is made and only worked out again when its surface moves (16 numbers compared, nothing
 // allocated), so a trail of thousands of dots costs almost nothing per frame. worldOf(d) returns that point as a shared [x,y,z] array.
 worldOf(d){
  const o=d.mesh;if(!o)return null;const e=o.matrixWorld.elements,m=d.mw;let same=!!m;
  if(same)for(let i=0;i<16;i++)if(m[i]!==e[i]){same=false;break}
  if(!same){const[x,y,z]=d.local;d.world=[e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]];d.mw=e.slice()}
  return d.world;
 }
 // Where each dot is now. Cheap (no ray casts): states hidden / outside_view / out_of_range / occluded / visible. "occluded" comes from the last refresh().
 // only: a Set of dot ids; the other dots are skipped (r61: the trail's "show only near" passes the dots near the wheels).
 project(camera,{inLimit=()=>true,only=null}={}){
  camera.updateMatrixWorld();const inverse=camera.matrixWorldInverse.copy(camera.matrixWorld).invert(),ie=inverse.elements,eye=new T.Vector3().setFromMatrixPosition(camera.matrixWorld),out=[],p=new T.Vector3();
  const pe=camera.projectionMatrix.elements;
  for(const d of this.items){
   if(only&&!only.has(d.id))continue;
   const o=d.mesh,base={id:d.id,colour:d.colour};
   if(!o||!attached(o)||!visibleInScene(o)){out.push({...base,state:'hidden'});continue}
   const w=this.worldOf(d),z=-(ie[2]*w[0]+ie[6]*w[1]+ie[10]*w[2]+ie[14]),range=Math.hypot(w[0]-eye.x,w[1]-eye.y,w[2]-eye.z);
   if(!(z>camera.near)){out.push({...base,range_m:range,z_m:z,state:'outside_view'});continue}   // behind the camera: no projection needed
   p.set(w[0],w[1],w[2]).applyMatrix4(inverse).applyMatrix4(camera.projectionMatrix);const u=(p.x+1)/2,v=(1-p.y)/2;
   const inView=p.z<=1&&u>=0&&u<=1&&v>=0&&v<=1;
   out.push({...base,u,v,range_m:range,z_m:z,state:!inView?'outside_view':!inLimit(range,z)?'out_of_range':d.occluded?'occluded':'visible'});
  }
  return out;
 }
 // The occlusion test: a ray from the camera through the dot must hit the dot's own surface where the dot is. Anything nearer means it is hidden behind something.
 // r61: at most maxTests rays each time. A dot that was never tested goes first (a new dot is tested as soon as it comes into view), then the ones tested
 // longest ago, so every dot in view is re-tested in turn and the cost per refresh does not grow with the length of the trail. Untested dots count as shown.
 refresh(camera,query,{inLimit=()=>true,maxTests=Infinity,only=null}={}){
  let shown=0,tests=0;const byId=new Map(this.items.map(x=>[x.id,x])),stamp=++this.round,todo=[];
  for(const s of this.project(camera,{inLimit,only})){
   const d=byId.get(s.id);if(!d)continue;
   if(s.state==='visible'||s.state==='occluded')todo.push([s,d]);else d.occluded=false;
  }
  todo.sort((a,b)=>(a[1].testedAt??-1)-(b[1].testedAt??-1)||a[0].range_m-b[0].range_m);
  for(const[s,d]of todo){
   if(tests<maxTests){tests++;d.testedAt=stamp;
    const hit=query.point(camera,s.u,s.v),own=(d.mesh.userData?.original||d.mesh).uuid,tol=Math.max(.02,.015*s.range_m),loose=Math.max(.06,.03*s.range_m);
    d.occluded=!(hit&&Math.abs(hit.range_m-s.range_m)<=(hit.mesh_id===own?loose:tol));
   }
   if(!d.occluded)shown++;
  }
  this.shown=shown;return shown;
 }
}
