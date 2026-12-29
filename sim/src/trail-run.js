import {SampleDots} from './sample-dots.js';
// V15.10.22 r46: trail run. While it records, a dot is dropped by itself on the surface under each front wheel every `spacing` metres that wheel travels
// (so a left line and a right line of dots), and the middle of the two wheels is kept as the path. The path can then be handed to the route follower to drive the same way again.
// This class holds no DOM and no scene: the caller says where the wheels are (contacts) and how to find the surface under a point (surfaceAt).
export const TRAIL_STEPS_M=[.05,.10];
export class TrailRun{
 constructor({limit=3000,pathStep=.05,palette=null}={}){this.limit=limit;this.pathStep=pathStep;this.palette=palette;this.spacing=.10;this.reset()}
 reset(){this.dots=new SampleDots({limit:this.limit,palette:this.palette});this.state='idle';this.last={};this.seq={left:0,right:0};this.path=[];this.tip=null;this.note=''}
 start(spacing=.10){this.reset();this.spacing=spacing;this.state='recording'}
 clear(){this.reset()}
 // contacts: [{side:'left'|'right',x,z}] in world metres. surfaceAt(x,z) -> {point:[x,y,z],mesh}|null. Returns how many dots were added.
 tick(contacts,surfaceAt,t=null){   // t: the sim time now, kept on each dot and path point (r60)
  if(this.state!=='recording')return 0;
  let added=0;const by={};for(const c of contacts)by[c.side]=c;
  const place=(side,p)=>{
   const hit=surfaceAt(p.x,p.z);if(!hit)return false;                    // no surface under that wheel right now (a gap): try again next frame
   if(this.dots.count()>=this.limit){this.stop('Dot limit reached ('+this.limit+')');return false}
   this.dots.add({world_xyz_m:hit.point},hit.mesh,{side,seq:++this.seq[side],made_s:t});this.last[side]={x:p.x,z:p.z};added++;return true;
  };
  for(const c of contacts){
   let l=this.last[c.side];
   if(!l||Math.hypot(c.x-l.x,c.z-l.z)>this.spacing*25){place(c.side,c);continue}   // the first dot, or the robot was moved far at once: start again from here
   let dist=Math.hypot(c.x-l.x,c.z-l.z);
   // a dot every `spacing` metres exactly: it goes on the wheel's path where that distance was reached, not at the frame that happened to pass it
   while(dist>=this.spacing-1e-9&&this.state==='recording'){const k=this.spacing/dist;if(!place(c.side,{x:l.x+(c.x-l.x)*k,z:l.z+(c.z-l.z)*k}))break;l=this.last[c.side];dist=Math.hypot(c.x-l.x,c.z-l.z)}
  }
  if(by.left&&by.right){
   const m={x:(by.left.x+by.right.x)/2,z:(by.left.z+by.right.z)/2,t},p=this.path[this.path.length-1];
   if(!p||Math.hypot(m.x-p.x,m.z-p.z)>=this.pathStep)this.path.push(m);this.tip=m;
  }
  return added;
 }
 stop(note=''){
  if(this.state!=='recording')return;
  if(this.tip){const p=this.path[this.path.length-1];if(!p||Math.hypot(this.tip.x-p.x,this.tip.z-p.z)>1e-4)this.path.push(this.tip)}
  this.state=this.path.length>=2?'ready':'idle';this.note=note||(this.state==='idle'?'Too short: drive a little further':'');
 }
 length(){let L=0;for(let i=1;i<this.path.length;i++)L+=Math.hypot(this.path[i].x-this.path[i-1].x,this.path[i].z-this.path[i-1].z);return L}
 // the recorded centre line, thinned to about one point every `step` metres (first and last point always kept); null until a trail is ready
 route(step=.1){
  if(this.state!=='ready'||this.path.length<2)return null;
  const out=[this.path[0]];
  for(let i=1;i<this.path.length-1;i++){const p=this.path[i],q=out[out.length-1];if(Math.hypot(p.x-q.x,p.z-q.z)>=step)out.push(p)}
  const last=this.path[this.path.length-1],q=out[out.length-1];
  if(Math.hypot(last.x-q.x,last.z-q.z)<step*.5&&out.length>2)out[out.length-1]=last;else out.push(last);
  return out.map(p=>({x:p.x,z:p.z}));
 }
 summary(){return{state:this.state,dots:this.dots.count(),left:this.seq.left,right:this.seq.right,length_m:this.length(),spacing_m:this.spacing,note:this.note}}
}
