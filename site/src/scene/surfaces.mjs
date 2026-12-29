import * as T from 'three';
const sources=import.meta.glob('./surfaces/*.webp',{eager:true,query:'?url',import:'default'});

export async function loadSurfaceImages() {
  const images=await Promise.all(Object.entries(sources).map(async ([path,url])=>{
    const image=new Image();
    image.src=url;
    await image.decode();
    return [path.split('/').pop().replace('.webp',''),image];
  }));
  return Object.fromEntries(images);
}

export function applySurfaces(room,images,renderer) {
  const maps=new Map();
  const treated=new Set();
  function texture(name,channel) {
    const key=name+'-'+channel;
    if(!maps.has(key)){
      const t=new T.Texture(images[key]);
      t.wrapS=t.wrapT=T.RepeatWrapping;
      t.colorSpace=channel==='color'?T.SRGBColorSpace:T.NoColorSpace;
      t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate=true;
      maps.set(key,t);
    }
    return maps.get(key);
  }
  room.traverse(({material})=>{
    const name=material?.userData.surface;
    if(!name || treated.has(material))return;
    treated.add(material);
    material.map=texture(name,'color');
    if(name==='wood'){
      material.bumpMap=material.map;material.bumpScale=.001;
    }else{
      material.normalMap=texture(name,'normal');
      material.normalScale.setScalar(name==='steel'?.38:.68);
    }
    material.roughness=name==='steel'?.48:.88;
    material.metalness=name==='steel'?.28:0;
  });
  return ()=>maps.forEach(t=>t.dispose());
}
