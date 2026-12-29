// Export the simulator model in its rest pose, retaining the four wheel pivots.
import * as T from 'three';
import {gzipSync} from 'node:zlib';
import {writeFile} from 'node:fs/promises';
import {DEFAULTS} from '../src/dynamics.js';
import {populateRoverVisual} from '../src/visual-models.js';

const model = new T.Group(), wheels = [];
populateRoverVisual(model,DEFAULTS,wheels);
model.updateMatrixWorld(true);
const parts = [model,...wheels].map(group=>({pivot:group.position.toArray(),meshes:[]}));
model.traverse(mesh=>{
  if (!mesh.isMesh) return;
  let parent=mesh;
  while (parent!==model && !wheels.includes(parent)) parent=parent.parent;
  const group=parts[[model,...wheels].indexOf(parent)];
  const local=new T.Matrix4().copy(parent.matrixWorld).invert().multiply(mesh.matrixWorld);
  const geometry=mesh.geometry, attr=geometry.attributes;
  const vertices=[], normals=[], indices=[], seen=new Map();
  const count=mesh.isInstancedMesh?mesh.count:1;
  for(let i=0;i<count;i++) {
    const mat=local.clone();
    if(mesh.isInstancedMesh){const instance=new T.Matrix4();mesh.getMatrixAt(i,instance);mat.multiply(instance);}
    const normalMat=new T.Matrix3().getNormalMatrix(mat), lookup=[];
    for(let v=0;v<attr.position.count;v++){
      const xyz=new T.Vector3().fromBufferAttribute(attr.position,v).applyMatrix4(mat).toArray().map(n=>Math.round(n*10000));
      const normal=new T.Vector3().fromBufferAttribute(attr.normal,v).applyNormalMatrix(normalMat).toArray().map(n=>Math.round(n*127));
      const key=[...xyz,...normal].join(',');
      if(!seen.has(key)){seen.set(key,vertices.length/3);vertices.push(...xyz);normals.push(...normal);}
      lookup.push(seen.get(key));
    }
    if(geometry.index)for(const k of geometry.index.array)indices.push(lookup[k]);
    else indices.push(...lookup);
  }
  group.meshes.push({color:mesh.material.color.getHex(),vertices,normals,indices});
});
await writeFile(new URL('../../site/src/scene/rover.bin',import.meta.url),gzipSync(JSON.stringify(parts),{level:9}));
