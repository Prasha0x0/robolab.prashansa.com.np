import * as T from 'three';

// Centre line of the garden preset in sim/src/garden-track.js, in room metres.
const path = new T.CurvePath();
let x = -4.3, z = -2.6, angle = 0;
function straight(length) {
  const end = new T.Vector3(x + length * Math.cos(angle), 0, z + length * Math.sin(angle));
  path.add(new T.LineCurve3(new T.Vector3(x, 0, z), end));
  x = end.x; z = end.z;
}
function corner(degrees) {
  const a = degrees * Math.PI / 180, radius = .7 * Math.sign(a);
  const cx = x - radius * Math.sin(angle), cz = z + radius * Math.cos(angle);
  const n = Math.ceil(Math.abs(degrees) / 5);
  for (let i = 1; i <= n; i++) {
    const heading = angle + a * i / n;
    const end = new T.Vector3(cx + radius * Math.sin(heading), 0, cz - radius * Math.cos(heading));
    path.add(new T.LineCurve3(new T.Vector3(x, 0, z), end));
    x = end.x; z = end.z;
  }
  angle += a;
}
straight(8.6); corner(90); straight(3.8); corner(90); straight(8.6); corner(90);
straight(.84); corner(30); straight(.3); corner(-30); straight(.2); corner(-30);
straight(.3); corner(30); straight(.84); corner(90);

// Both ramps have an 8 degree approach in the garden preset.
const loopLength=path.getLength();
function roadHeight(s) {
  const slope=Math.tan(8*Math.PI/180);
  for (const [start,length] of [[1.9,2.3],[4.5,.6+.2/slope]]) {
    if(s>=start && s<=start+length) return Math.min(.1,(s-start)*slope,(start+length-s)*slope);
  }
  return 0;
}

