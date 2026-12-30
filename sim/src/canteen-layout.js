import * as T from 'three';
import {makeHuman} from './human.js';
import {createFurniture} from './visual-models.js';
import {fixtures,queuePosts,route,tables,walkers as crossings,zones} from './canteen-plan.js';

export function buildHall({scene,grp,wall,obstacles,fixed,cx},figures,surfaces){
  const tex=surfaces.tile;
  const materials=new Map(), geometries=new Map();
  function material(color,surface){
    const key=color+'-'+surface;
    if(!materials.has(key)){
      const m=new T.MeshStandardMaterial({color,roughness:surface==='metal'?.36:.78,metalness:surface==='metal'?.55:0});
      m.userData.surface=surface||'paint';materials.set(key,m);
    }
    return materials.get(key);
  }
  function group(label,x,z,movable=false){
    const g=grp(x,z);g.userData.label=label;
    if(!movable)fixed.push(g);
    return g;
  }
  function piece(g,geometry,m,x,y,z,solid=true){
    const o=new T.Mesh(geometry,m);o.position.set(x,y,z);g.add(o);
    o.receiveShadow=true;if(solid){obstacles.push(o);o.castShadow=true}
    return o;
  }
  function block(g,w,h,d,x,y,z,color,surface,solid=true){
    const key=[w,h,d].join('/');
    if(!geometries.has(key))geometries.set(key,new T.BoxGeometry(w,h,d));
    return piece(g,geometries.get(key),material(color,surface),x,y,z,solid);
  }
  const teal=0x326b61,cream=0xf1e5cb,steel=0xb8c5c2,ink=0x293c38,oak=0xb47b48;
  function sign(g,title,subtitle,w,h,x,y,z,bg='#214d43'){
    const map=cx(768,Math.round(768*h/w),(c,W,H)=>{
      c.fillStyle=bg;c.fillRect(0,0,W,H);c.fillStyle='#efc279';c.fillRect(W*.035,H*.20,W*.012,H*.62);
      c.fillStyle='#fff2d9';c.font='bold '+Math.floor(H*.35)+'px sans-serif';c.fillText(title,W*.075,H*.48,W*.86);
      c.font=Math.floor(H*.22)+'px sans-serif';c.fillText(subtitle,W*.075,H*.81,W*.86);
    });
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    panel.position.set(x,y,z);g.add(panel);
  }
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(9,6);tex.encoding=T.sRGBEncoding;
  const floor=new T.Mesh(new T.PlaneGeometry(18,12),new T.MeshStandardMaterial({map:tex,color:0xf5ddc1,roughness:.72}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const grid=new T.GridHelper(18,18);grid.scale.z=2/3;grid.visible=false;scene.add(grid);
  wall(18.2,.16,0,-6.08);wall(.16,12,9.08,0);
  for(const z of [-3.55,3.55])wall(.16,4.9,-9.08,z);
  // Four banks of south-facing windows, with a low sill along the full wall.
  const windows=group('window wall',0,6);
  block(windows,18,.68,.15,0,.34,0,teal);
  block(windows,18,.09,.22,0,.71,0,cream);
  const CURT=[];
  for(const x of [-6.75,-2.25,2.25,6.75]){
    const frame=new T.Group();frame.position.x=x;frame.rotation.y=Math.PI/2;windows.add(frame);
    block(frame,.13,1.76,.12,0,1.58,-2.18,cream);
    block(frame,.13,.12,4.5,0,2.4,0,cream);
    for(const at of [-1.12,0,1.12])block(frame,.08,1.68,.045,0,1.54,at,cream);
    const glass=piece(frame,new T.BoxGeometry(.025,1.64,4.35),new T.MeshBasicMaterial({color:0xadcccb,transparent:true,opacity:.17,depthWrite:false}),0,1.55,0);
    glass.userData.glass=true;glass.castShadow=false;
    for(const side of [-1,1]){
      const geo=new T.PlaneGeometry(1.8,1.68,28,1);geo.rotateY(Math.PI/2);
      const pos=geo.attributes.position;for(let i=0;i<pos.count;i++){pos.setX(i,.043*Math.cos(i*.89));pos.setZ(i,pos.getZ(i)*.32)}
      const cloth=material(0xc47946,'fabric').clone();cloth.side=T.DoubleSide;
      const curtain=piece(frame,geo,cloth,.12,1.53,side*1.94,false);
      curtain.userData.curtainSpan=2.22;curtain.userData.curtainCenter=1.11;
      const tie=block(frame,.12,.05,.55,.12,1.45,side*1.94,oak,'wood',false);
      CURT.push([curtain,tie]);
    }
  }
  const portion=new T.IcosahedronGeometry(.10,0);
  const bulbs=[],diners=[];
  function fixtureModel(id,g){
    const model=createFurniture(id);
    for(const mesh of [...model.children]){
      g.add(mesh);
      if(mesh.isMesh)obstacles.push(mesh);
    }
  }
  for(const [name,x,z,w,d] of fixtures){
    const g=group(name,x,z,name==='prep table');
    if(name==='serving counter'){
      block(g,w,.86,d,0,.43,0,teal);block(g,w+.05,.065,d+.06,0,.89,0,steel,'metal');
      for(let i=0;i<6;i++){
        const at=-3.24+i*1.29;
        block(g,1.09,.045,.67,at,.94,0,steel,'metal',false);
        block(g,.98,.028,.56,at,.97,0,[0xf2d398,0xe19c44,0x8ca94e,0xb05d38,0xe7bb66,0x9d4532][i],null,false);
        for(let j=0;j<9;j++){
          const food=piece(g,portion,material([0xf3deb2,0xe19736,0x719642,0xbb683d,0xe2aa50,0xb35436][i]),at-.33+(j%3)*.28,.987,Math.floor(j/3)*.15-.15,false);
          food.scale.set(1.25,.39,.76);
        }
        block(g,1.12,.51,.014,at,.45,d/2+.014,cream,null,false);
      }
      for(const at of [-3.75,0,3.75])block(g,.034,.59,.034,at,1.2,.38,steel,'metal');
      const guard=piece(g,new T.BoxGeometry(w,.4,.02),new T.MeshStandardMaterial({color:0xcde0df,transparent:true,opacity:.24}),0,1.35,.38,false);guard.rotation.x=-.13;
      block(g,w,.045,.12,0,.8,.56,steel,'metal');
      for(const post of [-2.23,2.23])block(g,.045,1.09,.045,post,1.47,-.5,steel,'metal',false);
      sign(g,'LUNCH SERVICE','Rice   /   Lentils   /   Seasonal vegetables',4.65,.72,0,2.01,-.48);
    }else if(name==='till'){
      block(g,w,.88,d,0,.44,0,teal);block(g,w+.06,.06,d+.05,0,.91,0,oak,'wood');
      block(g,.41,.06,.32,-.28,.97,.05,ink);block(g,.36,.26,.04,-.28,1.12,-.05,ink);
      sign(g,'CASHIER','Pay here',1.08,.35,0,.58,.409);
    }else if(name.endsWith('machine')){
      const drinks=name==='drinks machine';
      block(g,w,1.95,d,0,.975,0,drinks?teal:0xa6543b);
      block(g,.67,1.05,.04,-.08,1.12,.41,ink);
      for(let r=0;r<4;r++)for(let c=0;c<4;c++)block(g,.093,.15,.035,-.31+.15*c,.76+.24*r,.445,[0xe4b35e,0xb15537,0x89aa83,cream][(r+c)%4],null,false);
      block(g,.46,.14,.03,-.05,.33,.414,ink);
      sign(g,drinks?'DRINKS':'SNACKS','Select below',.8,.29,0,1.76,.411);
    }else fixtureModel({'oven range':'oven-range','refrigerator':'refrigerator','sink cabinet':'kitchen-counter','prep table':'dining-table'}[name],g);
  }
  // The tile dado and open shelves face the pass. Keep the middle of
  // the kitchen clear for a route from the entrance to the till.
  const kitchen=group('kitchen shelves',0,-5.90);
  block(kitchen,17.8,1.30,.06,0,.65,0,0x85ab96);
  for(const y of [.26,.52,.78,1.04,1.30])block(kitchen,17.8,.012,.01,0,y,.035,cream,null,false);
  for(let i=0;i<34;i++)block(kitchen,.01,1.30,.01,-8.7+i*.52,.65,.036,cream,null,false);
  for(const start of [-6.4,-.9,4.8]){
    block(kitchen,2.1,.055,.27,start,1.55,.16,oak,'wood',false);
    for(let j=0;j<7;j++){
      const jar=piece(kitchen,new T.CylinderGeometry(.07,.07,.18,12),material([cream,0xb37849,0x87976d][j%3]),start-.81+j*.26,1.66,.17,false);
      block(kitchen,.13,.025,.13,jar.position.x,1.76,.17,ink,null,false);
    }
  }
  sign(kitchen,'SCHOOL KITCHEN','Fresh from the morning prep',2.2,.42,2.08,2.00,.04);
  const hood=new T.Group();hood.position.set(-4.1,0,-5.09);scene.add(hood);
  block(hood,1.32,.21,.76,0,1.95,0,steel,'metal',false);
  block(hood,.42,.53,.38,0,2.29,-.1,steel,'metal',false);
  const posts=group('queue rail',0,-1.28);
  for(const x of queuePosts){
    piece(posts,new T.CylinderGeometry(.145,.16,.055,16),material(ink),x,.028,0);
    block(posts,.042,.9,.042,x,.48,0,steel,'metal');
  }
  block(posts,8,.06,.028,-1.2,.84,0,0x95513e);
  // Instances are local to each table. The physical chairs use their own
  // coordinates so a range ray or a task never sees a box across the aisle.
  const chair=createFurniture('dining-chair'), table=createFurniture('dining-table');
  const chairContact=new T.MeshBasicMaterial({visible:false});
  const chairParts=chair.children.filter(o=>o.isMesh);
  const trays=new T.BoxGeometry(.38,.023,.27), saucers=new T.CylinderGeometry(.10,.083,.018,20);
  function instances(g,geometry,mat,poses){
    const mesh=new T.InstancedMesh(geometry,mat,poses.length);
    poses.forEach(([x,y,z,angle=0],i)=>{
      const m=new T.Matrix4().makeRotationY(angle);m.setPosition(x,y,z);mesh.setMatrixAt(i,m);
    });
    mesh.frustumCulled=false;g.add(mesh);return mesh;
  }
  tables.forEach(({x,z},index)=>{
    const g=group('dining table '+(index+1),x,z);
    g.userData.diningSet=true;
    const top=table.clone();g.add(top);top.traverse(o=>{if(o.isMesh)obstacles.push(o)});
    const seats=[],places=[];
    for(const side of [-1,1])for(const offset of [-.49,.49]){
      seats.push([offset,0,side*.73,side>0?Math.PI:0]);places.push([offset,.778,side*.195]);
      const anchor=new T.Group();anchor.position.set(offset,0,side*.73);anchor.rotation.y=side>0?Math.PI:0;
      anchor.userData.catalog_id='dining-chair';g.add(anchor);
      for(const [w,h,d,px,py,pz] of [[.435,.055,.42,0,.445,0],[.42,.34,.045,0,.70,-.19],
        ...[-.17,.17].flatMap(a=>[-.16,.17].map(b=>[.032,.44,.032,a,.22,b]))]){
        const contact=block(anchor,w,h,d,px,py,pz,ink);
        contact.material=chairContact;contact.castShadow=false;contact.userData.noBatch=true;
      }
    }
    for(const p of chairParts)instances(g,p.geometry,p.material,seats);
    instances(g,trays,material(0xad6651),places);instances(g,saucers,material(cream),places.map(([a,y,b])=>[a-.05,y+.018,b]));
    instances(g,new T.CylinderGeometry(.033,.03,.077,12),material(teal),places.map(([a,y,b])=>[a+.12,y+.045,b]));
    const diner=figures[index%2].clone(),side=index%3===0?1:-1;
    diner.position.set(index%2?.49:-.49,0,side*.73);diner.rotation.y=side*Math.PI/2;
    diner.userData={human:true,seated:true,label:'seated diner'};g.add(diner);obstacles.push(diner);diners.push(diner);
    // Shallow enamel shades with a pale inner diffuser.
    const pendant=new T.Group();pendant.position.set(x,0,z);scene.add(pendant);
    const shade=piece(pendant,new T.CylinderGeometry(.09,.32,.19,24),material(teal),0,2.22,0,false);
    piece(pendant,new T.CylinderGeometry(.30,.30,.012,24),material(0xffdfab),0,2.12,0,false);
    shade.userData.noContact=true;
    bulbs.push({name:'table '+(index+1),x,z,y:2.1});
  });
  const server=group('lunch server',-2,-4.04);server.add(figures[2]);obstacles.push(figures[2]);
  const cart=group('tray trolley',-6.9,2.68);
  for(const y of [.2,.75])block(cart,.72,.05,.48,0,y,0,steel,'metal');
  for(const x of [-.32,.32])for(const z of [-.2,.2]){
    block(cart,.035,.62,.035,x,.47,z,steel,'metal');
    const wheel=piece(cart,new T.CylinderGeometry(.07,.07,.045,12),material(ink),x,.08,z);wheel.rotation.x=Math.PI/2;
  }
  instances(cart,trays,material(teal),Array.from({length:7},(_,i)=>[0,.79+i*.026,0]));
  const bin=group('tray return',7.65,5.4,true);block(bin,.65,.91,.52,0,.455,0,teal);block(bin,.68,.04,.55,0,.93,0,oak,'wood');sign(bin,'TRAYS','Return here',.5,.28,0,.63,.265);
  const door=group('entrance door',-8.96,0);
  const pane=piece(door,new T.BoxGeometry(.045,2.15,2.1),new T.MeshStandardMaterial({color:0xa6cdd3,transparent:true,opacity:.30}),0,1.075,0);
  for(const z of [-1.02,1.02])block(door,.06,2.16,.045,0,1.08,z,steel,'metal');
  pane.castShadow=false;door.userData.o=0;
  const listener=new T.Vector3();
  const entrance=new T.Group();scene.add(entrance);entrance.position.x=-8.96;
  for(const z of [-1.085,1.085])block(entrance,.12,2.30,.065,0,1.15,z,teal);
  block(entrance,.12,.21,2.24,0,2.25,0,teal);
  const welcome=new T.Group();welcome.rotation.y=Math.PI/2;entrance.add(welcome);
  sign(welcome,'DINING HALL','Lunch entrance',1.45,.35,0,2.31,.072);
  // The low preset keeps one local colour map per surface. The studio can
  // add normal and roughness maps when detailed surfaces are enabled.
  scene.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.material?.isMeshStandardMaterial || mesh.material.userData.humanMaterial)return;
    const role=mesh.geometry.parameters?.height===2.5?'plaster':mesh.material.userData.surface;
    if(surfaces[role]&&!mesh.material.map)mesh.material.map=surfaces[role];
  });
  const walkers=crossings.map(([name,a,b,v],i)=>{
    const g=group(name,...a),H=makeHuman({female:i%2===1,shirt:[0xab6648,0x316a67,0x70834d,0x657da0][i],skin:[0xcc996f,0x976546,0xdba77c,0xb78460][i]});
    const animate=H.animate.bind(H);
    let travelled=0,elapsed=0;
    H.animate=step=>{
      travelled+=step.distance||0;elapsed+=step.dt||0;
      if(elapsed>=.12 || g.position.distanceToSquared(listener)<16){
        animate({...step,distance:travelled,dt:elapsed});travelled=elapsed=0;
      }
    };
    H.g.userData.label='walking person';g.add(H.g);obstacles.push(...H.meshes);
    return {g,H,a,b,v,name};
  });
  for(const g of [door,cart,...walkers.map(w=>w.g)])g.traverse(o=>o.userData.dyn=true);
  let lastMealPose=-1;
  function tick(time,dt,robot,human){
    listener.copy(robot.position);
    if(time-lastMealPose>.10){
      lastMealPose=time;
      diners.forEach((d,i)=>{
        if(d.morphTargetInfluences)d.morphTargetInfluences[0]=Math.max(0,Math.sin(time*(.8+i*.05)+i*2.4))**2;
      });
    }
    const phase=(time*.40)%28;
    cart.position.x=-6.9+(phase<14?phase:28-phase);
    const distance=p=>Math.hypot(p.x+9,p.z);
    const opening=Math.min(distance(robot.position),human?distance(human):Infinity)<2.4;
    door.userData.o+=(Number(opening)-door.userData.o)*Math.min(1,dt*4);
    door.position.z=2.15*door.userData.o;
  }
  return {floor,grid,pts:route.map(([x,z])=>new T.Vector3(x,.03,z)),P:walkers[0].g,cart,door,tick,CURT,ENVNAME:'canteen',ZONES:zones,walkers,
    manualAvoidance:true,humanSpawn:[-7,-.15],cameraZ:0,bulbs:[...bulbs,{name:'serving line',x:-1.5,z:-2.4},{name:'kitchen',x:-1,z:-4.8}],
    metadata:{name:'School canteen',size_m:'18 x 12',dynamic:['walking crowd','tray trolley','entrance door'],coords:'x east, y north, yaw 0 = +x'}};
}
