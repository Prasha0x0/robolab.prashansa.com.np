import * as T from 'three';
import meta from '../../../data/sample/metadata.json';
import ranges from './ranges.json';
import surveyUrl from './lift.bin?url';
import {laneZ} from './track.mjs';
import {lensX,lensHeight,overview,scanEye,scanTarget} from './scan-camera.mjs';
import {ease} from './timeline.mjs';

export async function loadSurvey() {
  const response=await fetch(surveyUrl);
  if(!response.ok)throw Error('Track survey unavailable');
  const decoded=new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
  return new Uint16Array(await decoded.arrayBuffer());
}

// Retain one world position per actual return. Moving the viewer does not
// change the return's location or the depth used to colour it.
function pointGeometry(cols,rows,depth,unproject) {
  const positions=[],point=new T.Vector3();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const d=depth[j*cols+i]/1000;
    if(!d)continue;
    unproject((i+.5)/cols,(j+.5)/rows,d,point);
    positions.push(point.x,point.y,point.z);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  return geometry;
}

const projection=`
  uniform float fold;
  uniform vec2 anchor;
  varying float depth;
  vec4 projectReturn(vec4 world){
    depth=world.x - (${lensX.toFixed(6)});
    vec4 clip=projectionMatrix*viewMatrix*world;
    clip.xy=mix(clip.xy,anchor*clip.w,fold);
    return clip;
  }
`;
const palette=`
  varying float depth;
  vec3 distanceInk(){
    vec3 nearInk=vec3(1.0,.64,.22);
    vec3 middle=vec3(.72,.84,.76);
    vec3 farInk=vec3(.28,.70,.96);
    return mix(mix(nearInk,middle,smoothstep(.22,1.22,depth)),
               farInk,smoothstep(1.22,3.,depth));
  }
`;

export function makeScan(room,survey) {
  const layer=new T.Scene();
  const fold={value:0},anchor={value:new T.Vector2()},strength={value:0};
  const surface=new T.ShaderMaterial({
    transparent:true,depthWrite:true,uniforms:{fold,anchor,strength},
    vertexShader:projection+`
      varying vec3 face;
      void main(){
        mat4 transform=modelMatrix;
        #ifdef USE_INSTANCING
          transform=transform*instanceMatrix;
        #endif
        face=normalize(mat3(transform)*normal);
        gl_Position=projectReturn(transform*vec4(position,1.));
      }`,
    fragmentShader:palette+`
      uniform float strength;
      varying vec3 face;
      void main(){
        float light=.24+.29*max(dot(normalize(face),normalize(vec3(-.86,.52,-.37))),0.);
        float interval=depth*4.;
        float contour=1.-smoothstep(.0,max(.02,fwidth(interval)*1.2),abs(fract(interval+.5)-.5));
        vec3 ink=mix(vec3(.037,.085,.127),distanceInk(),light+contour*.12);
        gl_FragColor=vec4(ink,strength);
      }`
  });
  room.traverse(object=>{
    if(!object.isMesh)return;
    const copy=object.clone(false);
    copy.material=surface;copy.matrixAutoUpdate=false;
    copy.matrix.copy(object.matrixWorld);layer.add(copy);
  });

  function addCloud(geometry) {
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{fold,anchor,alpha:{value:0},diameter:{value:1}},
      vertexShader:projection+`
        uniform float diameter;
        void main(){
          gl_Position=projectReturn(vec4(position,1.));
          gl_Position.z-=.00012*gl_Position.w;
          gl_PointSize=diameter*(1.-.65*fold);
        }`,
      fragmentShader:palette+`
        uniform float alpha;
        void main(){
          float radius=length(gl_PointCoord-.5);
          if(radius>.5)discard;
          gl_FragColor=vec4(distanceInk(),alpha*(1.-smoothstep(.33,.5,radius)));
        }`
    });
    const cloud=new T.Points(geometry,material);
    cloud.renderOrder=1;layer.add(cloud);
    return material;
  }
  const {width,height,fx,fy,cx,cy}=meta.camera;
  const onboard=addCloud(pointGeometry(ranges.cols,ranges.rows,ranges.depth,(u,v,d,p)=>{
    p.set(lensX+d,lensHeight+(cy-v*height)*d/fy,laneZ+(u*width-cx)*d/fx);
  }));
  const surveyCam=new T.PerspectiveCamera(overview.fov,overview.aspect,.005,24);
  surveyCam.position.fromArray(scanEye(1));
  surveyCam.lookAt(new T.Vector3(...scanTarget));surveyCam.updateMatrixWorld();
  const halfHeight=Math.tan(T.MathUtils.degToRad(overview.fov/2));
  const lifted=addCloud(pointGeometry(overview.cols,overview.rows,survey,(u,v,d,p)=>{
    p.set((2*u-1)*halfHeight*overview.aspect*d,(1-2*v)*halfHeight*d,-d)
      .applyMatrix4(surveyCam.matrixWorld);
  }));

  function draw(renderer,camera,f,height,compact){
    const enter=ease(f.t,15.7,16.55);
    if(!enter || f.fold===1)return;
    fold.value=f.fold;anchor.value.set(compact?0:.42,compact?.38:.02);
    strength.value=enter*(1-ease(f.fold,.75,1));
    onboard.uniforms.alpha.value=enter*(1-.44*f.lift)*(1-f.fold);
    lifted.uniforms.alpha.value=ease(f.lift,.04,.72)*.93*(1-f.fold);
    const pixels=renderer.getPixelRatio()*height;
    onboard.uniforms.diameter.value=Math.max(1.5,pixels/ranges.rows*.36);
    lifted.uniforms.diameter.value=Math.max(1.5,pixels/overview.rows*.78);
    renderer.autoClear=false;
    if(f.fold>0)renderer.clearDepth();
    renderer.render(layer,camera);renderer.autoClear=true;
  }
  function dispose(){
    for(const object of layer.children){
      if(object.isPoints)object.geometry.dispose();
      if(object.isInstancedMesh)object.dispose();
    }
    surface.dispose();onboard.dispose();lifted.dispose();
  }
  return {draw,dispose};
}
