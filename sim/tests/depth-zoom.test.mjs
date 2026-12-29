import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');

test('the renderer draws a zoomed camera image larger than the window but scissored to it',async()=>{
 const src=await read('src/render-frame.js');
 assert.match(src,/main\.clip\|\|main/);assert.match(src,/renderer\.setViewport\(main\.left,height-main\.bottom,main\.width,main\.height\)/);
 // behavioural check with a recording renderer
 const {renderDisplayFrame}=await import('../src/render-frame.js');
 const calls=[],renderer={shadowMap:{autoUpdate:true},info:{autoReset:true,reset(){}},getRenderTarget:()=>null,setRenderTarget(){},setScissorTest(on){calls.push(['test',on])},setViewport(...a){calls.push(['viewport',...a])},setScissor(...a){calls.push(['scissor',...a])},clear(){},render(){calls.push(['render'])}};
 const obj=()=>({visible:true}),scene={autoUpdate:true,updateMatrixWorld(){}},cam={aspect:1,updateProjectionMatrix(){}};
 const base={left:100,top:100,width:400,height:300,bottom:400},zoomed={left:-100,top:-50,width:800,height:600,bottom:550,clip:{left:100,top:100,width:400,height:300,right:500,bottom:400}};
 renderDisplayFrame({renderer,scene,camera:cam,robotCamera:cam,robot:obj(),path:obj(),lidar:obj(),fov:obj(),botView:true,primaryViewport:zoomed,preview:()=>null,width:1000,height:700});
 const vp=calls.find(c=>c[0]==='viewport'&&c[3]===800),sc=calls.find(c=>c[0]==='scissor');
 assert.deepEqual(vp,['viewport',-100,150,800,600],'the camera image is drawn at the zoomed size');
 assert.deepEqual(sc,['scissor',100,300,400,300],'but only the window area is painted');
 calls.length=0;renderDisplayFrame({renderer,scene,camera:cam,robotCamera:cam,robot:obj(),path:obj(),lidar:obj(),fov:obj(),botView:true,primaryViewport:base,preview:()=>null,width:1000,height:700});
 assert.deepEqual(calls.find(c=>c[0]==='scissor'),['scissor',100,300,400,300],'unzoomed behaviour is unchanged');
});
test('the depth tool maps the pointer through the zoomed rectangle and only reacts inside the visible window',async()=>{
 const tool=await read('src/depth-tool.js');
 for(const part of['zoomedViewport','zoomAt','resetView',"'wheel'","'contextmenu'","'keyup'",'depthZoomIn','depthZoomOut','depthZoomFit'])assert.ok(tool.includes(part),part);
 assert.match(tool,/c=r\?\.clip\|\|r/);assert.match(tool,/ZOOM_MAX=16/);assert.match(tool,/view\.space/);
 assert.match(tool,/if\(zoomEvent\(type,e\)\)return/);
 const measure=tool.slice(tool.indexOf(' async function measure()'),tool.indexOf(' function activateRegion'));assert.ok(measure.length>500&&!/view\.(zoom|x|y)/.test(measure),'measuring never depends on the zoom state');
 assert.match(tool,/workspace\.querySelector\('#depthZoomIn'\)/,'zoom buttons are looked up in the camera window, not the side panel');
});
test('zoom keeps the image point under the cursor fixed (same maths as the tool)',()=>{
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const base={left:100,top:100,width:400,height:300};const state={zoom:1,x:0,y:0};
 const rect=()=>{const w=base.width*state.zoom,h=base.height*state.zoom,mx=(w-base.width)/2,my=(h-base.height)/2;state.x=clamp(state.x,-mx,mx);state.y=clamp(state.y,-my,my);return{left:base.left-mx+state.x,top:base.top-my+state.y,width:w,height:h}};
 const zoomAt=(cx,cy,f)=>{const r=rect(),next=clamp(state.zoom*f,1,16),u=(cx-r.left)/r.width,v=(cy-r.top)/r.height,w=base.width*next,h=base.height*next,left=cx-u*w,top=cy-v*h;state.zoom=next;state.x=left-base.left+(w-base.width)/2;state.y=top-base.top+(h-base.height)/2};
 const uvAt=(cx,cy)=>{const r=rect();return[(cx-r.left)/r.width,(cy-r.top)/r.height]};
 const before=uvAt(180,140);zoomAt(180,140,3);const after=uvAt(180,140);
 assert.ok(Math.abs(before[0]-after[0])<1e-9&&Math.abs(before[1]-after[1])<1e-9);assert.equal(state.zoom,3);
 for(let i=0;i<20;i++)zoomAt(120,110,1.5);assert.equal(state.zoom,16);
 const r=rect();assert.ok(r.left<=base.left+1e-9&&r.left+r.width>=base.left+base.width-1e-9&&r.top<=base.top+1e-9&&r.top+r.height>=base.top+base.height-1e-9,'the image always covers the window');
 state.zoom=1;state.x=state.y=0;zoomAt(300,200,1/1.4);assert.equal(state.zoom,1,'cannot zoom out past fit');
});
