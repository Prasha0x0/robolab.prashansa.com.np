export const CRATE_WOOD={
 oak:{sw:'#d1a46a',stops:['#d8ad74','#cc9f64','#bd9158'],grain:'120,80,40',seam:'85,55,25'},
 pine:{sw:'#e0c28e',stops:['#e6cb9b','#dcbc86','#cfae76'],grain:'130,95,50',seam:'100,70,35'},
 walnut:{sw:'#5d4028',stops:['#6b4a2c','#5c3d22','#4e331c'],grain:'28,17,8',seam:'15,8,3'},
 white:{sw:'#eeece6',stops:['#f2f0ea','#e9e6df','#e0ddd5'],grain:'190,185,175',seam:'150,145,135',paint:1},
 grey:{sw:'#6a6d72',stops:['#74777c','#6a6d72','#5f6267'],grain:'30,30,32',seam:'20,20,22',paint:1}};

export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// Paint the obstacle box one board at a time. The frame reuses the same
// random stream after the panel, so the order of draws matters.
export function paintCratePanel(finish,rows,random) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),rowHeight=canvas.height/rows;
  for(let row=0;row<rows;row++){
    const y0=row*rowHeight,seam=(.25+random()*.5)*canvas.width;
    for(const [left,right] of [[0,seam],[seam,canvas.width]]){
      const tint=(random()-.5)*.12;
      const gradient=ctx.createLinearGradient(0,y0,0,y0+rowHeight);
      finish.stops.forEach((stop,i)=>gradient.addColorStop(i/2,stop));
      ctx.fillStyle=gradient;ctx.fillRect(left,y0,right-left,rowHeight);
      ctx.fillStyle=tint>0?`rgba(255,255,255,${tint})`:`rgba(0,0,0,${-tint})`;
      ctx.fillRect(left,y0,right-left,rowHeight);
      for(let i=0;i<Math.max(4,Math.floor(rowHeight/6));i++){
        ctx.strokeStyle=`rgba(${finish.grain},${.04+random()*(finish.paint ? .03 : .15)})`;
        ctx.lineWidth=.5+random()*1.4;
        let y=y0+random()*rowHeight;
        ctx.beginPath();ctx.moveTo(left,y);
        for(let x=left;x<=right;x+=30){
          y+=(random()-.5)*2.2;ctx.lineTo(x,Math.min(y0+rowHeight,Math.max(y0,y)));
        }
        ctx.stroke();
      }
    }
    ctx.strokeStyle=`rgba(${finish.seam},0.6)`;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(seam,y0);ctx.lineTo(seam,y0+rowHeight);ctx.stroke();
    ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,y0);ctx.lineTo(canvas.width,y0);ctx.stroke();
  }
  return canvas;
}
