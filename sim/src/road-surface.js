// Road surfaces for the paved tracks (Build → Track → Road surface, and the garden's Objects tab).
// Photographed ambientCG sets (CC0; public/visual/ASSET_CREDITS.md) for asphalt, stone and earth; concrete is baked
// here as slabs from the photographed concrete set, with saw-cut expansion joints and a smooth, broom or tined finish.
// The track ribbon's UVs run across the track (u, 0..1 over its width) and along it (v, in metres), so every texture
// is laid at its real size. The surface is visual: heights, contacts and friction do not change with it.
import * as THREE from 'three';

export const ROADS=[
 {id:'standard',group:'',label:'Standard (painted asphalt)'},
 {id:'asphalt-fine',group:'Asphalt / bitumen / tarmac',label:'Fine dense asphalt (dark)',dir:'road/asphalt-fine',size:[2,2],tint:0xffffff,rough:.95,normal:.8},
 {id:'asphalt-coarse',group:'Asphalt / bitumen / tarmac',label:'Open-graded coarse asphalt',dir:'road/asphalt-coarse',size:[2.5,2.5],tint:0xc4c8cf,rough:1,normal:1.2},
 {id:'asphalt-worn',group:'Asphalt / bitumen / tarmac',label:'Worn grey asphalt (cracked)',dir:'road/asphalt-worn',size:[2,2],tint:0xe6e6e6,rough:1,normal:1,env:.2},
 {id:'concrete-smooth',group:'Concrete pavement',label:'Smooth concrete slabs',slab:{len:2.4,finish:'smooth',shade:.84}},
 {id:'concrete-broom',group:'Concrete pavement',label:'Broom-finish concrete',slab:{len:3,finish:'broom',shade:.74}},
 {id:'concrete-grooved',group:'Concrete pavement',label:'Grooved concrete (tined)',slab:{len:2,finish:'grooved',shade:.64}},
 {id:'cobble',group:'Cobblestone & stone block',label:'Cobblestones',dir:'road/cobble',size:[.9,.45],rough:1,normal:1.3},
 {id:'flags',group:'Cobblestone & stone block',label:'Stone flags',dir:'road/flags',size:[3.5,3.5],tint:0xb4b4b0,rough:1,normal:1.2,env:.2},
 {id:'brick',group:'Cobblestone & stone block',label:'Brick pavers (herringbone)',dir:'road/brick',size:[1.6,1.6],rough:1,normal:1.1,env:.25},
 {id:'gravel',group:'Gravel & dirt paths',label:'Loose gravel',dir:'road/gravel',size:[1.5,1.5],tint:0xd2d2d2,rough:1,normal:1.4,env:.25},
 {id:'earth',group:'Gravel & dirt paths',label:'Compacted earth',dir:'road/earth',size:[2,2],rough:1,normal:1.1,env:.2},
 {id:'mud',group:'Gravel & dirt paths',label:'Mud (wet)',dir:'road/mud',size:[2.8,2.8],tint:0x6e6258,rough:.5,normal:1.3}];
export const ROAD_IDS=ROADS.map(r=>r.id);

