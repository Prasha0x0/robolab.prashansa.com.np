import * as T from 'three';
import {makeScan} from './scan.mjs';
import {positionCamera} from './film-camera.mjs';
import {applySurfaces} from './surfaces.mjs';
import {makeRover} from './rover.mjs';
const DEFAULTS={radius:.0675};
import {frame} from './timeline.mjs';
import {buildTrack,laneZ,startX,travel} from './track.mjs';
import samples from './ranges.json';
import meta from '../../../data/sample/metadata.json';

const navy = 0x0a1928;
const vec = (x,y,z) => new T.Vector3(x,y,z);
export function createScene(canvas, {parts,images,survey,onFrame}) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.18;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(41,1,.005,50);
  scene.background = new T.Color(navy);
  scene.fog = new T.FogExp2(scene.background,.047);
  const solids=buildTrack(scene);
  const crateParts=scene.children.filter(part=>part.userData.crateX!==undefined);
  const liveRay=new T.Raycaster();
  const [minRange,maxRange]=meta.tof.range_m;
  liveRay.far=maxRange;
  let offset=0;
  function moveCrate(value){
    offset=value;
    for(const part of crateParts){
      part.position.x=part.userData.crateX+value;
      part.updateMatrixWorld();
    }
    seek(lastTime);
  }
  const releaseTextures=applySurfaces(scene,images,renderer);
  const scan=makeScan(scene,survey);
  const {rover,wheels}=makeRover(parts);
  scene.add(rover);
  // A grazing reflection picks out the silhouette of the stationary chassis.
  rover.traverse(({material})=>{
    if(!material?.isMeshStandardMaterial)return;
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        `outgoingLight+=vec3(.12,.23,.32)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
         #include <opaque_fragment>`);
    };
  });
  const sky=new T.HemisphereLight(0xe6efff,0x718598,1);
  const key=new T.DirectionalLight(0xfff1ca,1.6);
  key.position.set(2,4,-2);
  const rim=new T.DirectionalLight(0xafdcff,1.4);
  rim.position.set(-1,2,2); scene.add(sky,key,rim);

  // Soft tyre contact and chassis occlusion, attached to the moving vehicle.
  const shadowCanvas=document.createElement('canvas'); shadowCanvas.width=shadowCanvas.height=96;
  const brush=shadowCanvas.getContext('2d'), gradient=brush.createRadialGradient(48,48,4,48,48,48);
  gradient.addColorStop(0,'rgba(1,6,12,.98)'); gradient.addColorStop(.58,'rgba(1,6,12,.8)');
  gradient.addColorStop(1,'rgba(1,6,12,0)'); brush.fillStyle=gradient; brush.fillRect(0,0,96,96);
  const shadow=new T.Mesh(new T.PlaneGeometry(.60,.48),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false
  }));
  shadow.rotation.x=-Math.PI/2; shadow.position.y=.001; rover.add(shadow);

  const lamp=new T.Mesh(new T.SphereGeometry(.005,12,8),new T.MeshBasicMaterial({color:0xffe3a1}));
  lamp.position.set(.115,.166,-.021); rover.add(lamp);
  const lampLight=new T.PointLight(0xffde90,1,.6,2);
  lampLight.position.set(.18,.21,-.08); rover.add(lampLight);
  const rays = meta.tof.mounts_source_xyz_offset_yaw.map((mount,index)=>{
    const geometry=new T.BufferGeometry(), dots=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(54),3));
    dots.setAttribute('position',new T.BufferAttribute(new Float32Array(27),3));
    const light=index===0 ? 0xffdb64 : 0xc1edff;
    const lines=new T.LineSegments(geometry,new T.LineBasicMaterial({color:light,transparent:true,depthWrite:false}));
    const hits=new T.Points(dots,new T.PointsMaterial({color:light,size:.010,transparent:true,depthWrite:false}));
    lines.frustumCulled=hits.frustumCulled=false; lines.renderOrder=1; hits.renderOrder=2; scene.add(lines,hits);
    return {mount,index,lines,hits};
  });
  const nearestGeometry=new T.BufferGeometry();
  const nearestVertices=new T.BufferAttribute(new Float32Array(6),3);
  nearestGeometry.setAttribute('position',nearestVertices);
  const nearestRay=new T.Line(nearestGeometry,new T.LineBasicMaterial({
    color:0xffe59b,transparent:true,depthWrite:false
  }));
  nearestRay.frustumCulled=false; nearestRay.renderOrder=2; scene.add(nearestRay);

  let w=1,h=1,lastTime=0;
  function seek(seconds) {
    lastTime=seconds;
    const f=frame(seconds), compact=w<=h, aspect=w/h;
    const active=f.wake*(1-f.return);
    rover.position.set(startX+travel*f.drive*(1-f.return),.004,laneZ);
    wheels.forEach(wheel=>wheel.rotation.z=-travel*f.drive*(1-f.return)/DEFAULTS.radius);
    lamp.scale.setScalar(.72+.28*active);
    lampLight.intensity=.055+.13*active;
    key.intensity=1.45+.65*active; rim.intensity=2.7-.40*active;
    const optical=positionCamera(camera,rover.position,f,aspect);
    rover.visible=optical<.96 || (f.lift>.5 && f.fold===0);
    const tick=Math.min(15,Math.max(0,Math.floor((f.t-9)*4)));
    const tickX=startX+travel*frame(9+tick/4).drive;
    let front=Infinity;
    nearestRay.visible=false;
    for (const {mount:[x,y,z,yaw],index,lines,hits} of rays) {
      lines.visible=hits.visible=f.rays>.001;
      if (!lines.visible) continue;
      lines.material.opacity=f.rays*(index===0?.55:.80); hits.material.opacity=f.rays;
      const vertices=lines.geometry.attributes.position, dots=hits.geometry.attributes.position;
      const origin=vec(rover.position.x+x,DEFAULTS.radius+.0680894+z,laneZ-y);
      let count=0;
      samples.casts[tick][index].forEach((mm,k)=>{
        const a=yaw+T.MathUtils.degToRad((k/8-.5)*25);
        if(offset!==0){
          liveRay.set(origin,vec(Math.cos(a),0,-Math.sin(a)));
          const hit=liveRay.intersectObjects(solids,false)[0];
          mm=hit ? Math.round(hit.distance*1000) : null;
        }
        if(mm!==null && (mm<minRange*1000 || mm>maxRange*1000))mm=null;
        const range=mm===null?maxRange:mm/1000;
        const end=vec((offset===0?tickX:rover.position.x)+x+Math.cos(a)*range,origin.y,origin.z-Math.sin(a)*range);
        end.lerp(origin,1-f.rays);
        vertices.setXYZ(k*2,origin.x,origin.y,origin.z); vertices.setXYZ(k*2+1,end.x,end.y,end.z);
        if(index===0 && mm!==null && mm<front){
          front=mm;
          nearestVertices.setXYZ(0,origin.x,origin.y,origin.z);
          nearestVertices.setXYZ(1,end.x,end.y,end.z);
        }
        if(mm!==null) dots.setXYZ(count++,end.x-.001*Math.cos(a),end.y,end.z+.001*Math.sin(a));
      });
      hits.geometry.setDrawRange(0,count); vertices.needsUpdate=dots.needsUpdate=true;
    }
    if(Number.isFinite(front)){
      nearestRay.visible=true; nearestRay.material.opacity=f.rays; nearestVertices.needsUpdate=true;
    }
    if(compact || f.fold===0 || f.return>0)renderer.render(scene,camera);
    else {renderer.setClearColor(navy);renderer.clear();}
    scan.draw(renderer,camera,f,h,compact);
    canvas.style.opacity=String(!compact && f.return>0?f.return:1);
    onFrame(f,{front});
  }
  function pointerRay(clientX,clientY){
    const rect=canvas.getBoundingClientRect();
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height),camera);
    return ray;
  }
  function touchesCrate(x,y){
    return pointerRay(x,y).intersectObjects(crateParts,false).length>0;
  }
  function dragPosition(x,y){
    const hit=pointerRay(x,y).ray.intersectPlane(new T.Plane(vec(0,1,0),-.19),vec());
    return hit?.x;
  }
  function resize(width,height) {
    w=Math.max(1,width); h=Math.max(1,height); renderer.setSize(w,h,false);
  }
  function dispose() {
    const geos=new Set(), mats=new Set();
    scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);if(o.material)mats.add(o.material);});
    for(const g of geos)g.dispose();
    shadow.material.map.dispose();
    for(const m of mats)m.dispose();
    scan.dispose();releaseTextures();
    renderer.dispose();
  }
  return {seek,resize,dispose,moveCrate,touchesCrate,dragPosition,
    async prepare(){await renderer.compileAsync(scene,camera);},
    setQuality({pixelRatio}){renderer.setPixelRatio(pixelRatio);}};
}
