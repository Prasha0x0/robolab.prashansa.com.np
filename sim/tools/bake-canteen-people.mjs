// Bake small rigid meshes for the fixed diners and server. Their source GLBs
// remain available in the studio for users who want the full articulated rigs.
import {writeFileSync} from 'node:fs';
import * as T from 'three';
import {parseGeometry,glbParts} from './human-gltf-tools.mjs';
import {prepareHumans,createRealisticHuman} from '../src/realistic-human.js';
import {createRequire} from 'node:module';
const sharp=createRequire(new URL('../../site/package.json',import.meta.url))('sharp');

for (const id of ['sam','maya','researcher']) {
  const path='public/visual/humans/'+id+'.glb';
  const gltf=await parseGeometry(path);
  let root=gltf.scene;
  if(id!=='researcher'){
    await prepareHumans({ids:[id],loader:{loadAsync:async()=>gltf},baseURL:'https://offline.invalid/'});
    const h=createRealisticHuman({character:id});
    h.sit(.47);
    root=h.g;
  }else{
    const bounds=new T.Box3().setFromObject(root);
    root.scale.multiplyScalar(1.76/(bounds.max.y-bounds.min.y));
    root.position.y-=new T.Box3().setFromObject(root).min.y;
  }
  root.updateMatrixWorld(true);
  const {doc,binary}=glbParts(path), maps=new Map();
  for(const mat of doc.materials){
    const tex=mat.pbrMetallicRoughness?.baseColorTexture;
    if(!tex)continue;
    const view=doc.bufferViews[doc.images[doc.textures[tex.index].source].bufferView];
    maps.set(mat.name,await sharp(binary.subarray(view.byteOffset,view.byteOffset+view.byteLength)).removeAlpha().toColourspace('srgb').resize(256,256).raw().toBuffer());
  }
  const points=[],colors=[],triangles=[],v=new T.Vector3();
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const geo=mesh.geometry,pos=geo.attributes.position,uv=geo.attributes.uv;
    const cells=new Map(),ids=[],map=maps.get(mesh.material.name);
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);if(mesh.isSkinnedMesh)mesh.boneTransform(i,v);v.applyMatrix4(mesh.matrixWorld);
      const key=[v.x,v.y,v.z].map(n=>Math.round(n*65)).join(',');
      if(!cells.has(key)){
        cells.set(key,points.length/3);points.push(v.x,v.y,v.z);
        const idx=uv?3*(Math.min(255,Math.floor(((uv.getY(i)%1+1)%1)*256))*256+Math.floor(((uv.getX(i)%1+1)%1)*256)):0;
        colors.push(...(map?map.subarray(idx,idx+3):mesh.material.color.toArray().map(n=>Math.round(255*n))));
      }
      ids.push(cells.get(key));
    }
    const index=geo.index?.array??ids.map((_,i)=>i);
    for(let i=0;i<index.length;i+=3){
      const a=ids[index[i]],b=ids[index[i+1]],c=ids[index[i+2]];
      if(a!==b&&b!==c&&a!==c)triangles.push(a,b,c);
    }
  });
  // millimetre coordinates, sRGB and triangle indices.
  const head=new Uint32Array([points.length/3,triangles.length]);
  if(points.length/3>=65536)throw Error('Too many vertices');
  const packed=Buffer.concat([head,new Uint8Array(Int16Array.from(points,n=>Math.round(n*1000)).buffer),Uint8Array.from(colors),new Uint8Array(Uint16Array.from(triangles).buffer)].map(b=>Buffer.from(b.buffer)));
  writeFileSync('public/visual/humans/'+id+'-canteen.bin',packed);
  console.log(id,points.length/3,triangles.length/3,packed.length);
}