export function createRoads(renderer){
 const base=new URL('visual/materials/',document.baseURI).href,tl=new THREE.TextureLoader(),AN=renderer.capabilities.getMaxAnisotropy();
 const cache=new Map(),photos=new Map();
 const load=(f,srgb)=>{const t=tl.load(base+f);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=srgb?THREE.sRGBEncoding:THREE.LinearEncoding;t.anisotropy=AN;return t};
 const image=f=>{if(!photos.has(f))photos.set(f,new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=base+f}));return photos.get(f)};

 function photoMaterial(R,width){
  const rep=[width/R.size[0],1/R.size[1]],t=[load(R.dir+'/color.jpg',true),load(R.dir+'/normal.jpg',false),load(R.dir+'/roughness.jpg',false)];
  t.forEach(x=>x.repeat.set(rep[0],rep[1]));
  const m=new THREE.MeshStandardMaterial({color:R.tint??0xffffff,map:t[0],normalMap:t[1],roughnessMap:t[2],roughness:R.rough??1,metalness:0,envMapIntensity:R.env??.35});
  m.normalScale.set(R.normal??1,R.normal??1);return m}

 // a concrete slab as wide as the track and `len` long: the photographed concrete tiled at its real size (1.1 x 0.55 m),
 // a saw-cut joint at the slab's end, and the finish drawn into the colour, normal and roughness maps
 function slabMaterial(R,width){const S=R.slab,m=new THREE.MeshStandardMaterial({color:0xb8b8b4,roughness:.92,metalness:0,envMapIntensity:.3});
  Promise.all([image('concrete/color.jpg'),image('concrete/roughness.jpg')]).then(([col,rgh])=>{
   const W=1024,ppm=W/width,H=Math.min(4096,Math.round(S.len*ppm)),py=H/S.len;
   const canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return[c,c.getContext('2d')]};
   const tile=(g,im)=>{const tw=1.1*ppm,th=.55*py;for(let y=0;y<H;y+=th)for(let x=0;x<W;x+=tw)g.drawImage(im,x,y,tw,th)};
   const R1=(()=>{let a=987654;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296}})();
   const [cc,cg]=canvas(),[nc,ng]=canvas(),[rc,rg]=canvas();
   tile(cg,col);cg.fillStyle=`rgba(0,0,0,${1-S.shade})`;cg.fillRect(0,0,W,H);
   tile(rg,rgh);ng.fillStyle='rgb(128,128,255)';ng.fillRect(0,0,W,H);
   // a line across the slab (along u) at y px: dark in the colour, its two edges tilted in the normal map
   const across=(y,w,tilt,dark,rough)=>{cg.fillStyle=`rgba(20,20,22,${dark})`;cg.fillRect(0,y-w/2,W,w);
    ng.fillStyle=`rgb(128,${128+tilt},255)`;ng.fillRect(0,y-w/2-1,W,Math.max(1,w/2));ng.fillStyle=`rgb(128,${128-tilt},255)`;ng.fillRect(0,y,W,Math.max(1,w/2)+1);
    if(rough!=null){rg.fillStyle=`rgba(${rough},${rough},${rough},.6)`;rg.fillRect(0,y-w/2,W,w)}};
   if(S.finish==='broom'){   // fine, slightly wavy transverse striations from the broom
    for(let y=0;y<H;y+=1+R1()*2.2){const a=.08+R1()*.1,len=W*(.3+R1()*.7),x0=R1()*W-W*.2,wob=(R1()-.5)*4,v=R1()<.5?0:255;
     cg.strokeStyle=`rgba(${v},${v},${v},${a})`;cg.lineWidth=1.3;cg.beginPath();cg.moveTo(x0,y);cg.lineTo(x0+len,y+wob);cg.stroke();
     ng.strokeStyle=`rgba(128,${R1()<.5?168:88},255,.85)`;ng.lineWidth=1.5;ng.beginPath();ng.moveTo(x0,y);ng.lineTo(x0+len,y+wob);ng.stroke()}
    rg.fillStyle='rgba(255,255,255,.12)';rg.fillRect(0,0,W,H)}
   if(S.finish==='grooved'){const gap=.019*py,gw=Math.max(2,.004*py);   // tined grooves 3-4 mm wide, 19 mm apart
    for(let y=gap/2;y<H;y+=gap*(.85+R1()*.3))across(y,gw,30,.1,225)}
   if(S.finish==='smooth'){rg.fillStyle='rgba(0,0,0,.18)';rg.fillRect(0,0,W,H)}   // trowelled: a little smoother
   across(Math.max(7,.007*py),Math.max(9,.012*py),80,.92,250);   // the expansion joint: a 12 mm saw cut, sealed dark
   const tex=(c,srgb)=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=srgb?THREE.sRGBEncoding:THREE.LinearEncoding;t.anisotropy=AN;t.repeat.set(1,1/S.len);return t};
   m.map=tex(cc,true);m.normalMap=tex(nc,false);m.roughnessMap=tex(rc,false);m.color.set(0xffffff);m.roughness=1;m.normalScale.set(1,1);m.needsUpdate=true}).catch(e=>console.warn('concrete road textures',e));
  return m}

 // the material for a road id at a track width (cached; the textures are shared by every ribbon of the track)
 function material(id,width){const R=ROADS.find(r=>r.id===id);if(!R||R.id==='standard')return null;
  const key=id+'|'+width.toFixed(3);if(!cache.has(key))cache.set(key,R.slab?slabMaterial(R,width):photoMaterial(R,width));return cache.get(key)}
 return{material}}
