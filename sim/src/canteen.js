import * as T from 'three';
import {startIndoorRoom} from './main.js';
import {buildHall} from './canteen-layout.js';

async function posedFigure(name){
  const response=await fetch(new URL('visual/humans/'+name+'-canteen.bin',document.baseURI));
  if(!response.ok)throw Error('Could not load dining room figure');
  const data=await response.arrayBuffer(), [count,indices,changed]=new Uint32Array(data,0,3);
  const xyz=new Int16Array(data,12,count*3), rgb=new Uint8Array(data,12+count*6,count*3);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(Array.from(xyz,n=>n/1000),3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(Array.from(rgb,n=>(n/255)**2.2),3));
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(data.slice(12+count*9,12+count*9+indices*2),0,indices),1));
  if(changed){
    const delta=new Float32Array(count*3);
    const pose=new Int16Array(data.slice(12+count*9+indices*2));
    for(let i=0;i<pose.length;i+=4){
      for(let j=0;j<3;j++)delta[pose[i]*3+j]=pose[i+j+1]/1000;
    }
    geometry.morphTargetsRelative=true;
    geometry.morphAttributes.position=[new T.BufferAttribute(delta,3)];
  }
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({morphTargets:!!changed,vertexColors:true,roughness:.92,side:T.DoubleSide});
  material.userData.humanMaterial=true;
  return new T.Mesh(geometry,material);
}

const loader=new T.TextureLoader();
const surfaces={};
for(const role of ['tile','wood','metal','plaster','fabric']){
  const map=loader.load(new URL('visual/materials/'+role+'/color.jpg',document.baseURI).href);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.encoding=T.sRGBEncoding;
  surfaces[role]=map;
}
export const roomReady=Promise.all(['sam','maya','researcher'].map(posedFigure))
  .then(figures=>startIndoorRoom(context=>buildHall(context,figures,surfaces)));
