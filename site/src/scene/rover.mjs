import * as T from 'three';
import model from './rover.bin?url';
export async function loadRover() {
  const response=await fetch(model);
  if (!response.ok) throw Error('Rover geometry unavailable');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
export function makeRover(parts) {
  const rover=new T.Group(), wheels=[];
  for (const [index,part] of parts.entries()) {
    const group=index?new T.Group():rover;
    if(index){rover.add(group);wheels.push(group);}
    group.position.fromArray(part.pivot);
    for(const {color,vertices,normals,indices} of part.meshes) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(vertices.map(n=>n/10000),3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normals.map(n=>n/127),3));
      g.setIndex(indices);
      group.add(new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.56,metalness:.18})));
    }
  }
  return {rover,wheels};
}