function ribbon(offset, width, y, from=0, to=1) {
  const coords = [], indices = [], uv=[];
  for (let i = 0; i <= 480; i++) {
    const u = from+(to-from)*i/480, p = path.getPoint(u), d = path.getTangent(u);
    for (const edge of [offset - width / 2, offset + width / 2]) {
      coords.push(p.x - d.z * edge, y+roadHeight(u*loopLength), p.z + d.x * edge);
      uv.push(edge/2.5,u*loopLength/2.5);
    }
    const k = 2 * i;
    if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

export const laneZ = -2.6;
export const startX = -3.39;
export const travel = .62;
export const crateX = -2.07;
export function buildTrack(scene) {
  const cube = new T.BoxGeometry(), materials = new Map();
  function material(color) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({color, roughness: .78}));
    return materials.get(color);
  }
  function box(x, y, z, w, h, d, color, solid = true) {
    const m = new T.Mesh(cube, material(color));
    m.position.set(x, y, z); m.scale.set(w, h, d); scene.add(m);
    m.userData.solid=solid;
    return m;
  }
  box(0, -.04, 0, 15.6, .08, 10.8, 0x172738);
  for (const [offset, width, height, color] of [
    [0, 1.1, .001, 0x283e50], [-.525,.018,.002,0x879dae],
    [.525,.018,.002,0x879dae], [.08,.044,.003,0xffcf47]
  ]) {
    let paint=material(color);
    if(offset===0){paint.userData.surface='asphalt';paint.color.setHex(0x90aabe);}
    if(offset===.08){
      scene.add(new T.Mesh(ribbon(offset,width+.014,height-.0005),material(0xbb8b31)));
      paint=new T.MeshBasicMaterial({color,toneMapped:false});
    }
    scene.add(new T.Mesh(ribbon(offset,width,height),paint));
  }

  for (const [start,len,color] of [[6.85,1.2,0x52606a],[13.4,1.6,0x35494e],[15.4,1.5,0x586d7a]]) {
    scene.add(new T.Mesh(ribbon(0,.95,.0015,start/loopLength,(start+len)/loopLength),material(color)));
  }

  // Marker strokes and paired rails give the low travelling shot a scale.
  const marks = new T.InstancedMesh(cube, material(0xadc2cf), 144);
  const posts = new T.InstancedMesh(cube, material(0x40586b), 144);
  for (let i = 0; i < 144; i++) {
    const u = i / 144, p = path.getPoint(u), d = path.getTangent(u);
    const transform = new T.Object3D();
    function place(mesh, side, y, a, b, c) {
      transform.position.set(p.x - side * d.z, y+roadHeight(u*loopLength), p.z + side * d.x);
      transform.scale.set(a,b,c); transform.rotation.y = -Math.atan2(d.z,d.x);
      transform.updateMatrix(); mesh.setMatrixAt(i,transform.matrix);
    }
    place(marks, -.47,.004,.009,.002,i % 5 ? .035 : .08);
    place(posts,.585,.09,.025,.18,.027);
  }
  scene.add(marks, posts);
  for (const h of [.06,.148]) {
    const rail = new T.Mesh(ribbon(.585,.025,h),material(0x536d7d));
    scene.add(rail);
  }
  for (const side of [-1,1]) {
    box(0,1.25,side*5.45,15.8,2.5,.1,0x112334);
    box(side*7.85,1.25,0,.1,2.5,10.8,0x132a3c);
    for (let n = -7; n <= 7; n++) {
      box(n,1.25,side*5.38,.028,2.5,.035,0x354b5c);
      box(n+.48,1.87,side*5.38,.78,.023,.028,0x90a6b5);
    }
    box(0,.10,side*5.37,15.6,.016,.034,0x8294a2);
  }

  // Photographed steel is wrapped across the short repeat on each guard rail.
  for(const color of [0x40586b,0x536d7d,0x435b6d,0xb2c2c9,0x8599a8]){
    material(color).userData.surface='steel';
    material(color).color.setHex(0xcad8df);
  }

  // The movable obstacle box is staged on the north straight for this pass.
  const firstCratePart=scene.children.length;
  const crate=box(crateX,.192,laneZ,.39,.384,.47,0x647786);
  crate.name='Obstacle box';crate.material.userData.surface='wood';
  crate.material.color.setHex(0xd8bd96);
  // Board seams on the top and a pair of end straps give the lift a visible corner.
  for(const dz of [-.145,-.052,.045,.143]) box(crateX,.385,laneZ+dz,.387,.002,.003,0x483f3a);
  for(const dx of [-.156,.156]) box(crateX+dx,.389,laneZ,.022,.008,.476,0x8599a8);

  for (const dz of [-.206,.206]) {
    box(-2.274,.19,laneZ+dz,.017,.39,.029,0xb2c2c9);
  }
  for (const h of [.035,.32]) box(-2.276,h,laneZ,.017,.03,.47,0x8599a8);
  for (let i=0;i<6;i++) {
    const stripe = box(-2.284,.239,laneZ-.18+i*.07,.004,.065,.023,0xd6b656,false);
    stripe.rotation.x = -.45;
  }
  for(const part of scene.children.slice(firstCratePart))part.userData.crateX=part.position.x;
  // Solid faces at sensor height are shared with the depth and fan casts.
  box(-2.85,.10,laneZ+.585,2.9,.13,.025,0x435b6d);
  box(-3.0,.10,laneZ-.59,2.6,.13,.025,0x435b6d);
  for (const side of [-1,1]){
    for(let i=0;i<10;i++){
      const x=-4.05+i*.28, z=laneZ+side*.585;
      box(x,.135,z,.024,.27,.034,0x40586b).name='Fence post';
      box(x,.016,z,.070,.032,.075,0x8599a8);
    }
    box(-2.79,.235,laneZ+side*.585,2.6,.026,.035,0x536d7d).name='Upper rail';
  }
  for (const [px,pz] of [[-1.9,-.95],[2.1,.75]]) {
    box(px,.17,pz,1.65,.34,.45,0x35495a);
    box(px,.35,pz,1.68,.025,.48,0x607685);
  }
  for (const [px,pz] of [[-2.4,.95],[2.7,-1.15]]) {
    box(px,.30,pz,1.4,.07,.40,0x627685);
    for (const dx of [-.52,.52]) box(px+dx,.14,pz,.07,.28,.3,0x2e465a);
  }
  for (const dz of [-.66,.66]) box(0,.65,2.6+dz,.095,1.3,.095,0x5c7384);
  box(0,1.30,2.6,.18,.11,1.6,0x8593a0);
  for (let i=0;i<7;i++) box(-.65-i*.075,.02,2.6,.036,.04,.94,0x74858f);
  scene.updateMatrixWorld(true);
  return scene.children.filter(object=>object.isMesh && object.userData.solid!==false);
}
