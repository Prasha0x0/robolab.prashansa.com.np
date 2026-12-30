// Inspect the matrices used for an actual scene draw. A highlighted button
// alone cannot tell us whether the renderer switched away from the bot lens.
export async function checkRoomViews(page,room){
  await page.evaluate(async(room)=>{
    const canvas=document.querySelector('#simScene > canvas');
    const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
    const draw=gl.drawElements;
    let receive;
    gl.drawElements=function(...args){
      if(receive && !gl.getParameter(gl.FRAMEBUFFER_BINDING)){
        const program=gl.getParameter(gl.CURRENT_PROGRAM);
        const projection=gl.getUniformLocation(program,'projectionMatrix'),view=gl.getUniformLocation(program,'viewMatrix');
        if(projection&&view){
          const p=gl.getUniform(program,projection),v=gl.getUniform(program,view);
          if(p[11]===-1){
            // Invert the rigid view transform to recover the eye and the
            // horizontal direction in which the camera is looking.
            const eyeX=-(v[0]*v[12]+v[1]*v[13]+v[2]*v[14]);
            const eyeZ=-(v[8]*v[12]+v[9]*v[13]+v[10]*v[14]);
            receive({fov:Math.round(2*Math.atan(1/p[5])*180/Math.PI),down:v[6],
              eyeX,eyeZ,forwardX:-v[2],forwardZ:-v[10]});
            receive=null;
          }
        }
      }
      return draw.apply(gl,args);
    };
    const ids={O:'bIso',T:'bTop',F:'bFollow',C:'bChase',B:'bCam'};
    const keys={O:'Digit1',T:'Digit2',F:'Digit3',C:'KeyG',B:'KeyB'};
    // Euler circuit: each ordered pair of distinct views occurs once.
    const tour='OTOFOCOBTFTCTBFCFBCBO';
    try{
      for(const keyboard of [false,true]){
        document.getElementById('bIso').click();
        for(let i=1;i<tour.length;i++){
          const target=tour[i],id=ids[target];
          if(keyboard)window.dispatchEvent(new KeyboardEvent('keydown',{code:keys[target],bubbles:true}));
          else document.getElementById(id).click();
          const frame=await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('No scene draw after '+id)),5000);
            receive=value=>{clearTimeout(timer);resolve(value)};
          });
          const selected=Object.values(ids).filter(k=>document.getElementById(k).classList.contains('on'));
          const [rx,ry]=document.getElementById('sPos').textContent.split(',').map(Number);
          const overview=target==='T'||target==='O';
          const tx=overview?0:rx,tz=overview?(room==='apartment'?4:0):-ry;
          const horizontal=Math.hypot(frame.forwardX,frame.forwardZ);
          const miss=Math.abs((tx-frame.eyeX)*frame.forwardZ-(tz-frame.eyeZ)*frame.forwardX)/horizontal;
          const yaw=parseFloat(document.getElementById('sHead').textContent)*Math.PI/180;
          const alignment=(frame.forwardX*Math.cos(yaw)-frame.forwardZ*Math.sin(yaw))/horizontal;
          if(selected.join()!==id || frame.fov!==(target==='B'?70:50) ||
             (target==='T')!==(frame.down>.96) || (target!=='B'&&miss>.1) ||
             (target==='C'&&alignment<.99)){
            throw Error(tour[i-1]+' to '+target+' by '+(keyboard?'key':'button')+' drew '+JSON.stringify(frame)+' with '+selected);
          }
        }
      }
    }finally{gl.drawElements=draw}
  },room);
  console.log(room,'passed all 20 directed view changes by button and by shortcut');
}
