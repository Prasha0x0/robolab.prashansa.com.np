import {CRATE_WOOD,mulberry32,paintCratePanel} from './crate-wood.js';
// ===== Garden track: an arch gate, planter boxes and benches you can customise by tapping them =====
// The track itself is an ordinary preset (GARDEN_TRACK, added to the track list in track.js). The objects are built here,
// in their own group, only while that track is chosen. Tap (or click) an object to open its panel: wood, leaves, flowers,
// frame colour, sizes, foliage and finish, as in the stand-alone configurators. Settings are kept per object in localStorage.
// Wood, leaf, petal, soil and metal textures are drawn on the GPU (fragment shaders into render targets) at 1K, 2K or 4K.
// The wooden and metal parts are solid: the ToF sensors and the contact physics see them. Leaves and flowers are not solid.
import * as THREE from 'three';
import {BufferGeometryUtils} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './garden-track.css';
import {buildCurved,curvedMats,curvedLooks,seatLooks,CB_SEAT_MATS,CB_WOOD,CB_IRON,CB_COMP,CB_FR_MATS,CB_FR_COLS,CB_DEFAULTS,PHOTO_FRAMES} from './curved-bench.js';
import {buildModern,modernMats,modernLegLooks,MB_LEG_MATS,MB_LEG_COLS,MB_CAP_COLS,MB_DEFAULTS} from './modern-bench.js';

// ----- the track: a 1.1 m paved circuit with square-ish corners (0.7 m radius) and an S-jog on the west side -----
// Driven clockwise as seen from above (east along the north wall first). Seen in the overview (north at the top):
// start/finish top left, ramp up 8° and a gravel area along the top, a 0.7 m narrow path down the east side, soft
// grass at the bottom-right corner, slippery tiles, a wave bump mat (4 rounded 3 cm humps cast flush into the
// track), the arch gate, a roller bump and a 10° slope down along the bottom,
// and a second roller bump on the west side before the S-jog (V15.10.18: roller bumps in place of the speed bumps). Distances s (m) from the start line; the loop is 29.34 m.
// Every turn is an exact arc (turtle steps), so the loop closes exactly and no turn is tighter than 0.7 m.
// V15.10.8: a larger circuit (straights 8.6 m, east side 3.8 m; was 6.3 and 2.42) centred in the hall, so the
// space inside the fences, where the benches and planters stand, is about 8.4 x 4 m (was about 6 x 2.6 m).
// The hall around this track is larger than the shared 10 x 6 m room: the walls move out to 15.6 x 10.8 m while the
// track is shown, so there is about 2.2 m of open floor between the fence and every wall. hx/hz are the inner
// half sizes (wall faces); terrain is the physics ground the track asks for (a little past the walls).
export const GARDEN_ROOM={hx:7.8,hz:5.4,terrain:{width:16.2,depth:11.4}};
export const GARDEN_TRACK={id:'garden',name:'Garden track (tap objects to customise)',w:1.1,paved:true,decor:'garden',start:[-4.3,-2.6,0],
 turtle:[['S',8.6],['R',.7,90],['S',3.8],['R',.7,90],['S',8.6],['R',.7,90],
  ['S',.84],['R',.7,30],['S',.3],['L',.7,30],['S',.2],['L',.7,30],['S',.3],['R',.7,30],['S',.84],['R',.7,90]],
 // top straight 0-8.6, east corner 8.6-9.7, east side 9.7-13.5, corner 13.5-14.6, bottom straight 14.6-23.2,
 // corner 23.2-24.3, S-jog 24.3-28.24, corner to the start 28.24-29.34
 feats:[{type:'rise',s:1.9,slot:2.3,h:.1,up:8,down:8,names:['ramp (up)','ramp top','ramp (down)'],tags:['Ramp Up','','Ramp Down']},
  // V15.10.22: a 10 cm double ramp bridge (8° ramps, 60 cm top, about 2 m long) on the top straight, and the gravel
  // patch after it (1.2 m; it was 1.8 m from 5.3 m)
  {type:'bridge',s:4.5,design:'double',h:.1,top:.6,upang:8,dnang:8,finish:'oak',trim:'yellow'},
  {type:'gravel',s:6.85,len:1.2},{type:'narrow',s:10.2,len:2.4,w:.7},{type:'grass',s:13.4,len:1.6},{type:'slip',s:15.4,len:1.5,tiles:true},
  {type:'wave',s:17.2,len:1.3,wid:.9,n:4,h:.03,look:'yellow'},   // V15.10.18: the "5. Wave bump" configurator's mat
  // V15.10.18: the two speed-bump sets are roller bumps (galvanized frames with free-spinning rubber rollers)
  {type:'roller',s:19.4,n:7,steps:1,look:'yellowBlack'},{type:'rise',s:20.8,slot:1.3,h:.06,up:5,down:10,names:['approach','slope top','slope (down)'],tags:['','','Slope Down']},
  {type:'roller',s:24.55,n:7,steps:1,look:'redWhite'}]};

// default object placement (room metres; x east, z south). The arch spans the bottom straight just after the wave
// bump mat (s 18.9 m), so the robot drives through it; planters and benches stand inside the circuit.
// V15.10.12: an obstacle box in the middle of the infield (move it onto the track from its panel)
const CRATE_DEFAULT={id:'crateA',type:'crate',name:'Obstacle box',x:0,z:-.3,ry:0};
const LAYOUT=[
 {id:'arch',type:'arch',name:'Arch gate',x:0,z:2.6,ry:Math.PI/2},
 {id:'planterW',type:'planter',name:'Planter box (west)',x:-1.9,z:-.95,ry:0,defaults:{box:'planks'}},
 {id:'benchW',type:'bench',name:'Bench (west)',x:-2.4,z:.95,ry:Math.PI},
 {id:'planterE',type:'planter',name:'Planter box (east)',x:2.1,z:.75,ry:0,defaults:{box:'corten'}},
 {id:'benchE',type:'bench',name:'Bench (east)',x:2.7,z:-1.15,ry:0},
 CRATE_DEFAULT,
 ...WALL_SHRUBS()];
// the flowering shrubs in pots along the hall walls (V15.10.5: ordinary Potted shrub objects, so each one can be
// tapped to resize, rotate, recolour or delete, and more can be added from the Objects tab). Each has its own seed,
// so no two look alike. [x, z, size %, flowers]. `room` gives the hall size they stand in (older layouts: 7 x 4.5).
function WALL_SHRUBS(room=GARDEN_ROOM){const wx=room.hx-.32,wz=room.hz-.3,k=room.hx/7,kz=room.hz/4.5;
 const L=[[-wx,-wz,100,'pink','north'],[-4.2*k,-wz,95,'white','north'],[-1.8*k,-wz,90,'none','north'],[.7*k,-wz,95,'purple','north'],[3.2*k,-wz,90,'pink','north'],[wx,-wz,100,'white','north'],
  [-wx,wz,95,'white','south'],[-4.4*k,wz,90,'pink','south'],[-2.6*k,wz,85,'none','south'],[1.8*k,wz,95,'pink','south'],[4.2*k,wz,90,'purple','south'],[wx,wz,100,'none','south'],
  [-wx,-1.3*kz,85,'purple','west'],[-wx,1.4*kz,85,'pink','west'],[wx,-1.3*kz,85,'white','east'],[wx,1.4*kz,85,'purple','east']];
 const n={};return L.map(([x,z,size,flower,wall],i)=>({id:'wallShrub'+(i+1),type:'shrub',name:'Wall shrub ('+wall+' '+(n[wall]=(n[wall]||0)+1)+')',x:+x.toFixed(3),z:+z.toFixed(3),ry:0,seed:700+i*37,
  defaults:{flower,pot:'charcoal',scale:size}}))}
// where the default objects stood in older versions: a saved object still there moves to its new place (V15.10.8)
const OLD_SPOTS={arch:[[.25,1.62],[-.33,1.62]],planterW:[[-.3,-.95]],benchW:[[-1.25,.35]],planterE:[[1.9,.05]],benchE:[[2.3,-1.15]],
 ...Object.fromEntries(WALL_SHRUBS({hx:7,hz:4.5}).map(L=>[L.id,[[L.x,L.z]]]))};

// ----- presets (sRGB 0-255 wood colours: light = earlywood, dark = latewood, pore = open pores) -----
const WOOD={
 oak:{sw:'#c9a06a',light:[214,176,124],dark:[158,114,66],pore:[112,76,42]},
 honey:{sw:'#c8823a',light:[220,150,76],dark:[164,96,36],pore:[118,64,22]},
 walnut:{sw:'#5d4028',light:[128,90,58],dark:[66,42,25],pore:[40,25,14]},
 teak:{sw:'#9c5a2e',light:[176,104,62],dark:[132,72,36],pore:[84,40,18]},
 cedar:{sw:'#8e4a2e',light:[184,112,82],dark:[128,64,42],pore:[84,40,24]},
 natural:{sw:'#d8c39a',light:[226,206,166],dark:[190,160,114],pore:[150,120,80]},
 white:{sw:'#eeece6',base:[238,236,230],paint:true},
 graphite:{sw:'#3a3a3d',base:[64,64,68],paint:true}};
const LEAF={
 emerald:{sw:'#2e8b3a',base:0x1d5c2a,tip:0x3f9c43,rib:0x9fd08a,stem:0x2f6b33},
 deep:{sw:'#1c4a24',base:0x123c1c,tip:0x2b6e33,rib:0x7ab06a,stem:0x245028},
 lime:{sw:'#8cc63f',base:0x4d8f2a,tip:0x8cc63f,rib:0xd3e8a0,stem:0x5a9a30},
 varieg:{sw:'#7fbf4f',base:0x2e6b34,tip:0x6fae4a,rib:0xcfe3b0,stem:0x3a7040,var:true},
 autumn:{sw:'#c46a2a',base:0x8a4a1c,tip:0xc97e2e,rib:0xe8c080,stem:0x6b4a24}};
const FLOWER={none:{sw:'#8a8a8a',c:null,d:0},white:{sw:'#f4f2ec',c:0xf4f2ec,d:.5},pink:{sw:'#e88aa8',c:0xe88aa8,d:.5},red:{sw:'#c03434',c:0xc03434,d:.4},yellow:{sw:'#e8c33f',c:0xe8c33f,d:.45},purple:{sw:'#8e5cc4',c:0x8e5cc4,d:.45},orange:{sw:'#e98a2f',c:0xe98a2f,d:.45}};
// planter plants (the panel shows these as buttons)
const PLANT={wavy:'🌿 Wavy leaf',fern:'🌱 Fern',grass:'🌾 Grass',succulent:'🪴 Succulents',tulip:'🌷 Tulips',lavender:'💜 Lavender'};
const DAISY_PLANTS=['wavy','fern','grass','succulent'];   // these get optional flowers on their own stems
const POT_PLANT={shrub:'🌳 Flowering shrub',...PLANT};   // what a pot can hold
// planter box materials (photographed sets in visual/materials). The two wood kinds are built from slats;
// Corten steel and concrete are solid shells.
const BOX={oak:'Oak boards',planks:'Weathered planks',corten:'Corten steel',concrete:'Concrete'};
const BOX_WOOD=['oak','planks'];
const POT={charcoal:{sw:'#34373c',c:0x34373c},stone:{sw:'#b9b4aa',c:0xb9b4aa},terracotta:{sw:'#b5653e',c:0xb5653e},white:{sw:'#eeeeea',c:0xeeeeea}};
// the objects tab: what can be added, with its icon and a short description
const CATALOG=[{type:'arch',icon:'⛩️',text:'Arch gate',hint:'a wooden pergola with climbing vines; drive through it'},
 {type:'planter',icon:'🪴',text:'Planter box',hint:'2 m box: planks, oak, Corten or concrete; six kinds of plants'},
 {type:'bench',icon:'🪑',text:'Bench',hint:'teak, cedar or live-edge slab; cast iron, powder-coated or anodized frame'},
 {type:'shrub',icon:'🌸',text:'Potted shrub',hint:'a flowering shrub, fern, grass, succulents, tulips or lavender in a pot'},
 {type:'modern',icon:'🟫',text:'Modern bench',hint:'slatted seat on concrete, cast-iron or steel end blocks; caps, backrest, armrests'},
 {type:'curved',icon:'🛋️',text:'Curved bench',hint:'curved slatted bench: wood, iron or composite; backrest, armrests, steel frame'},
 {type:'crate',icon:'📦',text:'Obstacle box',hint:'15-90 cm box: wood planks, tread-plate iron, glass or concrete; X-brace, nails'}];
// ----- obstacle box (V15.10.12): a framed box like a shipping crate, from the stand-alone Obstacle Box configurator.
// Panels and frame are drawn on small canvases (seeded per box, so a box keeps its look). The box is solid for the
// ToF sensors and the contact physics; glass panels are see-through but still solid.
const CRATE_MAT={wood:'🪵 Wood',iron:'⚙️ Iron',glass:'🔷 Glass',conc:'🧱 Concrete'};
const CRATE_IRON={steel:{sw:'#a3a9af',base:'#8b9096',lug:'#c5cacf',edge:'#5a5e63'},black:{sw:'#2d2f33',base:'#2a2c30',lug:'#55585e',edge:'#0f1012'},
 green:{sw:'#3b6b49',base:'#386647',lug:'#6a9a77',edge:'#1b3524'},corten:{sw:'#a2552b',base:'#8d4a28',lug:'#c9763f',edge:'#4a2812'}};
const CRATE_GLASS={clear:{sw:'#cfe8f5',tint:0xcfe8f5,op:.25},blue:{sw:'#7fb8e6',tint:0x7fb8e6,op:.35},green:{sw:'#8fd0b0',tint:0x8fd0b0,op:.35},smoked:{sw:'#3a3f45',tint:0x3a3f45,op:.5}};
const CRATE_CONC={light:{sw:'#cbc9c3',base:'#c6c4be'},grey:{sw:'#a7a7a5',base:'#a3a3a1'},dark:{sw:'#707174',base:'#6d6e71'}};
const CRATE_FIN={wood:['woodF',CRATE_WOOD],iron:['ironF',CRATE_IRON],glass:['glassF',CRATE_GLASS],conc:['concF',CRATE_CONC]};
const CRATE_TONE={same:{sw:'#d1a46a',c:0xffffff},dark:{sw:'#9b7a56',c:0xa88a6a},brown:{sw:'#5a4636',c:0x6e5440},black:{sw:'#333',c:0x444444}};
const CRATE_NAIL={none:'None',flat:'⬛ Flat',round:'⚫ Round',spike:'📌 Spike'};
const MAX_OBJECTS=60;   // keeps the scene and the robot's sensors fast
const FRAME={matteBlack:{sw:'#17171a',c:0x17171a,m:.6},glossBlack:{sw:'#050505',c:0x060607,m:.9},green:{sw:'#1e4034',c:0x1e4034,m:.5},bronze:{sw:'#8a6a3f',c:0x8a6a3f,m:.85},white:{sw:'#e9e9e6',c:0xe9e9e6,m:.35},blue:{sw:'#1f3f7a',c:0x1f3f7a,m:.5},
 silver:{sw:'#c4c8cc',c:0xc4c8cc,m:.9},champagne:{sw:'#cbb88f',c:0xcbb88f,m:.9},anthracite:{sw:'#3b3f44',c:0x3b3f44,m:.6}};
// bench seat and frame choices. Teak and cedar are their own photographed sets (visual/materials/bench); the other
// wood finishes are the cupboards' scan, tinted or painted, as before.
const BENCH_SEAT={slats:'🪵 Wood slats',slab:'🌳 Live-edge slab',mesh:'▦ Perforated metal'};
const BENCH_METAL={cast:'Cast iron',powder:'Powder-coated steel',anodized:'Anodized aluminium'};
const BENCH_WOOD={teak:{sw:'#b07a3e'},cedar:{sw:'#8e4a2e'},honey:{sw:'#c8823a'},walnut:{sw:'#5d4028'},natural:{sw:'#d8c39a'},graphite:{sw:'#3a3a3d'},white:{sw:'#eeece6'}};
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));

// ----- the panel of each object type: swatch rows and sliders (slider values are the stored units) -----
const SCHEMA={
 arch:{title:'Arch gate',rows:[
  {k:'wood',label:'Wood',sw:pick(WOOD,['oak','honey','walnut','white','graphite'])},{k:'leaf',label:'Leaf colour',sw:LEAF},{k:'flower',label:'Flowers',sw:FLOWER},
  {k:'span',label:'Span width',min:160,max:230,unit:'cm'},{k:'height',label:'Height',min:160,max:280,unit:'cm'},{k:'depth',label:'Depth',min:40,max:160,unit:'cm'},
  {k:'density',label:'Foliage density',min:10,max:100,unit:'%'},{k:'leafsize',label:'Leaf size',min:40,max:180,unit:'%'},{k:'hang',label:'Hang length',min:10,max:160,unit:'%'},
  {k:'wave',label:'Leaf wave',min:0,max:100,unit:'%'},{k:'varnish',label:'Wood varnish',min:0,max:100,unit:'%'}],
  defaults:{wood:'oak',leaf:'emerald',flower:'none',span:220,height:220,depth:90,density:60,leafsize:100,hang:80,wave:50,varnish:40}},
 planter:{title:'Planter box',rows:[
  {k:'box',label:'Box material',opts:BOX,redraw:true},
  {k:'wood',label:'Wood finish',sw:pick(WOOD,['oak','honey','walnut','teak','natural','graphite','white']),show:st=>BOX_WOOD.includes(st.box)},
  {k:'plant',label:'Plants',opts:PLANT,redraw:true},
  {k:'leaf',label:'Leaf colour',sw:LEAF},
  {k:'flower',label:st=>st.plant==='tulip'?'Tulip colour (none = closed buds)':st.plant==='lavender'?'Spike colour (none = lavender)':'Flowers',sw:FLOWER,redraw:true},
  {k:'bloom',label:'Flower amount',min:0,max:100,unit:'%',show:st=>st.flower!=='none'&&DAISY_PLANTS.includes(st.plant)},
  {k:'size',label:'Plant size',min:50,max:150,unit:'%'},
  {k:'wave',label:'Leaf wave',min:0,max:100,unit:'%',show:st=>['wavy','grass','tulip'].includes(st.plant)},
  {k:'droop',label:'Leaf droop',min:0,max:100,unit:'%',show:st=>['wavy','fern','grass','tulip'].includes(st.plant)},
  {k:'density',label:'Plant density',min:8,max:26,unit:''},
  {k:'varnish',label:'Wood varnish',min:0,max:100,unit:'%',show:st=>BOX_WOOD.includes(st.box)}],
  defaults:{box:'oak',wood:'oak',plant:'wavy',leaf:'emerald',flower:'none',bloom:50,size:100,wave:55,droop:45,density:16,varnish:40}},
 // V15.10.17: photographed teak and cedar, weathering to a silver-grey patina, a live-edge slab seat or a
 // perforated metal seat; a cast-iron (sand-cast, embossed), powder-coated steel or anodized aluminium frame
 bench:{title:'Classic bench',rows:[
  {k:'seat',label:'Seat',opts:BENCH_SEAT,redraw:true},
  {k:'wood',label:'Wood',sw:BENCH_WOOD,show:st=>st.seat==='slats',redraw:true},
  {k:'weather',label:'Weathering (fresh → silver-grey patina)',min:0,max:100,unit:'%',show:st=>st.seat!=='mesh'&&(st.seat==='slab'||!(PHOTO_FINISH[st.wood]||{}).paint)},
  {k:'grain',label:'Wood surface',opts:{smooth:'Smooth',brushed:'Lightly brushed'},show:st=>st.seat!=='mesh'},
  {k:'varnish',label:'Oil / varnish (matte → glossy)',min:0,max:100,unit:'%',show:st=>st.seat!=='mesh'},
  {k:'metal',label:'Frame',opts:BENCH_METAL,redraw:true},
  {k:'emboss',label:'Cast pattern',opts:{plain:'Plain',scroll:'Scrollwork',letters:'Lettering'},show:st=>st.metal==='cast'},
  {k:'frame',label:st=>st.metal==='anodized'?'Anodized colour':'Paint colour',sw:FRAME},
  {k:'gloss',label:st=>st.metal==='anodized'?'Anodizing (satin → bright)':'Paint (matte → gloss)',min:0,max:100,unit:'%'}],
  defaults:{seat:'slats',wood:'teak',weather:0,grain:'smooth',metal:'cast',emboss:'scroll',frame:'matteBlack',varnish:45,gloss:40}},
 // a flowering shrub in a fibre-cement pot (the same shrub that stands by the hall walls)
 // (V15.10.6: or any of the planter's plants, in one round clump in the pot)
 shrub:{title:'Potted shrub',rows:[
  {k:'plant',label:'Plant',opts:POT_PLANT,redraw:true},
  {k:'flower',label:st=>st.plant==='tulip'?'Tulip colour (none = closed buds)':st.plant==='lavender'?'Spike colour (none = lavender)':'Flowers',sw:FLOWER,redraw:true},
  {k:'leaf',label:'Leaf colour',sw:LEAF,show:st=>st.plant!=='shrub'},
  {k:'bloom',label:'Flower amount',min:0,max:100,unit:'%',show:st=>st.flower!=='none'&&DAISY_PLANTS.includes(st.plant)},
  {k:'density',label:'Plant density',min:8,max:26,unit:'',show:st=>st.plant!=='shrub'},
  {k:'pot',label:'Pot colour',sw:POT}],
  defaults:{plant:'shrub',flower:'pink',pot:'charcoal',leaf:'emerald',bloom:50,density:14}},
 // curved bench (V15.10.18): the "3. Curved Bench" configurator's panel
 curved:{title:'Curved bench',rows:[
  {k:'seatMat',label:'Seat & backrest boards',opts:CB_SEAT_MATS,redraw:true},
  {k:'seatWood',label:'Wood',sw:CB_WOOD,show:st=>st.seatMat==='wood'},{k:'seatIron',label:'Iron colour',sw:CB_IRON,show:st=>st.seatMat==='iron'},
  {k:'seatComp',label:'Composite colour',sw:CB_COMP,show:st=>st.seatMat==='composite'},
  {k:'weather',label:'Weathering (fresh → silver-grey patina)',min:0,max:100,unit:'%',show:st=>st.seatMat==='wood'},
  {k:'frMat',label:'Frame material',opts:CB_FR_MATS},{k:'frCol',label:'Frame colour',sw:CB_FR_COLS},
  {k:'rad',label:'Curve radius (seat centre)',min:100,max:400,unit:' cm'},{k:'ang',label:'Arc angle',min:20,max:120,unit:'°'},
  {k:'dep',label:'Seat depth',min:38,max:58,unit:' cm'},{k:'hgt',label:'Seat height',min:38,max:52,unit:' cm'},{k:'slope',label:'Seat slope (back lower)',min:0,max:8,unit:'°'},
  {k:'slats',label:'Slats count',min:4,max:10,unit:''},{k:'gap',label:'Gap between slats',min:3,max:15,unit:' mm'},{k:'thick',label:'Slat thickness',min:2,max:5,unit:' cm'},
  {k:'edge',label:'Edge radius',min:1,max:15,unit:' mm'},
  {k:'back',label:'💺 Backrest',opts:{on:'On',off:'Off'},redraw:true},{k:'bslats',label:'Backrest boards',min:2,max:7,unit:'',show:st=>st.back==='on'},
  {k:'bht',label:'Backrest height',min:25,max:60,unit:' cm',show:st=>st.back==='on'},{k:'tilt',label:'Backrest lean',min:4,max:26,unit:'°',show:st=>st.back==='on'},
  {k:'arms',label:'🪑 Armrests',opts:{on:'On',off:'Off'},redraw:true},{k:'armH',label:'Armrest height',min:16,max:28,unit:' cm',show:st=>st.arms==='on'},
  {k:'inward',label:'🔄 Faces centre',opts:{on:'On',off:'Off'}},{k:'plates',label:'▮ End plates',opts:{on:'On',off:'Off'}},
  {k:'bolts',label:'🔩 Bolts & screws',opts:{on:'On',off:'Off'}},{k:'round',label:'✨ Rounded edges',opts:{on:'On',off:'Off'}},
  {k:'gloss',label:'Wood gloss',min:0,max:100,unit:'%'},{k:'grain',label:'Grain / texture depth',min:0,max:100,unit:'%'},{k:'rough',label:'Frame roughness',min:10,max:100,unit:'%'}],
  defaults:{...CB_DEFAULTS,weather:0}},
 // modern bench (V15.10.18): the "2. Modern Bench" configurator's panel, plus the classic bench's photographed finishes
 modern:{title:'Modern bench',rows:[
  {k:'seatMat',label:'Seat material',opts:CB_SEAT_MATS,redraw:true},
  {k:'seatWood',label:'Wood',sw:CB_WOOD,show:st=>st.seatMat==='wood'},{k:'seatIron',label:'Iron colour',sw:CB_IRON,show:st=>st.seatMat==='iron'},
  {k:'seatComp',label:'Composite colour',sw:CB_COMP,show:st=>st.seatMat==='composite'},
  {k:'weather',label:'Weathering (fresh → silver-grey patina)',min:0,max:100,unit:'%',show:st=>st.seatMat==='wood'},
  {k:'legMat',label:'Legs / end blocks',opts:MB_LEG_MATS},{k:'legCol',label:'Leg colour',sw:MB_LEG_COLS},{k:'capCol',label:'Top cap colour',sw:MB_CAP_COLS},
  {k:'len',label:'Length',min:100,max:240,unit:' cm'},{k:'wid',label:'Width',min:35,max:60,unit:' cm'},{k:'hgt',label:'Seat height',min:35,max:55,unit:' cm'},
  {k:'blk',label:'End block width',min:10,max:28,unit:' cm'},
  {k:'slats',label:'Slats count',min:3,max:10,unit:''},{k:'gap',label:'Gap between slats',min:2,max:15,unit:' mm'},{k:'thick',label:'Seat thickness',min:2,max:6,unit:' cm'},
  {k:'rad',label:'Edge radius',min:1,max:25,unit:' mm'},
  {k:'caps',label:'🔝 Top caps',opts:{on:'On',off:'Off'}},{k:'bolts',label:'🔩 Bolts & screws',opts:{on:'On',off:'Off'}},{k:'lines',label:'▭ Panel lines',opts:{on:'On',off:'Off'}},
  {k:'round',label:'✨ Rounded edges',opts:{on:'On',off:'Off'}},{k:'arms',label:'🪑 Armrests',opts:{on:'On',off:'Off'}},
  {k:'back',label:'💺 Backrest',opts:{on:'On',off:'Off'},redraw:true},{k:'bslats',label:'Backrest boards',min:2,max:5,unit:'',show:st=>st.back==='on'},
  {k:'bht',label:'Backrest height',min:30,max:65,unit:' cm',show:st=>st.back==='on'},
  {k:'gloss',label:'Seat gloss',min:0,max:100,unit:'%'},{k:'grain',label:'Grain / texture depth',min:0,max:100,unit:'%'},{k:'rough',label:'Leg roughness',min:10,max:100,unit:'%'}],
  defaults:{...MB_DEFAULTS}},
 crate:{title:'Obstacle box',rows:[
  {k:'mat',label:'Material',opts:CRATE_MAT,redraw:true},
  {k:'woodF',label:'Finish',sw:CRATE_WOOD,show:st=>st.mat==='wood'},{k:'ironF',label:'Finish',sw:CRATE_IRON,show:st=>st.mat==='iron'},
  {k:'glassF',label:'Finish',sw:CRATE_GLASS,show:st=>st.mat==='glass'},{k:'concF',label:'Finish',sw:CRATE_CONC,show:st=>st.mat==='conc'},
  {k:'tone',label:'Frame tone',sw:CRATE_TONE},
  {k:'len',label:'Length',min:15,max:90,unit:' cm'},{k:'wid',label:'Width',min:15,max:90,unit:' cm'},{k:'hgt',label:'Height',min:15,max:90,unit:' cm'},
  {k:'brace',label:'X-brace',opts:{off:'❌ Off',on:'✅ On'}},
  {k:'nails',label:'Nails (along the frame)',opts:CRATE_NAIL},
  {k:'shine',label:'Surface gloss',min:0,max:100,unit:'%'},
  {k:'planks',label:st=>st.mat==='wood'?'Planks':'Panels',min:3,max:10,unit:'',show:st=>st.mat!=='glass'}],
  defaults:{mat:'wood',woodF:'oak',ironF:'steel',glassF:'clear',concF:'light',tone:'same',len:30,wid:30,hgt:20,brace:'off',nails:'none',shine:25,planks:5}}};
// every object can be turned about its own centre (degrees added to its layout heading, 0 = as placed) and
// made bigger or smaller (uniform scale about its base, 100 % = as designed). Step buttons: [label, change]
// (null = back to the default); rotation wraps round, size stops at its limits.
for(const s of Object.values(SCHEMA)){
 s.rows.unshift({k:'rot',label:'Rotation',min:0,max:359,unit:'°',wrap:true,steps:[['⟲ 15°',15],['⟳ 15°',-15],['↺ Reset',null]]},
  {k:'scale',label:'Size',min:50,max:200,unit:'%',steps:[['− 10%',-10],['+ 10%',10],['↺ 100%',null]]});
 s.defaults.rot=0;s.defaults.scale=100}


const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
const v3=a=>new THREE.Vector3(a[0]/255,a[1]/255,a[2]/255);

// ===================== GPU texture baker =====================
// Each texture is drawn by a fragment shader into a render target, in 1024 px tiles, twice:
// colour (sRGB) and data (R = height for bumpMap, G = roughness for roughnessMap).
const BAKE_VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const GLSL_COMMON=`
varying vec2 vUv;
uniform float uOut,uSeed;uniform vec2 uRes;
float hash(vec2 p,float s){p+=vec2(s*13.17,s*7.31);vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vnoise(vec2 x,vec2 per,float s){vec2 i=floor(x),f=fract(x),u=f*f*(3.-2.*f);vec2 i0=mod(i,per),i1=mod(i+1.,per);
 float a=hash(i0,s),b=hash(vec2(i1.x,i0.y),s),c=hash(vec2(i0.x,i1.y),s),d=hash(i1,s);return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
float fbm(vec2 x,vec2 per,float s,int oct){float sum=0.,a=.5,t=0.;
 for(int o=0;o<8;o++){if(o>=oct)break;sum+=a*vnoise(x,per,s+float(o)*1.7);t+=a;x*=2.;per*=2.;a*=.5;}return sum/t;}
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
void outp(vec3 col,float h,float r){gl_FragColor=uOut<.5?vec4(clamp(col,0.,1.),1.):vec4(clamp(h,0.,1.),clamp(r,0.,1.),0.,1.);}
`;
const FS={
 // end grain on cut ends (the photographed wood has no end grain)
 woodEnd:`uniform vec3 uL,uD,uP,uBase;uniform float uPaint;uniform vec2 uC;
void main(){vec2 n=vUv,d=n-uC;float r=length(d),a=atan(d.y,d.x);
 float wob=fbm(n*4.,vec2(4.),uSeed,6),ring=fract(r*46.5+wob*2.2),late=pow(ring,3.);
 float check=ss(.93,.99,vnoise(vec2(a*40.+20.,r*3.),vec2(256.),uSeed+5.));
 float pores=ss(.7,.95,vnoise(n*200.,vec2(200.),uSeed+9.)),micro=ss(.65,.95,vnoise(n*700.,vec2(700.),uSeed+12.));
 if(uPaint>.5){outp(uBase*(.94-.03*late-.05*check),.7-.1*late-.4*check,.65);return;}
 float t=clamp(late*.85+(wob-.5)*.3,0.,1.);
 outp(mix(mix(uL,uD,t),uP,pores*.5+check*.6+micro*.15)*.86,.55+.2*(1.-late)-.35*pores-.1*micro-.5*check,.85+.15*pores);}`,
 leaf:`uniform float uVeins,uSlant;
void main(){float u=vUv.x,v=vUv.y,du=abs(u-.5);
 float mid=exp(-pow(du/.02,2.))*(1.-v*.55);
 float q=(v-du*uSlant)*uVeins,dq=abs(q-floor(q+.5));
 float lat=exp(-pow(dq/.07,2.))*ss(.02,.05,du)*(1.-du*1.7)*(.4+.6*(1.-v));
 float c1=vnoise(vec2(u*28.,v*56.),vec2(28.,56.),uSeed),net=ss(.8,.95,1.-abs(2.*c1-1.));
 float c2=vnoise(vec2(u*110.,v*220.),vec2(110.,220.),uSeed+3.),net2=ss(.85,.97,1.-abs(2.*c2-1.));
 float edge=ss(.4,.5,du),blot=fbm(vec2(u*6.,v*10.),vec2(6.,10.),uSeed+5.,5);
 float g=.8+.2*mid+.14*lat+.05*net+.03*net2-.12*edge+.08*(blot-.5);
 outp(vec3(g+.04*(mid+lat),g+.03*(mid+lat),g-.03),.7-.4*mid-.25*lat-.08*net-.04*net2+.05*(blot-.5),.38+.15*blot+.1*edge);}`,
 stem:`void main(){float s=fbm(vUv*vec2(4.,16.),vec2(4.,16.),uSeed,5),g=.78+.28*s;outp(vec3(g,g,g-.05),s,.6+.2*s);}`,
 petal:`void main(){vec2 d=(vUv-.5)*2.;float r=length(d),a=atan(d.y,d.x);
 float wob=fbm(vec2((a+3.14159)/6.28318*16.,r*4.),vec2(16.,4.),uSeed,4);
 float streak=.5+.5*cos(a*70.+wob*6.),fine=.5+.5*cos(a*210.+wob*9.);
 float g=.72+.28*ss(.04,.42,r)-.08*streak*ss(.1,.5,r)-.03*fine*r+.05*(wob-.5);
 outp(vec3(g,g-.02*(1.-r),g-.06*(1.-r)),.6-.25*streak*r-.05*fine,.45+.1*streak);}`,
 core:`void main(){float d=ss(.55,.85,vnoise(vUv*32.,vec2(32.),uSeed));outp(vec3(.95-.45*d,.85-.4*d,.6-.35*d),1.-d,.6);}`,
 // potting soil: dark crumbly mix with clods, a few pebbles and bits of bark
 soil:`void main(){vec2 n=vUv;
 float big=fbm(n*6.,vec2(6.),uSeed,6),clod=vnoise(n*40.,vec2(40.),uSeed+2.),crumb=vnoise(n*160.,vec2(160.),uSeed+4.),fine=vnoise(n*600.,vec2(600.),uSeed+6.);
 float peb=ss(.86,.93,vnoise(n*90.,vec2(90.),uSeed+8.)),bark=ss(.9,.96,vnoise(n*vec2(30.,120.),vec2(30.,120.),uSeed+10.));
 vec3 col=mix(vec3(.11,.075,.05),vec3(.22,.15,.1),clamp(.45*big+.35*clod+.2*crumb+.1*(fine-.5),0.,1.));
 col=mix(col,vec3(.42,.38,.33)*(.8+.4*fine),peb);col=mix(col,vec3(.33,.18,.09)*(.8+.4*crumb),bark*(1.-peb));
 outp(col,.35+.3*clod+.2*crumb+.1*fine+.35*peb+.15*bark,.95-.25*peb);}`};

function makeBaker(renderer){
 const MAX=renderer.capabilities.maxTextureSize,ANISO=renderer.capabilities.getMaxAnisotropy();
 const bScene=new THREE.Scene(),bCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));
 quad.frustumCulled=false;bScene.add(quad);const progs={};
 return{MAX,bake(name,w,h,uniforms={}){
  w=Math.max(16,Math.min(w,MAX))|0;h=Math.max(16,Math.min(h,MAX))|0;
  let mat=progs[name];
  if(!mat)mat=progs[name]=new THREE.ShaderMaterial({vertexShader:BAKE_VS,fragmentShader:GLSL_COMMON+FS[name],depthTest:false,depthWrite:false,toneMapped:false,
   uniforms:{uOut:{value:0},uSeed:{value:0},uRes:{value:new THREE.Vector2()}}});
  for(const k in uniforms){if(!mat.uniforms[k])mat.uniforms[k]={value:null};mat.uniforms[k].value=uniforms[k]}
  mat.uniforms.uRes.value.set(w,h);quad.material=mat;
  const prevTarget=renderer.getRenderTarget(),autoClear=renderer.autoClear,shadowAuto=renderer.shadowMap.autoUpdate;
  renderer.autoClear=false;renderer.shadowMap.autoUpdate=false;
  const gl=renderer.getContext(),T=1024,out={};
  for(const[key,o,enc]of[['map',0,THREE.sRGBEncoding],['data',1,THREE.LinearEncoding]]){
   const rt=new THREE.WebGLRenderTarget(w,h,{wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,magFilter:THREE.LinearFilter,
    minFilter:THREE.LinearMipmapLinearFilter,anisotropy:ANISO,encoding:enc,depthBuffer:false,stencilBuffer:false});
   mat.uniforms.uOut.value=o;
   for(let y=0;y<h;y+=T)for(let x=0;x<w;x+=T){
    rt.texture.generateMipmaps=(x+T>=w&&y+T>=h);   // mipmaps once, after the last tile
    rt.scissor.set(x,y,Math.min(T,w-x),Math.min(T,h-y));rt.scissorTest=true;
    renderer.setRenderTarget(rt);renderer.render(bScene,bCam);gl.flush();
   }
   rt.scissorTest=false;out[key]=rt.texture;out[key+'RT']=rt;
  }
  renderer.setRenderTarget(prevTarget);renderer.autoClear=autoClear;renderer.shadowMap.autoUpdate=shadowAuto;
  out.dispose=()=>{out.mapRT.dispose();out.dataRT.dispose()};
  return out}}}

// ===================== wood geometry with world-scale UVs =====================
// The side-grain texture covers 1 m along the grain × 0.25 m across; end grain 0.25 m. Grain runs along each piece.
const TEX_ALONG=1,TEX_ACROSS=.25,END_SIZE=.25;
function woodBox(w,h,d,r){
 const g=new THREE.BoxGeometry(w,h,d),size=[w,h,d],long=size.indexOf(Math.max(w,h,d));
 const faceUV=[[2,1],[2,1],[0,2],[0,2],[0,1],[0,1]],faceN=[0,0,1,1,2,2];   // BoxGeometry face order +x -x +y -y +z -z
 const uv=g.attributes.uv,ou=r()*8,ov=r()*8,eu=r()*.5,ev=r()*.5;g.clearGroups();
 for(let f=0;f<6;f++){const[ua,va]=faceUV[f],end=faceN[f]===long;
  for(let k=0;k<4;k++){const i=f*4+k,u=uv.getX(i),v=uv.getY(i);let U,V;
   if(end){U=(u-.5)*size[ua]/END_SIZE+.5+eu;V=(v-.5)*size[va]/END_SIZE+.5+ev}
   else if(ua===long){U=u*size[ua]/TEX_ALONG+ou;V=v*size[va]/TEX_ACROSS+ov}
   else{U=v*size[va]/TEX_ALONG+ou;V=u*size[ua]/TEX_ACROSS+ov}
   uv.setXY(i,U,V)}
  g.addGroup(f*6,6,end?1:0)}
 return g}
// any geometry whose grain runs along local x (e.g. bevelled slats): side faces get side grain, faces across x get end grain
function woodAlongX(geo,r){
 const g=geo.index?geo.toNonIndexed():geo,P=g.attributes.position,N=g.attributes.normal,ou=r()*8,ov=r()*8;
 const side={p:[],n:[],u:[]},end={p:[],n:[],u:[]},a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
 for(let t=0;t<P.count;t+=3){a.fromBufferAttribute(P,t);b.fromBufferAttribute(P,t+1);c.fromBufferAttribute(P,t+2);
  const fn=b.clone().sub(a).cross(c.clone().sub(a)).normalize(),ax=Math.abs(fn.x),ay=Math.abs(fn.y),az=Math.abs(fn.z),isEnd=ax>ay&&ax>az,T=isEnd?end:side;
  for(let k=0;k<3;k++){const i=t+k,x=P.getX(i),y=P.getY(i),z=P.getZ(i);T.p.push(x,y,z);T.n.push(N.getX(i),N.getY(i),N.getZ(i));
   if(isEnd)T.u.push(y/END_SIZE+.5,z/END_SIZE+.5);else T.u.push(x/TEX_ALONG+ou,(az>ay?y:z)/TEX_ACROSS+ov)}}
 const out=new THREE.BufferGeometry(),cat=(k)=>side[k].concat(end[k]),n=(side.p.length+end.p.length)/3;
 out.setAttribute('position',new THREE.Float32BufferAttribute(cat('p'),3));out.setAttribute('normal',new THREE.Float32BufferAttribute(cat('n'),3));out.setAttribute('uv',new THREE.Float32BufferAttribute(cat('u'),2));
 out.setIndex(Array.from({length:n},(_,i)=>i));out.addGroup(0,side.p.length/3,0);out.addGroup(side.p.length/3,end.p.length/3,1);g.dispose();if(g!==geo)geo.dispose();return out}
// Split a two-group wood geometry (0 = side grain, 1 = end grain) into two meshes in one group. The rest of RoboLab
// expects one material per mesh (Visuals, paint and depth read mesh.material.userData), so no material arrays are used.
function woodMesh(geo,sideMat,endMat){
 const grp=new THREE.Group(),idx=geo.index.array,parts=[[],[]];
 geo.groups.forEach(gr=>{for(let i=gr.start;i<gr.start+gr.count;i++)parts[gr.materialIndex].push(idx[i])});
 parts.forEach((list,k)=>{if(!list.length)return;const g=new THREE.BufferGeometry();for(const a in geo.attributes)g.setAttribute(a,geo.attributes[a].clone());
  g.setIndex(list);grp.add(new THREE.Mesh(g,k?endMat:sideMat))});
 geo.dispose();return grp}
// ----- live-edge slab (bench seat and back): one board sawn from a log, length along x, lying in the xz plane,
// y 0..T. The two long edges follow the tree's outline (wavy, never straight) and keep their bark, which bulges
// out a little and rounds over into the faces; the ends are sawn square and show the growth rings.
// Returns three geometries (faces, bark, ends) for three materials.
function liveEdgeSlab(L,W,T,seed){const R=mulberry32(seed),NX=72,NA=10,NB=6,ph=[R()*6.3,R()*6.3,R()*6.3,R()*6.3],ou=R()*4,ov=R()*4;
 const wave=(x,k)=>.022*Math.sin(x*2.3+ph[k])+.012*Math.sin(x*6.1+ph[k+1])+.005*Math.sin(x*17+ph[k]*2);
 const edge=(i,s)=>{const x=-L/2+L*i/NX;return s>0?W/2+wave(x,0):-W/2+wave(x,2)};   // z of the front (s 1) or back (s -1) edge
 const faces={p:[],u:[],i:[]},bark={p:[],u:[],i:[]},ends={p:[],u:[],i:[]};
 // a grid of quads; `flip` reverses the winding (the face normal is (step in i) × (step in j), or its opposite)
 const grid=(G,nu,nv,f,flip=false)=>{const b=G.p.length/3;for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const[x,y,z,u,v]=f(i,j);G.p.push(x,y,z);G.u.push(u,v)}
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=b+i*(nv+1)+j,c=a+nv+1;if(flip)G.i.push(a,a+1,c,a+1,c+1,c);else G.i.push(a,c,a+1,a+1,c,c+1)}};
 const R0=.012;   // the faces round over into the bark over the last 12 mm
 // top and bottom faces (bottom wound the other way): grain along x, knots and relief from the slab scan
 for(const top of[true,false])grid(faces,NX,NA,(i,j)=>{const x=-L/2+L*i/NX,zb=edge(i,-1)+R0,zf=edge(i,1)-R0,z=top?zb+(zf-zb)*j/NA:zf-(zf-zb)*j/NA;return[x,top?T:0,z,x+ou,z+ov]},true);   // x × z points down: flipped, up for the top
 // bark: from the top face, out over the bulge and back under to the bottom face, on each long edge
 for(const s of[1,-1])grid(bark,NX,NB,(i,j)=>{const x=-L/2+L*i/NX,a=j/NB*Math.PI,ze=edge(i,s),th=.006+.004*Math.sin(x*9+ph[3])+.003*Math.sin(x*31);
  const k=s>0?j:NB-j,aa=k/NB*Math.PI,y=T/2+T/2*Math.cos(aa),z=ze-s*R0+s*(R0+th)*Math.sin(aa);return[x,y,z,k/NB*.35,x*1.6]},true);
 // sawn ends: straight across, growth rings from the end-grain shader
 for(const e of[-1,1]){const i0=e<0?0:NX,x=e*L/2;grid(ends,NB,1,(j,k)=>{const zb=edge(i0,-1),zf=edge(i0,1),z=e<0?zb+(zf-zb)*j/NB:zf-(zf-zb)*j/NB;return[x,k?T:0,z,z/END_SIZE+.5,(k?T:0)/END_SIZE+.5]})}
 return[faces,bark,ends].map(G=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(G.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(G.u,2));g.setIndex(G.i);g.computeVertexNormals();return g})}
// ----- photographed boards (planter boxes) -----
// "Oak boards": visual/materials/wood, "Wood Floor 051" (the cupboards' scan), 24 rows of planks; each slat
// shows two rows (two boards). "Weathered planks": visual/materials/planks, "Planks 023 A", 12 rows; each
// slat shows one board. Row seams are kept off the slat edges; every slat takes its own stretch of the scan.
const BOARD_SCAN={oak:{rows:24,per:2},planks:{rows:12,per:1}};
function boardGeo(w,h,d,r,{rows,per}=BOARD_SCAN.oak){
 const g=new THREE.BoxGeometry(w,h,d),alongX=w>=d,T=Math.min(w,d),uv=g.attributes.uv,P=g.attributes.position,N=g.attributes.normal;
 const ROW=1/rows,INSET=.14*ROW,k=(r()*(rows-per+1))|0,v0=k*ROW+INSET,v1=(k+per)*ROW-INSET,scale=h/(v1-v0),ou=r();   // scale: metres per texture unit
 for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),along=alongX?x:z,across=alongX?z:x,nAlong=Math.abs(alongX?N.getX(i):N.getZ(i));
  const v=v0+(y/h+.5)*(v1-v0);
  if(Math.abs(N.getY(i))>.5)uv.setXY(i,ou+along/scale,v1-(across/T+.5)*T/scale);   // top/bottom edge: a thin strip of the top board
  else if(nAlong>.5)uv.setXY(i,ou+across/scale,v);                                 // cut end
  else uv.setXY(i,ou+along/scale,v)}                                               // face of the board
 return g}
// world-scale UVs for a solid panel (Corten plate, concrete wall): su × sv metres per texture repeat
function panelGeo(w,h,d,su,sv,r){const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv,P=g.attributes.position,N=g.attributes.normal,ou=r(),ov=r();
 for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),nx=Math.abs(N.getX(i)),ny=Math.abs(N.getY(i)),nz=Math.abs(N.getZ(i));
  const[a,b]=ny>=nx&&ny>=nz?[x,z]:nx>=nz?[z,y]:[x,y];uv.setXY(i,ou+a/su,ov+b/sv)}
 return g}
// stains multiply the photo colour; paints replace it (the grain still shows in the relief)
const PHOTO_FINISH={oak:{tint:[1,1,1]},honey:{tint:[1.12,.86,.6]},walnut:{tint:[.55,.4,.3]},teak:{tint:[.9,.62,.45]},natural:{tint:[1.15,1.08,.95]},
 graphite:{paint:[.11,.11,.12]},white:{paint:[.86,.85,.82]}};
// square-section beam swept along a planar (z = const) curve
function sweepBox(curve,depth,thick,steps,r){
 const pos=[],nor=[],uvs=[],idx=[],Bz=new THREE.Vector3(0,0,1),P=[],N=[],T=[],S=[0];
 for(let i=0;i<=steps;i++){const t=i/steps;P.push(curve.getPoint(t));const tg=curve.getTangent(t).normalize();T.push(tg);N.push(new THREE.Vector3().crossVectors(Bz,tg).normalize());if(i)S.push(S[i-1]+P[i].distanceTo(P[i-1]))}
 const ou=r()*8,ov=r()*8,corner=(i,a,b)=>P[i].clone().addScaledVector(N[i],a*thick/2).addScaledVector(Bz,b*depth/2);
 const tri=(a,b,c,n)=>{const va=new THREE.Vector3().fromArray(pos,a*3),vb=new THREE.Vector3().fromArray(pos,b*3),vc=new THREE.Vector3().fromArray(pos,c*3);
  if(vb.sub(va).cross(vc.sub(va)).dot(n)>=0)idx.push(a,b,c);else idx.push(a,c,b)};
 for(const[a0,b0,a1,b1,nf,wid]of[[1,-1,1,1,i=>N[i],depth],[-1,1,-1,-1,i=>N[i].clone().negate(),depth],[1,1,-1,1,()=>Bz,thick],[-1,-1,1,-1,()=>Bz.clone().negate(),thick]]){
  const base=pos.length/3;
  for(let i=0;i<=steps;i++){const e0=corner(i,a0,b0),e1=corner(i,a1,b1),n=nf(i);pos.push(e0.x,e0.y,e0.z,e1.x,e1.y,e1.z);nor.push(n.x,n.y,n.z,n.x,n.y,n.z);const U=S[i]/TEX_ALONG+ou;uvs.push(U,ov,U,ov+wid/TEX_ACROSS)}
  for(let i=0;i<steps;i++){const a=base+i*2,n=nf(i);tri(a,a+2,a+1,n);tri(a+1,a+2,a+3,n)}}
 const sideCount=idx.length;
 for(const[i,sg]of[[0,-1],[steps,1]]){const base=pos.length/3,n=T[i].clone().multiplyScalar(sg);
  for(const[a,b]of[[1,1],[1,-1],[-1,-1],[-1,1]]){const c=corner(i,a,b);pos.push(c.x,c.y,c.z);nor.push(n.x,n.y,n.z);uvs.push(a*thick/2/END_SIZE+.5,b*depth/2/END_SIZE+.5)}
  tri(base,base+1,base+2,n);tri(base,base+2,base+3,n)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(idx);g.addGroup(0,sideCount,0);g.addGroup(sideCount,idx.length-sideCount,1);return g}

// ===================== leaves and flowers =====================
const CREAM=lin(0xdfe8b4);
function makeLeaf(L,W,o,colBase,colTip,colRib,nu=20,nv=8){
 const pos=[],col=[],uv=[],idx=[],C=[new THREE.Vector3()],ds=L/nu;let y=0,z=0;
 for(let i=0;i<nu;i++){const t=i/nu,phi=o.droop*Math.pow(t,1.35);y+=Math.cos(phi)*ds;z+=Math.sin(phi)*ds;C.push(new THREE.Vector3(0,y,z))}
 for(let i=0;i<=nu;i++){const t=i/nu,phi=o.droop*Math.pow(t,1.35),N=new THREE.Vector3(0,-Math.sin(phi),Math.cos(phi));
  const prof=.12+.88*Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,.85))),.9),halfW=W/2*prof;
  for(let j=0;j<=nv;j++){const v=j/nv*2-1,edge=Math.pow(Math.abs(v),1.6);
   const zw=o.wave*Math.sin(t*o.wf*6.283+o.phase)*edge*halfW*.9,rip=o.wave*.35*Math.sin(v*4.4+t*7+o.phase)*prof*.02,cup=o.cup*v*v*halfW*.7,vein=-.006*Math.exp(-(v*v)/.02)*prof;
   const p=C[i].clone();p.x+=v*halfW;p.addScaledVector(N,cup+zw+rip+vein);pos.push(p.x,p.y,p.z);uv.push(j/nv,t);
   const c=colBase.clone().lerp(colTip,t*.8),av=Math.abs(v);if(av<.12)c.lerp(colRib,.35*(1-av/.12));if(o.var&&av>.62)c.lerp(CREAM,Math.min(1,(av-.62)/.3)*.85*prof);
   c.multiplyScalar(1.12);col.push(c.r,c.g,c.b)}}   // ×1.12 offsets the near-white leaf map
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*(nv+1)+j,b=a+1,c=a+nv+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
// a blossom of 280 triangles: the five lobes still read (was 720)
function makeFlowerGeo(){const R=.03,K=4,M=35,pos=[],uv=[],idx=[];
 for(let k=0;k<=K;k++)for(let j=0;j<=M;j++){const a=j/M*Math.PI*2,lobe=.38+.62*Math.pow(Math.abs(Math.cos(a*2.5)),.7),r=R*lobe*k/K,x=Math.cos(a)*r,y=Math.sin(a)*r;
  pos.push(x,y,.45*r*r/R+.0015*Math.sin(a*10)*(k/K));uv.push(x/(2*R)+.5,y/(2*R)+.5)}
 for(let k=0;k<K;k++)for(let j=0;j<M;j++){const a=k*(M+1)+j,b=a+1,c=a+M+1,d=c+1;idx.push(a,b,c,b,d,c)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}

// ===================== the module =====================
export function initGarden({renderer,scene,cam,obstacles,toast=()=>{},pointAt=null,track=null,door=null,cart=null,road=null,gravel=null}){
 const PX=GARDEN_ROOM.hx-.2,PZ=GARDEN_ROOM.hz-.2;   // objects are placed inside the hall walls
 const baker=makeBaker(renderer),cv=renderer.domElement;
 // The layout (which objects stand where, and their settings) is saved in the browser. Earlier versions saved
 // only the settings of the five default objects (robolab-garden-1); they are read once into the new layout.
 // (layout-2: the track changed shape in V15.10, so positions saved for the old oval are not reused)
 const QKEY='robolab-garden-quality',OLD_KEY='robolab-garden-1',LKEY='robolab-garden-layout-2';
 let Q=2048;try{const q=+localStorage.getItem(QKEY);if([1024,2048,4096].includes(q))Q=q}catch(e){}
 Q=Math.min(Q,baker.MAX);
 const defaultLayout=old=>LAYOUT.map(L=>({...L,seed:L.seed??L.id.length,state:(old||{})[L.id]||{}}));   // the defaults keep the look they always had
 let savedLayout=null;
 try{const s=JSON.parse(localStorage.getItem(LKEY)||'null');if(s&&Array.isArray(s.objects)){savedLayout=s.objects.filter(o=>o&&SCHEMA[o.type]&&Number.isFinite(o.x)&&Number.isFinite(o.z)&&typeof o.id==='string');
  // a layout saved before V15.10.5 had the wall shrubs built into the hall: they join it once, as objects
  if(!s.wallShrubs)WALL_SHRUBS().forEach(L=>{if(savedLayout.length<MAX_OBJECTS&&!savedLayout.some(o=>o.id===L.id))savedLayout.push({...L,state:{}})});
  // a layout saved before V15.10.12 gets the default obstacle box once
  if(!s.crate&&savedLayout.length<MAX_OBJECTS&&!savedLayout.some(o=>o.id===CRATE_DEFAULT.id))savedLayout.push({...CRATE_DEFAULT,seed:CRATE_DEFAULT.id.length,state:{}});
  // V15.10.8 made the circuit and the hall larger: a default object that still stands where an older version put it
  // moves to its new default place; objects placed or moved by hand stay where they are
  if(!(s.layoutV>=3))savedLayout.forEach(o=>{const was=OLD_SPOTS[o.id],now=LAYOUT.find(L=>L.id===o.id);
   if(was&&now&&was.some(([x,z])=>Math.abs(o.x-x)<.01&&Math.abs(o.z-z)<.01)){o.x=now.x;o.z=now.z}})}}catch(e){}
 if(!savedLayout){let old={};try{old=JSON.parse(localStorage.getItem(OLD_KEY)||'{}')||{}}catch(e){}savedLayout=defaultLayout(old)}
 const save=()=>{try{localStorage.setItem(LKEY,JSON.stringify({schema:'robolab-garden-layout-2',wallShrubs:true,crate:true,layoutV:3,objects:OBJ.map(b=>({id:b.id,type:b.type,name:b.name,x:b.x,z:b.z,ry:b.ry,seed:b.seed,defaults:b.defaults,state:b.state}))}))}catch(e){};
  objectsChanged()};

 // ----- texture cache: one baked set per key, disposed when no object uses it -----
 const cache=new Map();
 function tex(key,make){let t=cache.get(key);if(!t){t=make();cache.set(key,t)}return t}
 const WOOD_VARIANTS=4;   // four side materials per object with slightly different tints, so neighbouring pieces differ
 // end grain on cut ends is still drawn on the GPU: the photographed wood has none
 function endTex(key){return tex('end|'+key+'|'+Q,()=>{const p=WOOD[key];
  return baker.bake('woodEnd',Q/2,Q/2,{uL:v3(p.light||[0,0,0]),uD:v3(p.dark||[0,0,0]),uP:v3(p.pore||[0,0,0]),uBase:v3(p.base||[0,0,0]),uPaint:p.paint?1:0,uSeed:57,uC:new THREE.Vector2(.62,-.55)})})}
 // photographed PBR sets shipped with RoboLab (visual/materials/<name>, ambientCG, CC0): loaded once per use
 // (`key`), because a texture's repeat applies to every material that uses it
 const photoSets={},TL=new THREE.TextureLoader(),ANISO=renderer.capabilities.getMaxAnisotropy();
 function photo(name,key,repeat=[1,1]){const id=name+'|'+key;if(photoSets[id])return photoSets[id];
  const dir=new URL('visual/materials/'+name+'/',document.baseURI).href,o={},roles=[['map','color.jpg',THREE.sRGBEncoding],['normal','normal.jpg',THREE.LinearEncoding],['rough','roughness.jpg',THREE.LinearEncoding]];
  if(name==='metal')roles.push(['metal','metalness.jpg',THREE.LinearEncoding]);
  for(const[k,f,enc]of roles){const t=TL.load(dir+f,undefined,undefined,()=>toast('Texture '+name+'/'+f+' could not be loaded'));
   t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=enc;t.anisotropy=ANISO;t.repeat.set(repeat[0],repeat[1]);o[k]=t}
  return photoSets[id]=o}
 const leafVar=[{seed:11,veins:7,slant:.9},{seed:23,veins:8.5,slant:1.15},{seed:37,veins:6,slant:.7}];
 function plantTex(){return tex('plants|'+Q,()=>{
  const leaves=leafVar.map(v=>baker.bake('leaf',Q/4,Q/2,{uSeed:v.seed,uVeins:v.veins,uSlant:v.slant}));
  const stem=baker.bake('stem',Q/4,Q/16,{uSeed:6});stem.map.repeat.set(10,1);stem.data.repeat.set(10,1);
  const petal=baker.bake('petal',Q/2,Q/2,{uSeed:7}),core=baker.bake('core',Q/8,Q/8,{uSeed:8});
  return{leaves,stem,petal,core,dispose(){[...leaves,stem,petal,core].forEach(s=>s.dispose())}}})}
 function soilTex(){return tex('soil|'+Q,()=>{const s=baker.bake('soil',Q/2,Q/2,{uSeed:10});s.map.repeat.set(2.5,.87);s.data.repeat.set(2.5,.87);return s})}
 function sweep(){const used=new Set(['plants|'+Q,'soil|'+Q]);OBJ.forEach(b=>{if(b.state.wood&&!b.board)used.add('end|'+b.state.wood+'|'+Q)});
  for(const[k,t]of cache)if(!used.has(k)){t.dispose();cache.delete(k)}}
 const setMaps=(m,s,bs,rough=true)=>{m.map=s.map;m.bumpMap=s.data;m.roughnessMap=rough?s.data:null;m.bumpScale=bs;m.needsUpdate=true};

 // shared plant materials: leaf colour comes from vertex colours, so three leaf materials serve every object
 // a soft waxy sheen like real leaves (a thin clearcoat, matt underneath), not a plastic shine
 const leafMats=leafVar.map(()=>new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:1,clearcoat:.12,clearcoatRoughness:.55,side:THREE.DoubleSide,envMapIntensity:.45}));
 const coreMat=new THREE.MeshStandardMaterial({color:lin(0xe8c33f),roughness:.8,envMapIntensity:.5});
 const bloomGeo=makeFlowerGeo(),coreGeo=new THREE.SphereGeometry(.008,8,6),SHARED=new Set([bloomGeo,coreGeo]);
 function applyPlantTex(){const p=plantTex();leafMats.forEach((m,i)=>setMaps(m,p.leaves[i],.0007));setMaps(coreMat,p.core,.0005,false);
  OBJ.forEach(b=>{if(b.stemMat)setMaps(b.stemMat,p.stem,.0006,false);if(b.flowerMat)setMaps(b.flowerMat,p.petal,.0004)})}

 // ----- per-object materials -----
 const TINTS=[[1,1,1],[.96,.94,.91],[1.03,1.01,.98],[.98,.97,.95]];
 function woodMaterials(){const side=TINTS.map(t=>{const m=new THREE.MeshPhysicalMaterial({roughness:.6,metalness:0});m.color.setRGB(t[0],t[1],t[2]);return m});
  return{side,end:new THREE.MeshPhysicalMaterial({roughness:.85,metalness:0})}}
 // arch and bench wood: the photographed scan the cupboards use, at the cupboards' scale (1.8 m per repeat),
 // grain along each piece. Their UVs are 1 m along × 0.25 m across per unit, hence the repeat.
 function applyWood(b){const f=PHOTO_FINISH[b.state.wood]||PHOTO_FINISH.oak,t=photo('wood','member',[1/1.8,.25/1.8]),c=f.paint||f.tint;
  b.wood.side.forEach((m,i)=>{m.map=f.paint?null:t.map;m.normalMap=t.normal;m.roughnessMap=t.rough;m.bumpMap=null;m.normalScale.set(f.paint?.25:.45,f.paint?.25:.45);
   m.color.setRGB(c[0],c[1],c[2]);if(f.paint)m.color.convertSRGBToLinear();m.color.multiply(new THREE.Color(...TINTS[i]));m.needsUpdate=true});
  setMaps(b.wood.end,endTex(b.state.wood),.0015);applyVarnish(b)}
 const photoWood=()=>photo('wood','board');
 function applyBoard(b){const m=b.board,box=b.state.box;
  if(box==='corten'||box==='concrete'){   // weathered steel: even rust patina, matt, not metallic; concrete: cast, light grey
   const t=photo(box,'shell');m.map=t.map;m.normalMap=t.normal;m.roughnessMap=t.rough;m.color.set(0xffffff);m.metalness=0;m.roughness=1;m.clearcoat=0;
   m.normalScale.set(box==='corten'?.8:1,box==='corten'?.8:1);m.envMapIntensity=box==='corten'?.35:.3;m.needsUpdate=true;return}
  const f=PHOTO_FINISH[b.state.wood]||PHOTO_FINISH.oak,t=box==='planks'?photo('planks','board'):photoWood();
  m.map=f.paint?null:t.map;m.normalMap=t.normal;m.roughnessMap=t.rough;m.normalScale.set(f.paint?.25:box==='planks'?.8:.45,f.paint?.25:box==='planks'?.8:.45);
  const c=f.paint||f.tint;m.color.setRGB(c[0],c[1],c[2]);if(f.paint)m.color.convertSRGBToLinear();m.needsUpdate=true;applyVarnish(b)}
 function applyVarnish(b){const v=b.state.varnish/100;
  if(b.board){if(!BOX_WOOD.includes(b.state.box))return;const m=b.board,paint=!!(PHOTO_FINISH[b.state.wood]||{}).paint;m.roughness=(paint?.75:1)-.4*v;m.envMapIntensity=.3+.6*v;m.clearcoat=.6*v;m.clearcoatRoughness=.45-.3*v;return}
  const paint=!!(PHOTO_FINISH[b.state.wood]||{}).paint,wv=(b.state.weather||0)/100,dull=1-.85*wv;   // weathered wood: dry and matt, the finish worn off
  b.wood.side.forEach(m=>{m.roughness=Math.min(1,(paint?.75:1)-.4*v*dull+.25*wv);m.envMapIntensity=.3+.6*v*dull;m.clearcoat=.6*v*dull;m.clearcoatRoughness=.45-.3*v});
  if(b.slabTop){const m=b.slabTop;m.roughness=Math.min(1,1-.45*v*dull+.2*wv);m.envMapIntensity=.3+.6*v*dull;m.clearcoat=.7*v*dull;m.clearcoatRoughness=.4-.28*v}
  const e=b.wood.end;e.roughness=1-.35*v;e.envMapIntensity=.25+.5*v;e.clearcoat=.5*v;e.clearcoatRoughness=.5-.3*v}

 // ----- bench materials (V15.10.17): photographed sets in visual/materials/bench (ambientCG, CC0) -----
 // teak (Wood 063), cedar (Wood 026), silver-grey patina (Wood 073), live-edge slab (Wood 075), bark (Bark 012),
 // sand-cast iron (Metal 052 B), powder coat (Metal 027), anodized / brushed aluminium (Metal 009), perforated sheet
 // (Sheet Metal 004). Each file once per use (`key`), as photo() does; `roles` lists the files the set has.
 const ROLE={map:['color.jpg',THREE.sRGBEncoding],normal:['normal.jpg',THREE.LinearEncoding],rough:['roughness.jpg',THREE.LinearEncoding],
  metal:['metalness.jpg',THREE.LinearEncoding],alpha:['opacity.jpg',THREE.LinearEncoding]};
 function benchSet(name,key,repeat,roles){const id='bench/'+name+'|'+key;if(photoSets[id])return photoSets[id];
  const dir=new URL('visual/materials/bench/'+name+'/',document.baseURI).href,o={};
  for(const k of roles){const[f,enc]=ROLE[k],t=TL.load(dir+f,undefined,undefined,()=>toast('Texture bench/'+name+'/'+f+' could not be loaded'));
   t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=enc;t.anisotropy=ANISO;t.repeat.set(repeat[0],repeat[1]);o[k]=t}
  return photoSets[id]=o}
 // weathering: the wood's own photo blends into a silver-grey patina (a weathered-wood scan, desaturated and lifted),
 // first where the patina scan is light, so it spreads along the grain as on real teak or cedar left outdoors
 function weatherable(m){m.userData.uW={value:0};m.userData.uPat={value:null};m.customProgramCacheKey=()=>'bench-weather';
  m.onBeforeCompile=sh=>{sh.uniforms.uW=m.userData.uW;sh.uniforms.uPat=m.userData.uPat;
   sh.fragmentShader='uniform float uW;\nuniform sampler2D uPat;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
  vec4 texelColor=mapTexelToLinear(texture2D(map,vUv));
  if(uW>0.001){vec3 pt=mapTexelToLinear(texture2D(uPat,vUv*vec2(.83,.71)+vec2(.29,.13))).rgb;float g=dot(pt,vec3(.3,.59,.11));
   vec3 silver=vec3(g)*vec3(2.05,2.08,2.18)+vec3(.035);float w=clamp(uW*1.35-(.62-g*1.6)*.55,0.,1.);texelColor.rgb=mix(texelColor.rgb,silver,w);}
  diffuseColor*=texelColor;
#endif`)}}
 // cast iron side frames: the sand-cast relief of the photographed iron, with a pattern cast into it (scrollwork or
 // lettering). Drawn as a height map on a canvas in the side frame's own coordinates (1 m square, x -0.5..0.5,
 // y 0..1) and turned into a normal map, then combined with the sand-cast normals (tiled 4 × 4).
 const castCache={};
 function castNormal(kind){if(castCache[kind])return castCache[kind];const N=1024,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');
  g.fillStyle='#8080ff';g.fillRect(0,0,N,N);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.offset.set(.5,0);t.anisotropy=ANISO;castCache[kind]=t;
  const img=new Image();img.onload=()=>{for(let i=0;i<4;i++)for(let j=0;j<4;j++)g.drawImage(img,i*N/4,j*N/4,N/4,N/4);
   if(kind==='plain'){t.needsUpdate=true;return}
   const h=document.createElement('canvas');h.width=h.height=N;const H=h.getContext('2d');H.fillStyle='#000';H.fillRect(0,0,N,N);
   const P=(x,y)=>[(x+.5)*N,(1-y)*N];   // frame metres → canvas pixels
   H.strokeStyle='#fff';H.fillStyle='#fff';H.lineCap='round';H.filter='blur(1.6px)';
   const spiral=(x,y,r,dir,turns=1.6)=>{H.beginPath();for(let k=0;k<=60;k++){const a=k/60*turns*6.283,rr=r*(1-k/60*.85),[px,py]=P(x+Math.cos(a)*rr*dir,y+Math.sin(a)*rr);k?H.lineTo(px,py):H.moveTo(px,py)}H.stroke()};
   const sScroll=(x,y0,y1,r)=>{spiral(x,y0+r,r,1);spiral(x,y1-r,r,-1);H.beginPath();const[a,b]=P(x+r,y0+r),[c2,d]=P(x-r,y1-r);H.moveTo(a,b);H.bezierCurveTo(a,(b+d)/2,c2,(b+d)/2,c2,d);H.stroke()};
   H.lineWidth=7;
   if(kind==='scroll'){
    // front and back legs: an S-scroll each; the seat rail: a running wave with curls; the back upright: leaves
    sScroll(.28,.09,.36,.028);sScroll(-.275,.09,.36,.028);
    H.beginPath();for(let k=0;k<=80;k++){const x=-.17+k/80*.40,y=.43+.018*Math.sin(k/80*6.283*3);const[px,py]=P(x,y);k?H.lineTo(px,py):H.moveTo(px,py)}H.stroke();
    for(let k=0;k<3;k++)spiral(-.1+k*.13,.43+(k%2?-.012:.012),.012,k%2?1:-1,1.2);
    for(let k=0;k<5;k++){const t2=k/4,x=-.25-t2*.058,y=.52+t2*.36;const[px,py]=P(x,y);H.save();H.translate(px,py);H.rotate(-.1+(k%2?.6:-.6));H.beginPath();H.ellipse(0,0,9,20,0,0,6.283);H.fill();H.restore()}
    for(let k=0;k<7;k++){const a=.25+k*.36,[px,py]=P(.02+Math.cos(a)*.205,.17+Math.sin(a)*.115);H.beginPath();H.arc(px,py,5,0,6.283);H.fill()}}   // beads along the lower arch
   else{   // lettering cast along the back upright and a maker's plate on the front leg
    H.filter='blur(1.2px)';H.font='bold 30px Georgia, serif';H.textAlign='center';H.textBaseline='middle';
    const[ux,uy]=P(-.28,.7);H.save();H.translate(ux,uy);H.rotate(-Math.PI/2+.08);H.fillText('ROBOLAB',0,0);H.restore();
    const[fx,fy]=P(.28,.22);H.save();H.translate(fx,fy);H.rotate(-Math.PI/2);H.font='bold 22px Georgia, serif';H.fillText('PARK · 1899',0,0);H.restore();
    H.lineWidth=4;H.strokeRect(...P(-.02-.17,.465),.36*N,.06*N);H.font='bold 24px Georgia, serif';H.fillText('GARDEN TRACK',...P(-.005,.432))}
   const hd=H.getImageData(0,0,N,N).data,bd=g.getImageData(0,0,N,N),o=bd.data,k=2.4;   // height → normal (Sobel), raised pattern
   for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=(y*N+x)*4,hL=hd[i-4],hR=hd[i+4],hU=hd[i-N*4],hD=hd[i+N*4];if(!(hL|hR|hU|hD))continue;
    const ex=-(hR-hL)/255*k,ey=(hD-hU)/255*k;let nx=(o[i]/127.5-1)+ex,ny=(o[i+1]/127.5-1)+ey,nz=o[i+2]/127.5-1;const l=Math.hypot(nx,ny,nz)||1;
    o[i]=(nx/l+1)*127.5;o[i+1]=(ny/l+1)*127.5;o[i+2]=(nz/l+1)*127.5}
   g.putImageData(bd,0,0);t.needsUpdate=true};
  img.src=new URL('visual/materials/bench/castiron/normal.jpg',document.baseURI).href;return t}
 // all of a bench's looks: wood (slats or slab), bark, perforated sheet, and the frame metal
 function applyBench(b){const st=b.state,wv=st.weather/100,brushed=st.grain==='brushed',pat=benchSet('patina','w',[1,1],['map']).map;
  const own=st.wood==='teak'||st.wood==='cedar';
  if(own){const t=benchSet(st.wood,'member',[1/1.1,.25/1.1],['map','normal','rough']);
   b.wood.side.forEach((m,i)=>{m.map=t.map;m.normalMap=t.normal;m.roughnessMap=t.rough;m.normalScale.set(brushed?1.25:.6,brushed?1.25:.6);m.color.setRGB(...TINTS[i]);m.needsUpdate=true});
   setMaps(b.wood.end,endTex(st.wood),.0015)}
  else{applyWood(b);if(brushed)b.wood.side.forEach(m=>m.normalScale.multiplyScalar(2.2))}
  // live-edge slab: knotty high-relief top, bark on the long edges, sawn ends with growth rings
  const sl=benchSet('slab','top',[1/1.3,1/1.3],['map','normal','rough']),m=b.slabTop;m.map=sl.map;m.normalMap=sl.normal;m.roughnessMap=sl.rough;
  m.normalScale.set(brushed?1.9:1.3,brushed?1.9:1.3);m.color.setRGB(1.05,1,.95);m.needsUpdate=true;
  const bk=benchSet('bark','edge',[1,1],['map','normal','rough']);b.bark.map=bk.map;b.bark.normalMap=bk.normal;b.bark.roughnessMap=bk.rough;b.bark.normalScale.set(1.6,1.6);
  b.bark.color.setRGB(.74,.6,.47);b.bark.needsUpdate=true;
  for(const w of[...b.wood.side,m]){w.userData.uW.value=st.seat==='slats'&&(PHOTO_FINISH[st.wood]||{}).paint?0:wv;w.userData.uPat.value=pat}
  applyVarnish(b);
  // frame: paint over sand-cast iron, powder coat over steel (both dielectric: the paint is what you see), or
  // anodized aluminium (metallic, the brushed scan tinted by the anodizing colour)
  const f=FRAME[st.frame],gl=st.gloss/100,mt=st.metal,col=lin(f.c);
  for(const M of[b.metal,b.sideMetal]){M.color.copy(col);M.map=null;M.bumpMap=null;
   // (the brushed scan's colour is not used: anodizing is a clear, tinted oxide, so the tint is the colour; the
   // brush lines come from its normals and roughness)
   if(mt==='anodized'){const t=benchSet('anodized','frame',[2,2],['normal','rough']);M.normalMap=t.normal;M.roughnessMap=t.rough;M.metalnessMap=null;
    M.metalness=.92;M.roughness=.62-.45*gl;M.normalScale.set(.35,.35);M.envMapIntensity=1.35}
   else{const t=mt==='cast'?benchSet('castiron','frame',[3,3],['normal','rough']):benchSet('powder','frame',[2,2],['normal','rough']);
    M.normalMap=t.normal;M.roughnessMap=t.rough;M.metalnessMap=null;M.metalness=mt==='cast'?.12:.05;M.roughness=(mt==='cast'?1.05:.95)-.8*gl;
    M.normalScale.set(mt==='cast'?.9:.45,mt==='cast'?.9:.45);M.envMapIntensity=.5+.8*gl}
   M.needsUpdate=true}
  if(mt==='cast'){b.sideMetal.normalMap=castNormal(st.emboss);b.sideMetal.normalScale.set(1,1)}
  // perforated seat sheet: the frame's finish, with the sheet's holes (opacity map: cut through, not painted on)
  const pf=benchSet('perforated','seat',[1,1],['normal','rough','alpha']),pm=b.mesh;pm.color.copy(col);pm.alphaMap=pf.alpha;pm.normalMap=pf.normal;pm.roughnessMap=pf.rough;
  pm.metalness=mt==='anodized'?.9:.1;pm.roughness=.8-.55*gl;pm.envMapIntensity=.6+.6*gl;pm.needsUpdate=true}

 // ----- objects -----
 const root=new THREE.Group();root.name='garden objects';root.userData.noPaint=true;
 const OBJ=[];
 // one object: its record (id, type, name, position, heading, seed, settings), its own materials and its group
 function makeObject(L){const S=SCHEMA[L.type],b={...L,ry:L.ry||0,seed:Number.isFinite(L.seed)?L.seed:(Math.random()*1e6)|0,
   state:{...S.defaults,...(L.defaults||{}),...(L.state||{})},solids:[],wood:woodMaterials(),group:new THREE.Group()};
  // drop saved values that are no longer valid
  S.rows.forEach(r=>{const v=b.state[r.k],set=r.sw||r.opts;if(set?!(v in set):!(Number.isFinite(v)&&v>=r.min&&v<=r.max))b.state[r.k]=S.defaults[r.k]});
  b.group.position.set(b.x,0,b.z);b.group.rotation.y=b.ry+b.state.rot*Math.PI/180;b.group.scale.setScalar(b.state.scale/100);b.group.userData.label=S.title.toLowerCase();
  b.group.userData.gardenObj=b;b.group.userData.detailed=true;root.add(b.group);
  if(L.type==='shrub')b.pot=new THREE.MeshStandardMaterial({color:lin(POT[b.state.pot].c),roughness:1,metalness:0,envMapIntensity:.4,side:THREE.DoubleSide});
  if(L.type==='crate'){b.plank=new THREE.MeshStandardMaterial({roughness:.7});b.frameMat=new THREE.MeshStandardMaterial({roughness:.75});b.texs=[]}
  if(L.type==='curved'){b.cb=curvedMats();b.cb.seat.forEach(m=>weatherable(m))}
  if(L.type==='modern'){b.mb=modernMats();b.mb.seat.forEach(m=>weatherable(m))}
  const plants=!['bench','crate','curved','modern'].includes(L.type);
  if(plants){b.stemMat=new THREE.MeshStandardMaterial({color:lin(LEAF[b.state.leaf].stem),roughness:.75,envMapIntensity:.5})}
  if(plants)b.flowerMat=new THREE.MeshStandardMaterial({color:lin(0xf4f2ec),roughness:1,side:THREE.DoubleSide,envMapIntensity:.5});
  // planter and pot: tulip petals and lavender buds take their colour per instance
  if(L.type==='planter'||L.type==='shrub'){b.petalMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,side:THREE.DoubleSide,envMapIntensity:.5});
   b.budMat=new THREE.MeshStandardMaterial({roughness:.85,envMapIntensity:.3})}
  if(L.type==='bench'){b.metal=new THREE.MeshStandardMaterial({color:0x17171a,metalness:.6,roughness:.45});
   b.sideMetal=new THREE.MeshStandardMaterial({color:0x17171a,metalness:.6,roughness:.45});   // the two cast side frames (embossed pattern)
   b.slabTop=new THREE.MeshPhysicalMaterial({roughness:.8,metalness:0});b.bark=new THREE.MeshStandardMaterial({roughness:1,metalness:0});
   b.mesh=new THREE.MeshStandardMaterial({roughness:.5,metalness:.3,alphaTest:.5,side:THREE.DoubleSide});
   [...b.wood.side,b.slabTop].forEach(m=>weatherable(m))}
  if(L.type==='planter'){b.board=new THREE.MeshPhysicalMaterial({roughness:.9,metalness:0});
   b.soil=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,envMapIntensity:.2});b.liner=new THREE.MeshStandardMaterial({color:0x5a4a3c,roughness:.95,envMapIntensity:.2})}
  OBJ.push(b);return b}
 savedLayout.forEach(makeObject);
 const meshOwner=new Map();   // mesh → object, for taps

 function clearGroup(g){while(g.children.length){const ch=g.children[0];ch.traverse(o=>{if(o.isMesh){meshOwner.delete(o);if(!SHARED.has(o.geometry))o.geometry.dispose();if(o.isInstancedMesh&&o.dispose)o.dispose()}});g.remove(ch)}}
 function setSolids(b,list){b.solids.forEach(m=>{const i=obstacles.indexOf(m);if(i>=0)obstacles.splice(i,1)});b.solids=list;if(shown)list.forEach(m=>obstacles.push(m))}
 function finish(b,g,solids){g.traverse(o=>{if(o.isMesh){o.castShadow=!o.userData.noShadow;o.receiveShadow=true;meshOwner.set(o,b)}});solids.forEach(m=>m.userData.label=b.group.userData.label);return solids}

 // --- arch gate: four posts, top beams and slats, two curved arches with cross ties, braces, climbing and hanging vines ---
 function buildArch(b){const st=b.state,g=b.group;clearGroup(g);const r=mulberry32(99),solids=[];
  const span=st.span/100,H=st.height/100,D=st.depth/100,post=.12,beamH=.14,beamW=.1,postH=H-beamH;
  const add=(geo,x,y,z)=>{const m=woodMesh(geo,b.wood.side[(r()*WOOD_VARIANTS)|0],b.wood.end);m.position.set(x,y,z);g.add(m);solids.push(...m.children);return m};
  for(const sx of[-1,1])for(const sz of[-1,1]){
   add(woodBox(post,postH,post,r),sx*span/2,postH/2,sz*D/2);
   add(woodBox(post*1.6,.06,post*1.6,r),sx*span/2,.03,sz*D/2);
   add(woodBox(post*1.35,.06,post*1.35,r),sx*span/2,.09,sz*D/2);
   add(woodBox(post*1.5,.05,post*1.5,r),sx*span/2,postH-.02,sz*D/2)}
  for(const sz of[-1,1])add(woodBox(span+post*2.4,beamH,beamW,r),0,H-beamH/2,sz*D/2);
  for(let i=0;i<7;i++)add(woodBox(.07,.06,D+beamW*2+.12,r),-span/2+span*i/6,H+.03,0);
  const xi=span/2-post*.2,y0=H*.42,rise=H-beamH-.04-y0;
  for(const sz of[-1,1])add(sweepBox(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-xi,y0,sz*D/2),new THREE.Vector3(0,y0+rise*2,sz*D/2),new THREE.Vector3(xi,y0,sz*D/2)),.07,.11,48,r),0,0,0);
  const mid=new THREE.QuadraticBezierCurve3(new THREE.Vector3(-xi,y0,0),new THREE.Vector3(0,y0+rise*2,0),new THREE.Vector3(xi,y0,0));
  for(let i=1;i<6;i++){const p=mid.getPoint(i/6);add(woodBox(.06,.06,D,r),p.x,p.y,0)}
  for(const sx of[-1,1])for(const sz of[-1,1])add(woodBox(.05,.34,.05,r),sx*(span/2-post*.9),postH-.2,sz*(D/2-beamW*.9)).rotation.z=sx*.78;
  // greenery
  let rnd=mulberry32(1234),lc=0;const LP=LEAF[st.leaf],FP=FLOWER[st.flower];
  const dens=st.density/100,ls=st.leafsize/100,hang=st.hang/100,w=st.wave/100;
  const leafGeo=makeLeaf(.16,.075,{wave:.004+.03*w,droop:.55,cup:.4,wf:2.2,phase:0,var:LP.var},lin(LP.base),lin(LP.tip),lin(LP.rib),10,6);   // 120 triangles a leaf (was 320)
  // leaves: collected, then drawn as three instanced meshes (one per leaf texture). Each leaf gets a slightly
  // different shade, as on a real vine; a separate random stream keeps the layout of earlier versions.
  const leafLists=[[],[],[]],shade=mulberry32(4321);
  const addLeaf=(p,yaw,pitch,size,roll=0)=>{const s=shade(),c=new THREE.Color(.84+s*.26,.86+s*.22,.8+shade()*.24);
   leafLists[(lc++*7)%3].push({m:at(p,[pitch,roll,yaw],size),c})};
  SHARED.add(leafGeo);
  const addVine=(pts,radius,every,pr,sr)=>{const curve=new THREE.CatmullRomCurve3(pts);g.add(new THREE.Mesh(new THREE.TubeGeometry(curve,24,radius,6,false),b.stemMat));
   const n=Math.max(3,Math.floor(curve.getLength()/every));for(let i=0;i<=n;i++){const t=i/n;addLeaf(curve.getPoint(t),rnd()*6.283,pr[0]+rnd()*(pr[1]-pr[0]),sr[0]+rnd()*(sr[1]-sr[0])*(1-t*.35),(rnd()-.5)*.8)}return curve};
  // blossoms: collected and drawn as two instanced meshes (petals, centres) at the end
  const blooms=[],bloomCores=[],bf=new THREE.Object3D(),lift=new THREE.Matrix4().makeTranslation(0,0,.004);
  const addBloom=p=>{if(!FP.c||rnd()>FP.d)return;bf.position.copy(p);bf.rotation.set(-Math.PI/2+(rnd()-.5)*1.1,(rnd()-.5)*.6,rnd()*6.283,'YXZ');bf.scale.setScalar(.8+rnd()*.45);
   bf.updateMatrix();blooms.push({m:bf.matrix.clone()});bloomCores.push({m:bf.matrix.clone().multiply(lift)})};
  const every=.075-.045*dens,S=s=>s*ls,zf=D/2+post*.5+.03,zb=-zf;
  for(const z of[zf,zb]){const pts=[];for(let i=0;i<=8;i++)pts.push(new THREE.Vector3(-span/2-.1+(span+.2)*i/8,H+.06-.05*Math.abs(Math.sin(i*1.7)),z));
   const curve=addVine(pts,.011,every,[1.2,2.4],[S(.8),S(1.3)]);for(let i=0;i<=10;i++){const p=curve.getPoint(i/10);addLeaf(p,rnd()*6.283,rnd()*.9,S(.9+rnd()*.5));addBloom(p)}}
  const nTop=Math.floor(span*D*40*dens);for(let i=0;i<nTop;i++){const p=new THREE.Vector3((rnd()-.5)*span,H+.07+rnd()*.05,(rnd()-.5)*D);addLeaf(p,rnd()*6.283,rnd()*.8,S(.8+rnd()*.6));addBloom(p)}
  const nHang=Math.floor(4+span*3*dens);
  for(let i=0;i<nHang;i++){const front=rnd()>.35,x=(rnd()-.5)*(span+.2),z=front?zf+rnd()*.04:zb-rnd()*.04,len=(.35+rnd()*.85)*hang,sway=(rnd()-.5)*.25;
   addVine([new THREE.Vector3(x,H+.02,z),new THREE.Vector3(x+sway*.4,H-len*.45,z+(front?.05:-.05)),new THREE.Vector3(x+sway,H-len,z+(front?.02:-.02))],.006,every*1.15,[2.2,2.9],[S(.6),S(1.05)])}
  for(const sx of[-1,1])for(const sz of[-1,1]){if(rnd()<.3)continue;const x=sx*(span/2+post*.55),z=sz*(D/2+post*.55),pts=[],hgt=H*(.5+rnd()*.5);
   for(let i=0;i<=5;i++){const t=i/5;pts.push(new THREE.Vector3(x+Math.sin(t*7+sx)*.05,t*hgt,z+Math.cos(t*6)*.05))}addVine(pts,.007,every*1.2,[1,2.2],[S(.7),S(1.1)])}
  const rise2=H-.18-y0;
  for(const sz of[1,-1]){const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(-xi,y0,sz*(D/2+.06)),new THREE.Vector3(0,y0+rise2*2,sz*(D/2+.06)),new THREE.Vector3(xi,y0,sz*(D/2+.06)));
   const n=Math.floor(curve.getLength()/every/1.4);for(let i=0;i<=n;i++){const p=curve.getPoint(i/n);addLeaf(p,rnd()*6.283,1.1+rnd()*1.2,S(.8+rnd()*.5));if(rnd()<.3)addBloom(p)}
   for(let i=0;i<3;i++){const p=curve.getPoint(.25+rnd()*.5),len=(.25+rnd()*.5)*hang;addVine([p,new THREE.Vector3(p.x+.05,p.y-len*.6,p.z),new THREE.Vector3(p.x-.03,p.y-len,p.z)],.005,every*1.3,[2.3,2.9],[S(.55),S(.9)])}}
  leafLists.forEach((list,i)=>{if(list.length)g.add(instanced(leafGeo,leafMats[i],list))});
  if(blooms.length){g.add(instanced(bloomGeo,b.flowerMat,blooms));g.add(instanced(coreGeo,coreMat,bloomCores))}
  batchPlants(g,[b.stemMat],solids);   // the vine stems: one mesh
  if(b.leafGeo){SHARED.delete(b.leafGeo);b.leafGeo.dispose()}b.leafGeo=leafGeo;
  setSolids(b,finish(b,g,solids))}

 // --- planter box: three rows of slats on each side, a liner, soil and three clumps of wavy-leaved plants ---
 function buildPlanter(b){const st=b.state,g=b.group;clearGroup(g);const r=mulberry32(b.seed*97+5),solids=[],BL=2,BW=.75,BH=.55;
  const liner=new THREE.Mesh(new THREE.BoxGeometry(BL-.06,BH-.03,BW-.06),b.liner);liner.position.y=BH/2;g.add(liner);solids.push(liner);
  const box=st.box,part=(geo,x,y,z)=>{const m=new THREE.Mesh(geo,b.board);m.position.set(x,y,z);g.add(m);solids.push(m)};
  if(BOX_WOOD.includes(box)){   // three rows of slats on each side
   for(let row=0;row<3;row++){const y=.095+row*.185;
    for(const[w,d,x,z]of[[BL,.028,0,BW/2-.014],[BL,.028,0,-(BW/2-.014)],[.028,BW-.056,BL/2-.014,0],[.028,BW-.056,-(BL/2-.014),0]])part(boardGeo(w,.17,d,r,BOARD_SCAN[box]),x,y,z)}}
  else{   // solid shell: Corten steel plate (12 mm) with a folded top rim, or cast concrete walls (60 mm) with a cap
   const t=box==='corten'?.012:.06,s=box==='corten'?[1.2,1.2]:[2,1],H=BH-.01;
   for(const[w,d,x,z]of[[BL,t,0,BW/2-t/2],[BL,t,0,-(BW/2-t/2)],[t,BW-2*t,BL/2-t/2,0],[t,BW-2*t,-(BL/2-t/2),0]])part(panelGeo(w,H,d,s[0],s[1],r),x,H/2,z);
   const lip=box==='corten'?.045:.075,lh=box==='corten'?.012:.025;
   for(const[w,d,x,z]of[[BL+.004,lip,0,BW/2-lip/2+.002],[BL+.004,lip,0,-(BW/2-lip/2+.002)],[lip,BW-2*lip+.004,BL/2-lip/2+.002,0],[lip,BW-2*lip+.004,-(BL/2-lip/2+.002),0]])
    part(panelGeo(w,lh,d,s[0],s[1],r),x,BH-lh/2,z)}
  const soil=new THREE.Mesh(new THREE.BoxGeometry(BL-.1,.03,BW-.1),b.soil);soil.position.y=BH-.05;g.add(soil);
  // plants: seeded per planter and plant type, so the same settings always give the same plants
  const LP=LEAF[st.leaf];
  const c={g,b,st,Y0:BH-.04,S:st.size/100,wv:st.wave/100,dr:st.droop/100,n:st.density,LP,base:lin(LP.base),tip:lin(LP.tip),rib:lin(LP.rib),
   rs:mulberry32(b.seed*131+st.density*7+Object.keys(PLANT).indexOf(st.plant)*1009)};
  PLANTS[st.plant](c);
  if(st.flower!=='none'&&DAISY_PLANTS.includes(st.plant))daisies(c);
  batchPlants(g,[...leafMats,b.stemMat,b.flowerMat,b.petalMat,b.budMat,coreMat],solids);
  setSolids(b,finish(b,g,solids))}
 // Plants are many small meshes (every leaf has its own shape). They are rebuilt whenever a setting changes, so
 // after a build the plant meshes that share a material are merged into one mesh: the same picture in a few
 // draw calls instead of a hundred. Solid parts (box, slats) and instanced meshes are left as they are.
 function batchPlants(g,mats,solids){g.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(g.matrixWorld).invert(),sets=new Map();
  g.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||solids.includes(o)||!mats.includes(o.material))return;const geo=o.geometry;
   const key=o.material.uuid+'|'+Object.keys(geo.attributes).sort().join()+'|'+!!geo.index;if(!sets.has(key))sets.set(key,[]);sets.get(key).push(o)});
  for(const list of sets.values()){if(list.length<2)continue;
   const geos=list.map(o=>o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)));
   const merged=BufferGeometryUtils.mergeBufferGeometries(geos);geos.forEach(x=>x.dispose());if(!merged)continue;
   list.forEach(o=>{o.parent.remove(o);if(!SHARED.has(o.geometry))o.geometry.dispose()});g.add(new THREE.Mesh(merged,list[0].material))}}

 // ----- planter plants. The planting area is x ±0.9 m, z ±0.28 m on the soil (y = Y0); three clumps at x = -0.62, 0, 0.62 -----
 const CLUMPS=[-.62,0,.62],UP=new THREE.Vector3(0,1,0),DUMMY=new THREE.Object3D(),M4=new THREE.Matrix4();
 // random points in the planting area, at least `gap` apart
 // scattered plant positions, at least `gap` apart: over the planter box (default) or a round pot (area.round)
const BOX_AREA={x:.88,z:.26},POT_AREA={x:.14,z:.14,round:true};
function spread(rs,n,gap,A=BOX_AREA){const P=[];for(let k=0;k<n*30&&P.length<n;k++){const x=(rs()*2-1)*A.x,z=(rs()*2-1)*A.z;if(A.round&&(x/A.x)**2+(z/A.z)**2>1)continue;if(P.every(p=>Math.hypot(p[0]-x,p[1]-z)>=gap))P.push([x,z])}return P}
 const tube=(pts,r,mat,seg=10)=>new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),seg,r,5,false),mat);
 // one InstancedMesh from a list of matrices (and optional colours)
 function instanced(geo,mat,list){const im=new THREE.InstancedMesh(geo,mat,Math.max(1,list.length));im.count=list.length;im.frustumCulled=false;   // instances spread far beyond the geometry's own bounds
  list.forEach((it,i)=>{im.setMatrixAt(i,it.m);if(it.c)im.setColorAt(i,it.c)});im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;return im}
 const at=(pos,rot,s)=>{DUMMY.position.copy(pos);DUMMY.rotation.set(rot[0],rot[1],rot[2]||0,'YXZ');DUMMY.scale.setScalar(s);DUMMY.updateMatrix();return DUMMY.matrix.clone()};
 // a leaf (grows along local +y, faces local +z) pointing along `dir`, its face turned towards `up`
 function aim(pos,dir,up,s){const Y=dir.clone().normalize(),X=new THREE.Vector3().crossVectors(Y,up).normalize(),Z=new THREE.Vector3().crossVectors(X,Y);
  return M4.makeBasis(X,Y,Z).scale(new THREE.Vector3(s,s,s)).setPosition(pos).clone()}
 // thin tapered blades (grass, lavender foliage) merged into one mesh with vertex colours
 function blades(c,{per,len,width,lean,colA,colB,straw=0,spreadR=.12}){const{rs,Y0,S}=c,pos=[],col=[],uv=[],idx=[],m=7;
  (c.clumps||CLUMPS).forEach(cx=>{for(let i=0;i<per;i++){const az=rs()*6.283,r0=Math.sqrt(rs())*spreadR,bx=cx+Math.cos(az)*r0,bz=Math.sin(az)*r0*.7;
   const L=len[0]+rs()*(len[1]-len[0]),ln=lean[0]+rs()*(lean[1]-lean[0]),dirx=Math.cos(az),dirz=Math.sin(az),sx=-dirz,sz=dirx,ph=rs()*6.28,w0=width*(.7+rs()*.6);
   const ca=colA.clone().multiplyScalar(.85+rs()*.3),cb=(rs()<straw?new THREE.Color(.55,.45,.22):colB.clone()).multiplyScalar(.85+rs()*.3);
   let x=bx,y=Y0,z=bz;const v0=pos.length/3;
   for(let k=0;k<=m;k++){const t=k/m,w=w0*Math.pow(1-t,.8)+.0007,phi=ln*t*1.6,wob=c.wv*.02*Math.sin(t*6+ph);
    pos.push(x-sx*w/2+sx*wob,y,z-sz*w/2+sz*wob,x+sx*w/2+sx*wob,y,z+sz*w/2+sz*wob);const cc=ca.clone().lerp(cb,t);col.push(cc.r,cc.g,cc.b,cc.r,cc.g,cc.b);uv.push(0,t,1,t);
    const step=L/m*S;x+=dirx*Math.sin(phi)*step;z+=dirz*Math.sin(phi)*step;y+=Math.cos(phi)*step}
   for(let k=0;k<m;k++){const a=v0+k*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();c.g.add(new THREE.Mesh(g,leafMats[1]))}
 const PLANTS={
  // the original: three clumps of wavy, cupped leaves on short petioles
  wavy(c){const{g,b,rs,n,wv,dr,LP,base,tip,rib,Y0,S}=c;let lc=0;
   (c.clumps||CLUMPS).forEach((cx,ci)=>{const clump=new THREE.Group();clump.position.set(cx,Y0-.005,0);
    for(let i=0;i<n;i++){const rr=rs(),s={azim:i/n*Math.PI*2+rs()*.7+ci,tilt:.12+.95*rr*rr,L:(.26+rs()*.2)*S,h0:(.06+rs()*.1)*S,phase:rs()*6.283,wf:1.6+rs()*1.6,cup:.25+rs()*.5,droopMul:.7+rs()*.6,waveMul:.6+rs()*.8,jit:.9+rs()*.2};
     const yaw=new THREE.Group();yaw.rotation.y=s.azim;const tiltG=new THREE.Group();tiltG.rotation.x=s.tilt;yaw.add(tiltG);
     tiltG.add(tube([new THREE.Vector3(),new THREE.Vector3(0,s.h0*.55,.015),new THREE.Vector3(0,s.h0,.045)],.0075,b.stemMat,8));
     const leaf=new THREE.Mesh(makeLeaf(s.L,s.L*.42,{wave:.004+.028*wv*s.waveMul,droop:.25+1.1*dr*s.droopMul,cup:s.cup,wf:s.wf,phase:s.phase,var:LP.var},base.clone().multiplyScalar(s.jit),tip,rib,22),leafMats[(lc++*7)%3]);
     leaf.position.set(0,s.h0,.045);leaf.rotation.x=-.15;tiltG.add(leaf);clump.add(yaw)}
    g.add(clump)})},
  // arching fronds: a thin rachis with paired leaflets that shrink towards the tip
  fern(c){const{g,b,rs,n,dr,LP,base,tip,rib,Y0,S}=c,list=[],tmp=new THREE.Vector3();
   const leaflet=makeLeaf(.055,.017,{wave:.002,droop:.35,cup:.45,wf:1,phase:0,var:LP.var},base,tip,rib,6);
   (c.clumps||CLUMPS).forEach((cx,ci)=>{for(let i=0;i<n;i++){const az=i/n*6.283+rs()*.5+ci,L=(.34+rs()*.22)*S,tilt=.3+rs()*.75,sag=.25+dr*.75,dx=Math.cos(az),dz=Math.sin(az)*.8;
    const P=[];for(let k=0;k<=8;k++){const t=k/8,h=L*Math.sin(tilt)*t,y=L*Math.cos(tilt)*t-L*sag*t*t*.75;P.push(new THREE.Vector3(cx+dx*h+(rs()-.5)*.004,Y0+Math.max(.005,y),dz*h))}
    const curve=new THREE.CatmullRomCurve3(P);g.add(new THREE.Mesh(new THREE.TubeGeometry(curve,12,.0028,4,false),b.stemMat));
    const pairs=13;for(let k=1;k<=pairs;k++){const t=.1+.87*k/pairs,p=curve.getPoint(t),T=curve.getTangent(t),side=new THREE.Vector3().crossVectors(T,UP).normalize();
     const s=(1-t*.72)*(.85+rs()*.3)*S;for(const sg of[-1,1]){const dir=side.clone().multiplyScalar(sg*.9).addScaledVector(T,.45).addScaledVector(UP,.08);
      list.push({m:aim(p,dir,tmp.copy(UP).addScaledVector(T,-.2),s),c:new THREE.Color(1,1,1).multiplyScalar(.9+rs()*.2)})}}}});
   g.add(instanced(leaflet,leafMats[2],list))},
  // ornamental grass: tufts of thin blades arching outwards; a few have dry tips
  grass(c){const{base,tip,dr}=c;blades(c,{per:c.n*10,len:[.26,.56],width:.012,lean:[.12+dr*.3,.5+dr*.7],colA:base,colB:tip,straw:.1,spreadR:.15})},
  // succulent rosettes: fleshy cupped leaves in a golden-angle spiral, blue-green with pink tips
  succulent(c){const{g,rs,n,LP,Y0,S}=c,list=[];
   const sb=lin(LP.base).lerp(lin(0x6f9a86),.3),st=lin(LP.tip).lerp(lin(0xc98a96),.4),sr=lin(LP.rib).lerp(lin(0xcfe0c8),.2);
   const leaf=makeLeaf(.07,.036,{wave:0,droop:.15,cup:.95,wf:1,phase:0,var:false},sb,st,sr,8);
   spread(rs,Math.round(n*.7),.15*S,c.area).forEach(([x,z])=>{const R=(.075+rs()*.04)*S,N=18+((rs()*12)|0),tint=new THREE.Color(1,1,1).multiplyScalar(.85+rs()*.3),y=Y0+.004;
    for(let k=0;k<N;k++){const f=k/N,yaw=k*2.39996+rs()*.1,tilt=.12+1.15*f,s=R/.07*(.4+.6*f);list.push({m:at(new THREE.Vector3(x,y+.012*(1-f),z),[tilt,yaw],s),c:tint})}});
   g.add(instanced(leaf,leafMats[0],list))},
  // tulips: a stem, two strap leaves and a cup of six petals (or a closed green bud with no colour chosen)
  tulip(c){const{g,b,rs,n,wv,dr,LP,base,tip,rib,Y0,S,st}=c,petals=[],F=FLOWER[st.flower].c,col=F?lin(F):lin(LEAF[st.leaf].stem).lerp(new THREE.Color(.6,.75,.45),.4);
   const petal=makeLeaf(.055,.036,{wave:0,droop:-.25,cup:.9,wf:1,phase:0,var:false},new THREE.Color(1,1,1),new THREE.Color(1,1,1),new THREE.Color(1,1,1),8);
   let lc=0;spread(rs,Math.round(n*1.3),.065,c.area).forEach(([x,z])=>{const h=(.26+rs()*.14)*S,lx=(rs()-.5)*.06,lz=(rs()-.5)*.06,top=new THREE.Vector3(x+lx,Y0+h,z+lz);
    g.add(tube([new THREE.Vector3(x,Y0,z),new THREE.Vector3(x+lx*.3,Y0+h*.5,z+lz*.3),top],.0035,b.stemMat,8));
    for(let k=0;k<2;k++){const lf=new THREE.Mesh(makeLeaf((.15+rs()*.08)*S,.045*S,{wave:.003+.02*wv,droop:.35+dr*.9,cup:.6,wf:1.5,phase:rs()*6,var:LP.var},base,tip,rib,14),leafMats[(lc++)%3]);
     lf.position.set(x,Y0,z);lf.rotation.set(.18+rs()*.2,rs()*6.283,0,'YXZ');g.add(lf)}
    const pc=col.clone().multiplyScalar(.85+rs()*.3),open=F?1:.62;
    for(let k=0;k<6;k++){const outer=k>=3,yaw=k*(Math.PI*2/3)+(outer?Math.PI/3:0)+rs()*.1,tilt=F?(outer?.3:.16):-.05,off=.006*open;
     petals.push({m:at(new THREE.Vector3(top.x-Math.sin(yaw)*off,top.y-.004,top.z-Math.cos(yaw)*off),[-tilt,yaw],open*(outer?1:.94)),c:pc})}});
   g.add(instanced(petal,b.petalMat,petals))},
  // lavender: a mound of grey-green blades with thin stems carrying spikes of small buds in whorls
  lavender(c){const{g,b,rs,n,Y0,S,st,LP}=c,buds=[],F=FLOWER[st.flower].c,col=F?lin(F):lin(0x8a6bc0),grey=lin(LP.base).lerp(lin(0x8a9a86),.55);
   blades(c,{per:Math.round(n*3),len:[.1,.18],width:.004,lean:[.3,.9],colA:grey.clone().multiplyScalar(.8),colB:grey,spreadR:.14});
   const bud=new THREE.IcosahedronGeometry(.0042,0);bud.scale(1,1.45,1);
   (c.clumps||CLUMPS).forEach(cx=>{const per=Math.round(n*2.4);for(let i=0;i<per;i++){const az=rs()*6.283,r0=Math.sqrt(rs())*.08,bx=cx+Math.cos(az)*r0,bz=Math.sin(az)*r0*.7,lean=.08+rs()*.42,L=(.3+rs()*.18)*S;
    const tipP=new THREE.Vector3(bx+Math.cos(az)*Math.sin(lean)*L,Y0+Math.cos(lean)*L,bz+Math.sin(az)*Math.sin(lean)*L*.7),mid=new THREE.Vector3().lerpVectors(new THREE.Vector3(bx,Y0,bz),tipP,.5);mid.y+=.01;
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(bx,Y0,bz),mid,tipP]);g.add(new THREE.Mesh(new THREE.TubeGeometry(curve,6,.0016,4,false),b.stemMat));
    const pc=col.clone().multiplyScalar(.8+rs()*.35);
    for(let w=0;w<9;w++){const t=.7+.3*w/8,p=curve.getPoint(t),k=w>6?3:5,s=(1-w/14)*S;
     for(let j=0;j<k;j++){const a=j/k*6.283+w*.7,o=new THREE.Vector3(Math.cos(a)*.0042*s,0,Math.sin(a)*.0042*s);buds.push({m:at(p.clone().add(o),[0,a],s),c:pc})}}}});
   g.add(instanced(bud,b.budMat,buds))}};
 // optional flowers for the leafy plants: five-petal blooms on thin stems just above the foliage
 function daisies(c){const{g,b,rs,st,Y0,S}=c,count=Math.round(st.bloom/100*20),top={wavy:.4,fern:.34,grass:.42,succulent:.1}[st.plant]*S;
  // stems merged into one mesh, blossoms and centres as two instanced meshes
  const stems=[],blooms=[],cores=[],f=new THREE.Object3D(),lift=new THREE.Matrix4().makeTranslation(0,0,.004);
  spread(rs,count,.07,c.area).forEach(([x,z])=>{const h=top*(.8+rs()*.4)+.03,lx=(rs()-.5)*.05,lz=(rs()-.5)*.05,p=new THREE.Vector3(x+lx,Y0+h,z+lz);
   stems.push(tube([new THREE.Vector3(x,Y0,z),new THREE.Vector3(x+lx*.4,Y0+h*.55,z+lz*.4),p],.0022,b.stemMat,8).geometry);
   f.position.copy(p);f.rotation.set(-Math.PI/2+(rs()-.5)*.9,(rs()-.5)*.5,rs()*6.283,'YXZ');f.scale.setScalar((.75+rs()*.4)*Math.min(1.2,S));
   f.updateMatrix();blooms.push({m:f.matrix.clone()});cores.push({m:f.matrix.clone().multiply(lift)})});
  if(!stems.length)return;
  g.add(new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(stems),b.stemMat));stems.forEach(x=>x.dispose());
  g.add(instanced(bloomGeo,b.flowerMat,blooms));g.add(instanced(coreGeo,coreMat,cores))}

 // --- classic bench: five seat slats, three tilted back slats, cast side frames with armrests, braces and bolts ---
 function buildBench(b){const g=b.group;clearGroup(g);const r=mulberry32(b.seed*53+1),solids=[],M=b.metal;
  const W=geo=>{const m=woodMesh(geo,b.wood.side[(r()*WOOD_VARIANTS)|0],b.wood.end);g.add(m);solids.push(...m.children);return m};
  const TILT=-.24,cosT=Math.cos(TILT),sinT=Math.sin(TILT);
  const slat=(L,Wd,T)=>{const s=new THREE.Shape();s.moveTo(-L/2,-Wd/2);s.lineTo(L/2,-Wd/2);s.lineTo(L/2,Wd/2);s.lineTo(-L/2,Wd/2);s.closePath();
   const e=new THREE.ExtrudeGeometry(s,{depth:T,steps:1,bevelEnabled:true,bevelThickness:.006,bevelSize:.006,bevelSegments:2});e.translate(0,0,-T/2);return woodAlongX(e,r)};
  const add=(geo,mat,solid=true)=>{const m=new THREE.Mesh(geo,mat);g.add(m);if(solid)solids.push(m);return m};
  const bolt=(rad,h)=>new THREE.CylinderGeometry(rad,rad,h,6),seat=b.state.seat;
  if(seat==='slab'){   // live-edge slabs: a 55 mm seat board and a 45 mm back board, bark on their long edges
   const part=(L,Wd,T,seed,place)=>{const[fa,bk,en]=liveEdgeSlab(L,Wd,T,seed),grp=new THREE.Group();place(grp);g.add(grp);
    for(const[geo,mat]of[[fa,b.slabTop],[bk,b.bark],[en,b.wood.end]]){const m=new THREE.Mesh(geo,mat);grp.add(m);solids.push(m)}};
   part(1.56,.58,.055,b.seed*7+3,p=>p.position.set(0,.41,.03));
   part(1.56,.4,.045,b.seed*7+11,p=>{p.rotation.x=Math.PI/2+TILT;p.position.set(0,.44+cosT*.33-sinT*.0,-.24+sinT*.33-.02)})}
  else if(seat==='mesh'){   // perforated sheet: a seat pan with a rolled front edge, and a back panel; holes ~1 cm
   const sheet=(w,h,d)=>{const geo=new THREE.BoxGeometry(w,h,d),uv=geo.attributes.uv,s=[w,h,d],faceUV=[[2,1],[2,1],[0,2],[0,2],[0,1],[0,1]];
    for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;uv.setXY(i,uv.getX(i)*s[faceUV[f][0]]/.3,uv.getY(i)*s[faceUV[f][1]]/.3)}return geo};
   const pan=add(sheet(1.44,.004,.56),b.mesh);pan.position.set(0,.455,.03);
   const lip=add(new THREE.CylinderGeometry(.014,.014,1.44,32,1,true),M);lip.rotation.z=Math.PI/2;lip.position.set(0,.445,.31);
   const back=add(sheet(1.44,.42,.004),b.mesh);back.rotation.x=TILT;back.position.set(0,.44+cosT*.32,-.24+sinT*.32);
   for(const z of[-.2,.26])add(new THREE.BoxGeometry(1.44,.025,.02),M).position.set(0,.44,z)}   // stiffening rails under the pan
  else{
   for(let i=0;i<5;i++){const m=W(slat(1.5,.095,.04));m.rotation.x=-Math.PI/2;m.position.set(0,.44,.26-i*.115)}
   [.17,.32,.47].forEach(t=>{const m=W(slat(1.5,.12,.04));m.rotation.x=TILT;m.position.set(0,.44+cosT*t,-.24+sinT*t);
    [-.7,.7].forEach(bx=>{const bt=add(bolt(.013,.016),M,false);bt.rotation.x=TILT+Math.PI/2;bt.position.set(bx,m.position.y-sinT*.028,m.position.z+cosT*.028)})})}
  [.2,-.18].forEach(z=>{const br=add(new THREE.BoxGeometry(1.46,.05,.06),M);br.position.set(0,.36,z)});
  const frameGeo=()=>{const s=new THREE.Shape();
   s.moveTo(.245,.05);s.quadraticCurveTo(.26,.12,.245,.19);s.quadraticCurveTo(.02,.33,-.2,.19);s.quadraticCurveTo(-.245,.12,-.235,.05);s.lineTo(-.315,.05);
   s.quadraticCurveTo(-.3,.14,-.285,.26);s.lineTo(-.27,.4);s.lineTo(-.342,.92);s.quadraticCurveTo(-.35,.965,-.295,.955);s.lineTo(-.205,.47);s.lineTo(.26,.47);
   s.quadraticCurveTo(.285,.46,.28,.42);s.lineTo(.27,.4);s.quadraticCurveTo(.3,.14,.315,.05);s.closePath();
   const h=new THREE.Path();h.moveTo(.205,.39);h.quadraticCurveTo(.215,.3,.205,.235);h.quadraticCurveTo(.02,.385,-.185,.235);h.quadraticCurveTo(-.2,.3,-.185,.39);h.closePath();s.holes.push(h);
   const e=new THREE.ExtrudeGeometry(s,{depth:.055,steps:1,bevelEnabled:true,bevelThickness:.007,bevelSize:.007,bevelSegments:3});e.translate(0,0,-.0275);return e};
  for(const x of[.72,-.72]){const side=new THREE.Group();side.position.x=x;g.add(side);
   const fr=new THREE.Mesh(frameGeo(),b.sideMetal);fr.rotation.y=-Math.PI/2;side.add(fr);solids.push(fr);
   for(const z of[.28,-.275]){const p1=new THREE.Mesh(new THREE.BoxGeometry(.105,.025,.19),M);p1.position.set(0,.0125,z);side.add(p1);solids.push(p1);
    const p2=new THREE.Mesh(new THREE.BoxGeometry(.086,.032,.16),M);p2.position.set(0,.041,z);side.add(p2);solids.push(p2)}
   const pts=[[.45,.26],[.55,.3],[.64,.24],[.68,.08],[.66,-.1],[.6,-.22],[.545,-.266]].map(p=>new THREE.Vector3(0,p[0],p[1]));
   const arm=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),48,.026,10,false),M);arm.scale.x=.62;side.add(arm);solids.push(arm);
   const blk=new THREE.Mesh(new THREE.BoxGeometry(.022,.1,.075),M);blk.position.set(x>0?.036:-.036,.5,.26);side.add(blk);
   for(const y of[.475,.53]){const bt=new THREE.Mesh(bolt(.012,.014),M);bt.rotation.z=Math.PI/2;bt.position.set(x>0?.05:-.05,y,.26);side.add(bt)}}
  setSolids(b,finish(b,g,solids));if(built)applyBench(b)}   // a new seat kind needs its materials set

 // --- potted shrub: a charcoal (or chosen colour) fibre-cement pot, woody stems, a dense rounded canopy of small
 // leaves over a dark core so no gaps show, and small blossoms on the outside. Used by the hall's shrubs too.
 let kit=null;
 function shrubKit(){if(kit)return kit;const pl=photo('plaster','pot',[1.2,.5]),soilMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1});setMaps(soilMat,soilTex(),.01);
  const blossom={};
  kit={pl,soilMat,potMat:new THREE.MeshStandardMaterial({color:0x34373c,roughness:1,metalness:0,normalMap:pl.normal,roughnessMap:pl.rough,envMapIntensity:.4}),
   bark:new THREE.MeshStandardMaterial({color:0x4a3a2a,roughness:.95}),core:new THREE.MeshStandardMaterial({color:lin(0x1d3a1c),roughness:1}),
   leaf:makeLeaf(.045,.022,{wave:.002,droop:.25,cup:.5,wf:1,phase:0,var:false},lin(0x2c5a28),lin(0x5e9440),lin(0x8fbf6a),3,2),   // 12 triangles (cupped along the midrib): enough for a 4.5 cm leaf among 780
   petals:c=>{if(!blossom[c]){const m=new THREE.MeshStandardMaterial({color:lin(c),roughness:.9,side:THREE.DoubleSide,envMapIntensity:.4});setMaps(m,plantTex().petal,.0004);blossom[c]=m}return blossom[c]}};
  SHARED.add(kit.leaf);return kit}
 function growShrub(g,{s=1,flower=null,R,pot,solids}){const K=shrubKit();
  potAndSoil(g,pot,solids);
  const Rr=.3*s,Ry=Rr*.85,cy=.42+Ry*.92;
  // Drawn cheaply: one mesh for the five stems, one instanced mesh each for the leaves, blossoms and blossom
  // centres. Only the pot and the dark core cast shadows; the core stands in for the canopy's shadow.
  const stems=[];
  for(let k=0;k<5;k++){const a=k/5*6.283+R(),top=new THREE.Vector3(Math.cos(a)*Rr*.45,cy-Ry*.2,Math.sin(a)*Rr*.45);   // woody stems from the soil into the canopy
   stems.push(tube([new THREE.Vector3(Math.cos(a)*.02,.41,Math.sin(a)*.02),new THREE.Vector3(Math.cos(a)*Rr*.2,.41+(cy-.41)*.45,Math.sin(a)*Rr*.2),top],.008*s+.004,K.bark,6).geometry)}
  const st=new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(stems),K.bark);stems.forEach(x=>x.dispose());st.userData.noShadow=true;g.add(st);
  const lump=new THREE.Mesh(new THREE.IcosahedronGeometry(Rr*.86,2),K.core);lump.scale.set(1,.85,1);lump.position.y=cy;g.add(lump);   // dark core: no gaps show through
  const n=Math.round(780*s*s),leaves=[],dir=new THREE.Vector3(),tan=new THREE.Vector3(),P=new THREE.Vector3();
  const bumps=[R()*6,R()*6,R()*6];
  for(let i=0;i<n;i++){
   let u=R()*2-1;if(u<-.55)u=-.55+R()*.4;const th=R()*6.283,rr=Math.sqrt(1-u*u);dir.set(rr*Math.cos(th),u,rr*Math.sin(th));   // mostly the upper and side surface
   const lumpy=1+.09*Math.sin(3*th+bumps[0])*Math.cos(2*u*3+bumps[1])+.05*Math.sin(5*th+bumps[2]);
   const d=(.86+R()*.16)*lumpy;P.set(dir.x*Rr*d,cy+dir.y*Ry*d,dir.z*Rr*d);
   tan.set(R()-.5,R()-.5,R()-.5).cross(dir).normalize().addScaledVector(dir,.35);   // along the surface, tipped slightly out
   const sh=.78+R()*.3+.12*u;leaves.push({m:aim(P,tan,dir,(.8+R()*.45)*Math.min(1.1,s+.1)),c:new THREE.Color(sh,sh*(1.02+R()*.05),sh*.95)})}
  const lv=instanced(K.leaf,leafMats[(R()*3)|0],leaves);lv.userData.noShadow=true;g.add(lv);
  if(flower){const fm=K.petals(flower),blooms=[],cores=[],f=new THREE.Object3D(),lift=new THREE.Matrix4().makeTranslation(0,0,.004);
   for(let i=0;i<Math.round(48*s*s);i++){
    let u=R()*1.3-.3;u=Math.min(1,u);const th=R()*6.283,rr=Math.sqrt(1-u*u);dir.set(rr*Math.cos(th),u,rr*Math.sin(th));
    f.position.set(dir.x*Rr*1.02,cy+dir.y*Ry*1.02,dir.z*Rr*1.02);f.rotation.set(0,0,0);f.scale.setScalar(1);f.lookAt(f.position.x*2,cy+(f.position.y-cy)*2,f.position.z*2);   // facing outwards
    f.rotateZ(R()*6.283);f.scale.setScalar((1+R()*.4)*s);f.updateMatrix();blooms.push({m:f.matrix.clone()});cores.push({m:f.matrix.clone().multiply(lift)})}
   for(const[geo,mat,list]of[[bloomGeo,fm,blooms],[coreGeo,coreMat,cores]]){const im=instanced(geo,mat,list);im.userData.noShadow=true;g.add(im)}}}
 // the pot: an open-topped tapered cylinder (its material is double-sided, so the inner wall shows above the soil)
 // and the soil 1 cm below the rim. A closed pot put its lid in the soil's plane, and the two flickered in wedges.
 function potAndSoil(g,pot,solids){const pm=new THREE.Mesh(new THREE.CylinderGeometry(.21,.16,.42,28,1,true),pot);pm.position.y=.21;g.add(pm);solids.push(pm);
  const base=new THREE.Mesh(new THREE.CircleGeometry(.16,28),pot);base.rotation.x=Math.PI/2;base.position.y=.001;g.add(base);
  const soil=new THREE.Mesh(new THREE.CylinderGeometry(.203,.203,.03,28),shrubKit().soilMat);soil.position.y=.395;g.add(soil)}
 function buildShrub(b){const g=b.group,st=b.state;clearGroup(g);const solids=[];
  if(st.plant==='shrub'||!PLANTS[st.plant])growShrub(g,{flower:FLOWER[st.flower].c,R:mulberry32(b.seed*71+3),pot:b.pot,solids});
  else{   // the same pot and soil, holding one round clump of a planter plant
   potAndSoil(g,b.pot,solids);
   const LP=LEAF[st.leaf];
   const c={g,b,st,Y0:.408,S:.8,wv:.55,dr:.45,n:st.density,LP,base:lin(LP.base),tip:lin(LP.tip),rib:lin(LP.rib),clumps:[0],area:POT_AREA,
    rs:mulberry32(b.seed*131+st.density*7+Object.keys(PLANT).indexOf(st.plant)*1009)};
   PLANTS[st.plant](c);
   if(st.flower!=='none'&&DAISY_PLANTS.includes(st.plant))daisies(c);
   batchPlants(g,[...leafMats,b.stemMat,b.flowerMat,b.petalMat,b.budMat,coreMat],solids)}
  setSolids(b,finish(b,g,solids))}

 // --- obstacle box: a panelled core inside a square frame (four posts, eight rails), an optional X-brace on the four
 // sides and optional nail heads along the frame. Every setting rebuilds it (a few meshes and two 512 px canvases).
 const crateNailMat=new THREE.MeshStandardMaterial({color:0x222222,roughness:.5,metalness:.9});
 const CRATE_NAIL_GEO={flat:new THREE.CylinderGeometry(.006,.006,.003,8),round:new THREE.SphereGeometry(.007,8,6),spike:new THREE.ConeGeometry(.004,.025,6)};
 Object.values(CRATE_NAIL_GEO).forEach(g=>SHARED.add(g));
 function crateTextures(b){const st=b.state,R=mulberry32(b.seed*61+st.planks*13+Object.keys(CRATE_MAT).indexOf(st.mat)*7),rnd=()=>R();
  const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c},f=CRATE_FIN[st.mat][1][st[CRATE_FIN[st.mat][0]]],rows=st.planks,n=Math.max(1,Math.round(rows/2));
  const iron=()=>{const W=512,H=512,c=cv(W,H),g=c.getContext('2d'),s=22;g.fillStyle=f.base;g.fillRect(0,0,W,H);   // tread plate: raised lugs in a diamond pattern
   for(let j=0,y=s/2;y<H+s;j++,y+=s)for(let i=0,x=(j%2?s/2:0);x<W+s;i++,x+=s){g.save();g.translate(x,y);g.rotate(((i+j)%2?1:-1)*Math.PI/4);
    g.fillStyle=f.lug;g.globalAlpha=.8;g.beginPath();g.ellipse(0,0,8,2.6,0,0,7);g.fill();g.strokeStyle=f.edge;g.globalAlpha=.5;g.lineWidth=1;g.stroke();g.restore()}
   g.globalAlpha=1;g.strokeStyle=f.edge;g.lineWidth=4;for(let r=0;r<=n;r++){g.beginPath();g.moveTo(0,r*H/n);g.lineTo(W,r*H/n);g.stroke()}return c};
  const conc=()=>{const W=512,H=512,c=cv(W,H),g=c.getContext('2d');g.fillStyle=f.base;g.fillRect(0,0,W,H);
   for(let i=0;i<60;i++){const x=rnd()*W,y=rnd()*H,r=20+rnd()*60,v=rnd()>.5?255:0,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,`rgba(${v},${v},${v},.07)`);gr.addColorStop(1,`rgba(${v},${v},${v},0)`);g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r)}
   for(let i=0;i<3000;i++){const v=60+rnd()*150|0;g.fillStyle=`rgba(${v},${v},${v},.14)`;g.fillRect(rnd()*W,rnd()*H,1+rnd()*2,1+rnd()*2)}
   g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=3;for(let r=0;r<=n;r++){g.beginPath();g.moveTo(0,r*H/n);g.lineTo(W,r*H/n);g.stroke()}return c};
  const flat=(a,e)=>{const c=cv(128,128),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,128,128);gr.addColorStop(0,a);gr.addColorStop(1,e);g.fillStyle=gr;g.fillRect(0,0,128,128);
   for(let i=0;i<800;i++){const v=rnd()>.5?255:0;g.fillStyle=`rgba(${v},${v},${v},0.05)`;g.fillRect(rnd()*128,rnd()*128,2,2)}return c};
  const frameWood=()=>{const c=cv(128,128),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,128,0);gr.addColorStop(0,f.stops[0]);gr.addColorStop(.5,f.stops[1]);gr.addColorStop(1,f.stops[2]);
   g.fillStyle=gr;g.fillRect(0,0,128,128);for(let i=0;i<60;i++){g.strokeStyle=`rgba(${f.grain},${.05+rnd()*.15})`;g.lineWidth=.6+rnd()*1.2;const x=rnd()*128;g.beginPath();g.moveTo(x,0);g.lineTo(x+(rnd()-.5)*6,128);g.stroke()}return c};
  const k=st.mat;return{f,panel:k==='glass'?null:k==='wood'?paintCratePanel(f,rows,rnd):k==='iron'?iron():conc(),frame:k==='glass'?flat('#44474c','#26282b'):k==='wood'?frameWood():k==='iron'?flat(f.lug,f.edge):flat(f.base,f.base)}}
 function buildCrate(b){const st=b.state,g=b.group;clearGroup(g);b.texs.forEach(t=>t.dispose());b.texs=[];
  const T=crateTextures(b),k=st.mat,glass=k==='glass',pm=b.plank,fm=b.frameMat;
  const mk=c=>{const t=new THREE.CanvasTexture(c);t.anisotropy=8;t.encoding=THREE.sRGBEncoding;b.texs.push(t);return t};
  pm.map=pm.bumpMap=null;pm.transparent=glass;pm.opacity=glass?T.f.op:1;pm.depthWrite=!glass;pm.side=glass?THREE.DoubleSide:THREE.FrontSide;
  if(glass){pm.color.setHex(T.f.tint);pm.metalness=0}
  else{pm.color.setHex(0xffffff);const t=mk(T.panel);pm.map=t;pm.bumpMap=t;pm.bumpScale=k==='iron'?.6:.1;pm.metalness=k==='iron'?.8:k==='wood'?.04:0}
  fm.map=mk(T.frame);fm.metalness=glass||k==='iron'?.8:k==='wood'?.05:.1;fm.color.setHex(CRATE_TONE[st.tone].c);
  const RG={wood:[.85,.5],iron:[.65,.4],conc:[.97,.25],glass:[.12,.1]}[k],v=st.shine/100;   // surface gloss: rougher → glossier
  for(const m of[pm,fm]){m.roughness=RG[0]-RG[1]*v;m.envMapIntensity=.2+.8*v;m.needsUpdate=true}
  const L=st.len/100,D=st.wid/100,H=st.hgt/100,F=Math.max(.012,Math.min(L,H,D)*.1),solids=[];
  const add=(geo,mat,x,y,z,par=g)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);par.add(m);return m};
  const core=add(new THREE.BoxGeometry(L-.006,H-.006,D-.006),pm,0,H/2,0);solids.push(core);if(glass)core.userData.noShadow=true;
  for(const sx of[-1,1])for(const sz of[-1,1])add(new THREE.BoxGeometry(F,H,F),fm,sx*(L-F)/2,H/2,sz*(D-F)/2);
  for(const sy of[-1,1]){const y=H/2+sy*(H-F)/2;
   for(const sz of[-1,1])add(new THREE.BoxGeometry(L-2*F,F*.98,F*.98),fm,0,y,sz*(D-F)/2);
   for(const sx of[-1,1])add(new THREE.BoxGeometry(F*.98,F*.98,D-2*F),fm,sx*(L-F)/2,y,0)}
  if(st.brace==='on')for(const[w,rot,off]of[[L,0,D/2-.001],[L,Math.PI,D/2-.001],[D,Math.PI/2,L/2-.001],[D,-Math.PI/2,L/2-.001]]){
   const fg=new THREE.Group();fg.rotation.y=rot;fg.position.y=H/2;g.add(fg);const bl=Math.hypot(w-2*F,H-2*F),a=Math.atan2(H-2*F,w-2*F);
   for(const s of[1,-1])add(new THREE.BoxGeometry(bl,F*.8,.008),fm,0,0,off,fg).rotation.z=s*a}
  // nails: heads at the corners and mid-points of the frame on the four sides and the top, standing out of the face
  if(st.nails!=='none'){const list=[],up=new THREE.Vector3(0,1,0),o=new THREE.Object3D(),R=mulberry32(b.seed*17+7);
   const face=(n,u,vv,c,hu,hv)=>{for(const[a,e]of[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]){
    o.position.copy(c).addScaledVector(u,a*(hu-F/2)).addScaledVector(vv,e*(hv-F/2)).addScaledVector(n,.002);
    o.quaternion.setFromUnitVectors(up,n);o.rotateX((R()-.5)*.15);o.rotateZ((R()-.5)*.15);o.updateMatrix();list.push({m:o.matrix.clone()})}};
   const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1),C=new THREE.Vector3(0,H/2,0);
   for(const s of[1,-1]){face(Z.clone().multiplyScalar(s),X,Y,C.clone().addScaledVector(Z,s*D/2),L/2,H/2);face(X.clone().multiplyScalar(s),Z,Y,C.clone().addScaledVector(X,s*L/2),D/2,H/2)}
   face(Y,X,Z,new THREE.Vector3(0,H,0),L/2,D/2);
   const im=instanced(CRATE_NAIL_GEO[st.nails],crateNailMat,list);im.userData.noShadow=true;g.add(im)}
  setSolids(b,finish(b,g,solids))}

 // --- curved bench: built by curved-bench.js (the configurator's geometry) with this object's own materials ---
 function buildCurvedBench(b){clearGroup(b.group);applyLooks(b);const solids=buildCurved(b.group,b.state,b.cb);setSolids(b,finish(b,b.group,solids))}
 function buildModernBench(b){clearGroup(b.group);applyLooks(b);const solids=buildModern(b.group,b.state,b.mb);setSolids(b,finish(b,b.group,solids))}
 // the classic bench's textures on the curved and modern benches: photographed teak / cedar seats with weathering
 // (any wood seat can weather), and painted sand-cast iron, powder-coated or anodized frames and legs
 function benchPhotoLooks(seat,metal,st,metalKey,colour){const P=CB_WOOD[st.seatWood]?.photo,wood=st.seatMat==='wood',pat=benchSet('patina','w',[1,1],['map']).map;
  if(wood&&P){const t=benchSet(P,'cb',[.82,.045],['map','normal','rough']);seat.forEach((m,i)=>{m.map=t.map;m.bumpMap=null;m.normalMap=t.normal;m.roughnessMap=t.rough;m.normalScale.set(.6+st.grain/100,.6+st.grain/100);m.color.setRGB(...TINTS[i]);m.needsUpdate=true})}
  seat.forEach(m=>{m.userData.uW.value=wood?(st.weather||0)/100:0;m.userData.uPat.value=pat;if(wood&&st.weather>0){m.roughness=Math.min(1,m.roughness+.25*st.weather/100);m.clearcoat*=1-.85*st.weather/100}});
  const k=st[metalKey],gl=1-st.rough/100,M=metal;if(k==='concretePhoto'){const t=photo('concrete','legs',[1.5,1.5]);M.map=t.map;M.normalMap=t.normal;M.roughnessMap=t.rough;M.bumpMap=null;M.metalness=0;M.roughness=1;M.color.setHex(colour);M.needsUpdate=true;return}
  if(!PHOTO_FRAMES.includes(k))return;M.color.setHex(colour);M.map=null;M.bumpMap=null;
  if(k==='anodized'){const t=benchSet('anodized','frame',[2,2],['normal','rough']);M.normalMap=t.normal;M.roughnessMap=t.rough;M.metalness=.92;M.roughness=.62-.45*gl;M.normalScale.set(.35,.35);M.envMapIntensity=1.35}
  else{const t=k==='castPaint'?benchSet('castiron','frame',[3,3],['normal','rough']):benchSet('powder','frame',[2,2],['normal','rough']);M.normalMap=t.normal;M.roughnessMap=t.rough;
   M.metalness=k==='castPaint'?.12:.05;M.roughness=(k==='castPaint'?1.05:.95)-.8*gl;M.normalScale.set(k==='castPaint'?.9:.45,k==='castPaint'?.9:.45);M.envMapIntensity=.5+.8*gl}
  M.needsUpdate=true}
 const BUILD={arch:buildArch,planter:buildPlanter,bench:buildBench,shrub:buildShrub,crate:buildCrate,curved:buildCurvedBench,modern:buildModernBench};
 function applyLooks(b){const st=b.state;
  if(b.type==='crate')return;   // its materials are set when it is built
  if(b.type==='curved'){curvedLooks(b.cb,st);benchPhotoLooks(b.cb.seat,b.cb.frame,st,'frMat',CB_FR_COLS[st.frCol].c);return}
  if(b.type==='modern'){seatLooks(b.mb.seat,st);modernLegLooks(b.mb,st);benchPhotoLooks(b.mb.seat,b.mb.leg,st,'legMat',MB_LEG_COLS[st.legCol].c);
   if(st.capCol==='match'&&b.group.children.length)b.group.traverse(o=>{if(o.material===b.mb.cap)o.material=b.mb.leg});return}
  if(b.type==='bench'){applyBench(b);return}
  if(b.type==='shrub'){const K=shrubKit();b.pot.color.copy(lin(POT[st.pot].c));b.pot.normalMap=K.pl.normal;b.pot.roughnessMap=K.pl.rough;b.pot.needsUpdate=true;
   b.stemMat.color.copy(lin(LEAF[st.leaf].stem));if(FLOWER[st.flower].c)b.flowerMat.color.copy(lin(FLOWER[st.flower].c));return}
  if(b.board)applyBoard(b);else applyWood(b);
  if(b.stemMat)b.stemMat.color.copy(lin(LEAF[st.leaf].stem));
  if(b.flowerMat&&FLOWER[st.flower].c)b.flowerMat.color.copy(lin(FLOWER[st.flower].c));
  // bench frame: painted cast metal, with the photographed metal's relief and roughness under the paint colour
  if(b.metal){const f=FRAME[st.frame],gl=st.gloss/100,t=photo('metal','frame',[3,3]),m=b.metal;m.color.copy(lin(f.c));m.metalness=f.m;m.roughness=(.62-.5*gl)*1.6;m.envMapIntensity=.6+.7*gl;
   m.map=null;m.bumpMap=null;m.normalMap=t.normal;m.normalScale.set(.6,.6);m.roughnessMap=t.rough;m.needsUpdate=true}
  if(b.soil){const s=soilTex();setMaps(b.soil,s,.012);setMaps(b.liner,s,.006)}}

 // ----- show / hide with the track -----
 let built=false,shown=false,pending=null,hinted=false;
 function buildAll(){applyPlantTex();OBJ.forEach(b=>{applyLooks(b);BUILD[b.type](b)});built=true;sweep();applyPlantTex()}
 function show(on){
  if(on===shown&&(built||pending))return;shown=on;
  if(on){scene.add(root);
   // built after the scene's one-time start-up material pass, so these materials keep their own finish
   if(!built&&!pending)pending=setTimeout(()=>{pending=null;if(!shown)return;buildAll();OBJ.forEach(b=>setSolids(b,b.solids));refreshOutline()},0);
   else OBJ.forEach(b=>setSolids(b,b.solids));
   setTimeout(()=>{if(shown)hall.show(true)},0);   // after the start-up pass that paints the walls
   if(!hinted){hinted=true;setTimeout(()=>toast('Garden track: tap the arch gate, a planter or a bench to customise it'),400)}}
  else{scene.remove(root);OBJ.forEach(b=>b.solids.forEach(m=>{const i=obstacles.indexOf(m);if(i>=0)obstacles.splice(i,1)}));closePanel();stopPlacing();hall.show(false)}
  objectsChanged()}

 // ===================== the hall around the garden track =====================
 // Shown only with the garden track, so the other tracks keep their room: polished stone tiles over the
 // wooden floor (the photographed tile set, warm tint), light grey walls without the teal band, tall
 // windows on the west and east walls, wall panels and a door frame, an ENTRANCE sign, potted plants by
 // the walls and grey safety rails along both track edges. Rails and pots are solid (ToF and contacts).
 // Windows, panels and the sign fade with their wall when the camera looks through it.
 const hall=(()=>{
  const grp=new THREE.Group();grp.name='garden hall';grp.userData.noPaint=true;
  let made=false,on=false,solids=[],moved=[],walls=[],wallCols=[],wallNorms=[],hidden=[],parked=[],detached=[];const decor=[];
  const dir=new URL('visual/materials/',document.baseURI).href,tl=new THREE.TextureLoader(),AN=renderer.capabilities.getMaxAnisotropy();
  const load=(f,enc,rep)=>{const t=tl.load(dir+f);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=enc;t.anisotropy=AN;t.repeat.set(rep[0],rep[1]);return t};
  const boxAt=(w,h,d,x,y,z,yaw=0)=>{const g=new THREE.BoxGeometry(w,h,d);g.rotateY(yaw);g.translate(x,y,z);return g};
  // a mesh fixed to a wall: its own transparent material so it can follow that wall's fade
  // renderOrder 1: drawn after the (see-through) walls, so a pane is never hidden behind its own wall. (Sorted by
  // distance alone, the panes nearer than the wall's centre showed and the rest did not: half a glass wall.)
  const onWall=(geo,mat,x,y,z,ry=0)=>{const m=new THREE.Mesh(geo,mat.clone());m.material.transparent=true;m.renderOrder=1;m.position.set(x,y,z);m.rotation.y=ry;grp.add(m);decor.push(m);return m};
  function glass(){const c=document.createElement('canvas');c.width=256;c.height=512;const g=c.getContext('2d'),R=mulberry32(321);
   const gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,'#b9d9f0');gr.addColorStop(.55,'#e6f2f9');gr.addColorStop(.6,'#dfe8e2');gr.addColorStop(1,'#c9d6c8');g.fillStyle=gr;g.fillRect(0,0,256,512);
   g.filter='blur(7px)';for(let i=0;i<16;i++){g.fillStyle=`rgba(${55+R()*40|0},${100+R()*50|0},${60+R()*30|0},.55)`;g.beginPath();g.ellipse(R()*256,330+R()*70,26+R()*34,36+R()*36,0,0,7);g.fill()}
   g.filter='none';const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t}
  function signTex(){const c=document.createElement('canvas');c.width=512;c.height=150;const g=c.getContext('2d');g.fillStyle='#1f2937';g.fillRect(0,0,512,150);
   g.strokeStyle='#e5e7eb';g.lineWidth=6;g.strokeRect(8,8,496,134);g.fillStyle='#fff';g.font='bold 64px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('↑  ENTRANCE',256,78);
   const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t}
  const HX=GARDEN_ROOM.hx,HZ=GARDEN_ROOM.hz;   // inner half sizes of the hall (wall faces)
  function make(){made=true;
   // floor: 60 cm polished stone tiles over the whole hall (8 tiles per texture repeat)
   // light beige and polished: low roughness and a strong environment term, so the windows reflect in it
   const rep=[2*HX/4.8,2*HZ/4.8],fm=new THREE.MeshStandardMaterial({color:new THREE.Color(.9,.86,.79),map:load('tile/color.jpg',THREE.sRGBEncoding,rep),
    normalMap:load('tile/normal.jpg',THREE.LinearEncoding,rep),roughnessMap:load('tile/roughness.jpg',THREE.LinearEncoding,rep),roughness:.2,metalness:0,envMapIntensity:1.35});
   fm.normalScale.set(1.1,1.1);const fl=new THREE.Mesh(new THREE.PlaneGeometry(2*HX,2*HZ),fm);fl.rotation.x=-Math.PI/2;fl.position.y=.0003;fl.receiveShadow=true;fl.userData.label='tiled floor';grp.add(fl);
   // glass curtain walls (west and east): floor-to-ceiling panes between dark aluminium mullions, a transom
   // and a base rail; the glass shows sky and trees. Powder-coated aluminium: photographed metal relief.
   const alu=photo('metal','alu',[1,1]);
   const frame=new THREE.MeshStandardMaterial({color:0x4a515b,metalness:.35,roughness:.9,normalMap:alu.normal,roughnessMap:alu.rough}),pane=new THREE.MeshBasicMaterial({map:glass()});
   const curtain=(x,ry,z0=-2.9,z1=2.9,panes=6)=>{const g=new THREE.Group();g.position.set(x,0,(z0+z1)/2);g.rotation.y=ry;const W=z1-z0,pw=W/panes,y0=.12,y1=2.42,h=y1-y0;
    const part=(geo,mat,px,py,pz)=>{const m=onWall(geo,mat,0,0,0);grp.remove(m);m.position.set(px,py,pz);g.add(m)};
    for(let i=0;i<panes;i++)part(new THREE.PlaneGeometry(pw-.04,h),pane,-W/2+pw*(i+.5),y0+h/2,.004);
    for(let i=0;i<=panes;i++)part(new THREE.BoxGeometry(.05,h+.04,.07),frame,-W/2+pw*i,y0+h/2,.035);
    for(const y of[y0-.03,y1+.02])part(new THREE.BoxGeometry(W+.05,.06,.08),frame,0,y,.04);
    part(new THREE.BoxGeometry(W,.035,.05),frame,0,2.02,.03);grp.add(g)};
   curtain(-HX+.005,Math.PI/2,-HZ+.1,HZ-.1,9);curtain(HX-.005,-Math.PI/2,-HZ+.1,HZ-.1,9);
   // wall panels (pilasters) on the north and south walls, and a door frame around the entrance gap
   const pil=new THREE.MeshStandardMaterial({color:0xfafafa,roughness:.8});
   [-5.4,-3.1,-.6,1.9,4.4].map(v=>v*HX/7).forEach(x=>onWall(new THREE.BoxGeometry(.14,2.5,.04),pil,x,1.25,-HZ+.02));
   [-5.4,-3.4,.6,3,5.4].map(v=>v*HX/7).forEach(x=>onWall(new THREE.BoxGeometry(.14,2.5,.04),pil,x,1.25,HZ-.02));
   const jamb=new THREE.MeshStandardMaterial({color:0x5d6570,metalness:.35,roughness:.9,normalMap:alu.normal,roughnessMap:alu.rough});
   [-2.06,-1.04].forEach(x=>onWall(new THREE.BoxGeometry(.08,2.1,.1),jamb,x,1.05,HZ-.03));onWall(new THREE.BoxGeometry(1.1,.1,.1),jamb,-1.55,2.13,HZ-.03);
   onWall(new THREE.PlaneGeometry(.95,.28),new THREE.MeshBasicMaterial({map:signTex()}),-1.55,2.4,HZ-.045,Math.PI);
   // (the shrubs along the walls are garden objects since V15.10.5: see WALL_SHRUBS)
   // safety fence along both edges of the track, as on an indoor test track: round satin-aluminium posts about
   // every 0.6 m with domed caps and a round foot plate, a round top handrail and a thinner middle rail that follow
   // the track smoothly round every corner (tubes along a closed curve, not straight pieces)
   if(pointAt&&track){const T=track(),L=T.L,n=Math.max(12,Math.round(L/.6)),st=photo('metal','rail',[1,1]),H=.4,
    rm=new THREE.MeshStandardMaterial({color:0xdde1e5,metalness:.35,roughness:.7,roughnessMap:st.rough,normalMap:st.normal,envMapIntensity:1.1});   // light silver satin aluminium
    for(const side of[-1,1]){const P=[],geos=[];
     for(let i=0;i<n;i++){const c=pointAt(i/n*L,side*(T.hw+.05));P.push(new THREE.Vector3(c.x,0,c.z));
      const post=new THREE.CylinderGeometry(.018,.02,H,24);post.translate(c.x,H/2,c.z);geos.push(post);
      const cap=new THREE.SphereGeometry(.021,24,12,0,Math.PI*2,0,Math.PI/2);cap.translate(c.x,H,c.z);geos.push(cap);
      const foot=new THREE.CylinderGeometry(.04,.045,.008,32);foot.translate(c.x,.004,c.z);geos.push(foot)}
     for(const[y,r]of[[H-.025,.016],[.21,.011]]){const curve=new THREE.CatmullRomCurve3(P.map(p=>new THREE.Vector3(p.x,y,p.z)),true,'centripetal');
      geos.push(new THREE.TubeGeometry(curve,n*6,r,10,true))}
     const m=new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(geos),rm);geos.forEach(g=>g.dispose());m.userData.label='safety rail';grp.add(m);solids.push(m)}
    // road markings painted on the asphalt: yellow edge lines and white direction arrows (not on the features)
    const paint=c=>new THREE.MeshStandardMaterial({color:c,roughness:.65,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const strip=(s0,s1,d,w,y,geos)=>{const n=Math.max(2,Math.ceil((s1-s0)/.08)),pos=[],idx=[];
     for(let i=0;i<=n;i++){const c=pointAt(s0+(s1-s0)*i/n,d);for(const e of[-w/2,w/2])pos.push(c.x+c.nx*e,y,c.z+c.nz*e)}
     for(let i=0;i<n;i++){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
     const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
     if(g.attributes.normal.getY(0)<0)g.setIndex(idx.map((v,i)=>i%3===1?idx[i+1]:i%3===2?idx[i-1]:v));g.computeVertexNormals();geos.push(g)};
    const lines=[];for(const sd of[-1,1])strip(0,L,sd*(T.hw-.05),.045,.0024,lines);
    const busy=T.feats.map(f=>[f.s0-.3,f.s0+(f.len||((f.n||1)-1)*(f.gap||0)+(f.width||.14))+.3]),free=s=>s>1&&s<L-.5&&!busy.some(([a,b])=>s>a&&s<b);
    const arrows=[],arrowAt=[];for(let s=2;s<L;s+=2.4){if(!free(s))continue;arrowAt.push(s);for(const sd of[-1,1]){const g=[];   // a chevron: two short strokes meeting ahead
      const c=pointAt(s,0),tip={x:c.x+c.tx*.16,z:c.z+c.tz*.16},e={x:c.x+c.nx*sd*.16,z:c.z+c.nz*sd*.16},len=Math.hypot(tip.x-e.x,tip.z-e.z);
      const b=new THREE.BoxGeometry(len+.03,.0006,.05);b.rotateY(-Math.atan2(tip.z-e.z,tip.x-e.x));b.translate((tip.x+e.x)/2,.0024,(tip.z+e.z)/2);arrows.push(b)}}
    for(const[list,col,label]of[[lines,0xe2b10e,'yellow edge line'],[arrows,0xf2f2ee,'direction arrow']]){if(!list.length)continue;
     const m=new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(list),paint(col));list.forEach(g=>g.dispose());m.receiveShadow=true;m.userData.label=label;m.userData.noShadow=true;grp.add(m)}
    // white dashed centre line (V15.10.16): 30 cm dashes with 30 cm gaps, 4 cm wide, following every curve. It stops
    // at the height features, at loose or slippery surfaces (gravel, grass, tiles), at the start line and around each
    // direction arrow. Rebuilt when the gravel is kept or removed, so the road where the gravel was gets its dashes.
    const cmat=paint(0xf2f2ee);
    centreLine=()=>{if(centre){grp.remove(centre);centre.geometry.dispose();centre=null}
     const T2=track(),skip=[...T2.surfs.filter(f=>['gravel','grass','slip'].includes(f.type)).map(f=>[f.s0-.15,f.s0+(f.len||0)+.15]),...arrowAt.map(s=>[s-.3,s+.4])];
     const ok=(a,b)=>free(a)&&free(b)&&!busy.some(([p,q])=>b>p&&a<q)&&!skip.some(([p,q])=>b>p&&a<q),geos=[];
     for(let s=1.2;s+.3<L-.6;s+=.6)if(ok(s,s+.3))strip(s,s+.3,0,.04,.0026,geos);
     if(!geos.length)return;centre=new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(geos),cmat);geos.forEach(g=>g.dispose());
     centre.receiveShadow=true;centre.userData.label='centre line';centre.userData.noShadow=true;grp.add(centre)};
    centreLine()}
   // daylight: light from each glass wall, a warm fill, and a bright hall for reflections
   // Window light as two soft directional lights without shadows, falling in from each glass wall and a little
   // from above. (V15.10.3 used area lights: they cost several times more per pixel on every surface, and were the
   // main per-pixel cost of the hall. The bright windows still show in reflections through the hall's environment map.)
   const WL=2*HZ-.2;
   for(const[x,i]of[[-1,.55],[1,.42]]){const l=new THREE.DirectionalLight(0xfff4e2,i);l.position.set(x*HX,2.2,.6);l.target.position.set(-x*2,0,0);grp.add(l,l.target)}
   grp.add(new THREE.HemisphereLight(0xfff6ea,0xd9cbb3,.55));
   const es=new THREE.Scene(),room=(w,h,d,c,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:c,side:THREE.BackSide}));m.position.set(x,y,z);es.add(m)};
   room(2*HX,2.6,2*HZ,0xe9e7e2,0,1.3,0);
   for(const sx of[-1,1]){const p=new THREE.Mesh(new THREE.PlaneGeometry(WL,2.3),new THREE.MeshBasicMaterial({color:new THREE.Color(3,3,2.85),side:THREE.DoubleSide}));p.position.set(sx*(HX-.05),1.27,0);p.rotation.y=Math.PI/2;es.add(p)}
   const fl2=new THREE.Mesh(new THREE.PlaneGeometry(2*HX,2*HZ),new THREE.MeshBasicMaterial({color:0xcfc4b2}));fl2.rotation.x=-Math.PI/2;fl2.position.y=.01;es.add(fl2);
   hallEnv=new THREE.PMREMGenerator(renderer).fromScene(es,.02).texture;
   grp.traverse(o=>{if(o.isMesh){o.castShadow=o!==fl&&!decor.includes(o)&&!o.userData.noShadow;o.receiveShadow=true}});
  }
  let hallEnv=null,prevEnv=null,centre=null,centreLine=()=>{};
  // decorations fade with the wall they hang on
  function wallOf(m){m.getWorldPosition(V);let best=null,bd=1e9;for(const w of walls){const d=box.setFromObject(w).distanceToPoint(V);if(d<bd){bd=d;best=w}}return best}
  const V=new THREE.Vector3(),box=new THREE.Box3();let pairs=[];
  // read at draw time, so a camera pass that makes the walls solid (the robot camera feed, captures, depth) gets
  // solid windows too, in the same frame
  const follow=(m,w)=>{m.onBeforeRender=()=>{const o=w.material.opacity;m.material.opacity=Math.min(1,o/.97);m.material.depthWrite=o>.9}};
  function fade(){if(!on)return;
   // keep the hall's reflections even if the Visuals tab loads or changes its own environment later
   if(hallEnv&&scene.environment!==hallEnv){prevEnv=scene.environment;scene.environment=hallEnv}
   requestAnimationFrame(fade)}
  return{markings(){centreLine()},show(v){if(v===on)return;on=v;
   if(v){if(!made)make();scene.add(grp);solids.forEach(m=>obstacles.includes(m)||obstacles.push(m));
    walls=obstacles.filter(m=>m.userData.roomWall||m.geometry?.parameters?.height===2.5);   // (roomWall: the wall's own size, kept when the visual upgrade replaces its geometry)wallCols=walls.map(w=>w.material.color.getHex());walls.forEach(w=>w.material.color.setHex(0xeceef0));
    // painted plaster relief on the walls (removed again with the hall)
    const wp=photo('plaster','wall',[5,1.25]);wallNorms=walls.map(w=>[w.material.normalMap,w.material.normalScale.clone()]);walls.forEach(w=>{w.material.normalMap=wp.normal;w.material.normalScale.set(.5,.5);w.material.needsUpdate=true});
    // the walls move out to the hall's size, with their skirting, crown and band (boxes at the wall's own x, z):
    // an end of a wall that met a corner goes to the new corner, an end at the door gap stays; the door follows
    moved=[];const keep=o=>moved.push([o,o.position.clone(),o.scale.clone()]);
    for(const w of walls){const p=w.userData.roomWall||w.geometry.parameters,X=w.position.x,Z=w.position.z;
     const parts=[w,...scene.children.filter(o=>o!==w&&o.isMesh&&(o.userData.wallPart||o.geometry.type==='BoxGeometry')&&Math.abs(o.position.x-X)<1e-6&&Math.abs(o.position.z-Z)<1e-6)];
     let nx=0,nz=0,sx=1,sz=1;
     if(p.width>p.depth){const a=X-p.width/2,b=X+p.width/2,na=a<-4?-HX-.2:a,nb=b>4?HX+.2:b;sx=(nb-na)/p.width;nx=(na+nb)/2;nz=Math.sign(Z)*(HZ+.1)}
     else{nx=Math.sign(X)*(HX+.1);sz=(2*HZ+.2)/p.depth}
     parts.forEach(o=>{keep(o);o.position.x=nx;o.position.z=nz;o.scale.x*=sx;o.scale.z*=sz})}
    if(door){const d=door();keep(d);d.position.z=HZ}
    // the room's tray trolley stood at x 4.72, on this circuit's east side: it is parked by the east wall instead,
    // between the wall shrubs (its colliders follow it; it goes back for the other tracks)
    if(cart){const c=cart();keep(c);c.position.set(HX-1.15,0,.1)}
    scene.updateMatrixWorld();pairs=decor.map(m=>[m,wallOf(m)]).filter(p=>p[1]);pairs.forEach(([m,w])=>follow(m,w));
    // hide the teal wall band and the EXIT sign while the hall is shown
    hidden=scene.children.filter(o=>o.isMesh&&(o.userData.wallBand||o.userData.roomSign==='EXIT'||(o.geometry.parameters?.height===1&&Math.abs(o.position.y-.5)<1e-6&&o.material.color?.getHex()===0x3f7d6e)||
     (o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===1&&Math.abs(o.geometry.parameters.height-.28)<1e-6)));
    // the room's own potted plants are hidden, and not solid, while the hall is shown: shrubs stand in their
    // places, and the one at (1.95, -2.75) stands on this track's far straight
    const roomPots=scene.children.filter(o=>o.isGroup&&o.userData.label==='potted plant');
    // furniture that is not in a bright hall like this (cabinets, bookshelf, gravel pile, the track sign) is hidden too
    const extra=scene.children.filter(o=>(o.isGroup&&['wooden cabinet','low cabinet','bookshelf'].includes(o.userData.label))||
     (o.isInstancedMesh&&o.geometry.type==='DodecahedronGeometry'&&o.count===220)||
     (o.isMesh&&(o.userData.roomSign==='ROBOT TEST TRACK'||(o.geometry.type==='PlaneGeometry'&&Math.abs(o.geometry.parameters?.width-3.2)<1e-6&&Math.abs(o.geometry.parameters?.height-.5)<1e-6)))||
     o.type==='GridHelper'||   // the room's floor grid covers only the old 10 x 6 m floor
     (o.isMesh&&o.userData.fixture));   // the room's ceiling light panels: seen from above they lay like walls along this track's edges
    hidden.push(...roomPots,...extra);parked=[];[...roomPots,...extra].forEach(g=>g.traverse(m=>{const i=obstacles.indexOf(m);if(i>=0){obstacles.splice(i,1);parked.push(m)}}));
    // V15.10.22: the room's furniture (plants, cabinets, bookshelf) leaves the scene, not only the view. Hidden but
    // still in the scene, it stayed solid: the room physics kept its bodies, and the furniture upgrade at start-up
    // gave the plants new meshes that the ToF sensors saw. The route driver stopped for an invisible plant on the
    // road at the south-west corner, and an invisible low cabinet overlapped the road edge.
    detached=[...roomPots,...extra].filter(o=>o.isGroup&&o.parent===scene);detached.forEach(o=>scene.remove(o));
    hidden.forEach(o=>o.visible=false);prevEnv=scene.environment;scene.environment=hallEnv;fade()}
   else{scene.remove(grp);solids.forEach(m=>{const i=obstacles.indexOf(m);if(i>=0)obstacles.splice(i,1)});walls.forEach((w,i)=>{w.material.color.setHex(wallCols[i]);const[nm,ns]=wallNorms[i]||[null,null];w.material.normalMap=nm;if(ns)w.material.normalScale.copy(ns);w.material.needsUpdate=true});
    moved.forEach(([o,p,s])=>{o.position.copy(p);o.scale.copy(s)});moved=[];
    detached.forEach(o=>scene.add(o));detached=[];
    hidden.forEach(o=>o.visible=true);hidden=[];parked.forEach(m=>{if(!obstacles.includes(m))obstacles.push(m)});parked=[];if(scene.environment===hallEnv)scene.environment=prevEnv}}}})();

 // ----- selection outline (main view only: layer 1 is not seen by the robot camera) -----
 const outline=new THREE.Box3Helper(new THREE.Box3(),0xfacc15);outline.layers.set(1);outline.visible=false;scene.add(outline);
 let selected=null;
 function refreshOutline(){if(!selected||!shown){outline.visible=false;return}selected.group.updateMatrixWorld(true);outline.box.setFromObject(selected.group);outline.visible=true}

 // ----- panel -----
 const panel=document.createElement('div');panel.id='gardenPanel';panel.className='gdn-panel';panel.hidden=true;
 panel.innerHTML='<div class="gdn-head"><b></b><button type="button" class="gdn-x" title="Close (Esc)">×</button></div><div class="gdn-body"></div>';
 document.body.appendChild(panel);
 const pTitle=panel.querySelector('.gdn-head b'),pBody=panel.querySelector('.gdn-body');
 panel.querySelector('.gdn-x').onclick=()=>closePanel();
 ['pointerdown','pointerup','wheel','keydown'].forEach(ev=>panel.addEventListener(ev,e=>e.stopPropagation()));
 function closePanel(){panel.hidden=true;selected=null;refreshOutline();objectsChanged()}
 function openPanel(b){const keep=selected===b?pBody.scrollTop:0;selected=b;const S=SCHEMA[b.type];pTitle.textContent=b.name;pBody.innerHTML='';
  pBody.appendChild(posSection(b));
  S.rows.forEach(row=>{if(row.show&&!row.show(b.state))return;   // rows that do not apply to the chosen plant are hidden
   const sec=document.createElement('div');sec.className='gdn-sec';const lab=document.createElement('label');sec.appendChild(lab);
   const label=typeof row.label==='function'?row.label(b.state):row.label;
   if(row.opts){lab.textContent=label;const rw=document.createElement('div');rw.className='gdn-row gdn-opts';
    Object.entries(row.opts).forEach(([key,text])=>{const o=document.createElement('button');o.type='button';o.className='gdn-btn gdn-opt'+(b.state[row.k]===key?' on':'');o.textContent=text;
     o.onclick=()=>{rw.querySelectorAll('.gdn-opt').forEach(x=>x.classList.remove('on'));o.classList.add('on');change(b,row.k,key)};rw.appendChild(o)});
    sec.appendChild(rw)}
   else if(row.sw){lab.textContent=label;const rw=document.createElement('div');rw.className='gdn-row';
    Object.entries(row.sw).forEach(([key,p])=>{const s=document.createElement('button');s.type='button';s.className='gdn-sw'+(b.state[row.k]===key?' on':'');s.style.background=p.sw;s.title=key;
     s.onclick=()=>{rw.querySelectorAll('.gdn-sw').forEach(x=>x.classList.remove('on'));s.classList.add('on');change(b,row.k,key)};rw.appendChild(s)});
    sec.appendChild(rw)}
   else{const val=document.createElement('b');lab.append(label+' ',val);const inp=document.createElement('input');inp.type='range';inp.min=row.min;inp.max=row.max;inp.value=b.state[row.k];
    const showV=()=>val.textContent=inp.value+row.unit;showV();inp.oninput=()=>{showV();change(b,row.k,+inp.value)};sec.appendChild(inp);
    // quick steps (rotation: 15° either way; size: 10 % either way) and back to the default
    if(row.steps){const rw=document.createElement('div'),span=row.max-row.min+1;rw.className='gdn-row';
     for(const[t,step]of row.steps){const bt=document.createElement('button');bt.type='button';bt.className='gdn-btn';bt.textContent=t;
      bt.onclick=()=>{let v=step===null?S.defaults[row.k]:+inp.value+step;v=row.wrap?((v-row.min)%span+span)%span+row.min:Math.min(row.max,Math.max(row.min,v));
       inp.value=v;showV();change(b,row.k,v)};rw.appendChild(bt)}
     sec.appendChild(rw)}}
   pBody.appendChild(sec)});
  const q=document.createElement('div');q.className='gdn-sec';
  q.innerHTML='<label>Texture quality <small>(all garden objects)</small></label><div class="gdn-row gdn-q">'+[[4096,'4K'],[2048,'2K'],[1024,'1K']].map(([v,t])=>`<button type="button" class="gdn-btn${Q===v?' on':''}" data-q="${v}"${v>baker.MAX?' disabled':''}>${t}</button>`).join('')+'</div>';
  q.querySelectorAll('[data-q]').forEach(btn=>btn.onclick=()=>setQuality(+btn.dataset.q));pBody.appendChild(q);
  const act=document.createElement('div');act.className='gdn-row';act.innerHTML='<button type="button" class="gdn-btn">↺ Reset this object</button>';
  act.firstChild.onclick=()=>{b.state={...S.defaults,...(b.defaults||{})};b.group.rotation.y=b.ry+(b.state.rot||0)*Math.PI/180;b.group.scale.setScalar((b.state.scale||100)/100);applyLooks(b);BUILD[b.type](b);sweep();save();openPanel(b)};pBody.appendChild(act);
  // place it elsewhere, copy it, or remove it (also in the Objects tab)
  const manage=document.createElement('div');manage.className='gdn-row';manage.style.marginTop='6px';
  manage.innerHTML='<button type="button" class="gdn-btn">✥ Move</button><button type="button" class="gdn-btn">⧉ Copy</button><button type="button" class="gdn-btn">🗑 Delete</button>';
  const[mv,cp,del]=manage.children;mv.onclick=()=>startPlacing({move:b});
  cp.onclick=()=>addObject(b.type,Math.max(-PX,Math.min(PX,b.x+.6)),Math.max(-PZ,Math.min(PZ,b.z+.6)),b);del.onclick=()=>removeObject(b);pBody.appendChild(manage);
  panel.hidden=false;pBody.scrollTop=keep;refreshOutline();objectsChanged()}
 // a change: colours and finish update the materials; sizes and foliage rebuild the object
 const LOOK=new Set(['wood','varnish','gloss','frame','pot','weather','grain','metal','emboss']);
 function change(b,k,v){b.state[k]=v;save();
  if(k==='varnish'){applyVarnish(b);if(b.metal)applyLooks(b)}
  else if(k==='box'){applyLooks(b);BUILD[b.type](b)}   // new material and new geometry (slats or shell)
  else if(k==='rot')b.group.rotation.y=b.ry+v*Math.PI/180;   // turns in place: solid parts, sensors and contacts follow
  else if(k==='scale')b.group.scale.setScalar(v/100);         // grows or shrinks about its base; colliders follow the new size
  else if(LOOK.has(k)){applyLooks(b);sweep()}
  else{if(k==='leaf'&&b.stemMat)b.stemMat.color.copy(lin(LEAF[v].stem));if(k==='flower'&&FLOWER[v].c&&b.flowerMat)b.flowerMat.color.copy(lin(FLOWER[v].c));BUILD[b.type](b)}
  // the plant and flower choices change which rows apply, so the panel is redrawn
  if(SCHEMA[b.type].rows.some(r=>r.k===k&&r.redraw))openPanel(b);
  refreshOutline()}
 function setQuality(q){q=Math.min(q,baker.MAX);if(q===Q)return;Q=q;try{localStorage.setItem(QKEY,String(q))}catch(e){}
  for(const t of cache.values())t.dispose();cache.clear();OBJ.forEach(applyLooks);applyPlantTex();sweep();
  if(selected)openPanel(selected);toast('Garden textures: '+(q>=4096?'4K':q>=2048?'2K':'1K'))}

 // ----- taps: a click or touch on the canvas that does not move (orbit drags move) -----
 // Registered after paint, lighting, people and task pickers: those stop the event first when they use it.
 const rc=new THREE.Raycaster(),ndc=new THREE.Vector2(),down=new Map();
 const busy=()=>document.body.classList.contains('picking')||document.body.classList.contains('depth-measuring');
 function hitObject(e){const r=cv.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);rc.setFromCamera(ndc,cam);
  // other solid objects in front block the tap; see-through (faded) walls do not
  const seen=m=>{for(let o=m;o;o=o.parent)if(!o.visible)return false;const mt=m.material;return!(mt&&!Array.isArray(mt)&&mt.transparent&&mt.opacity<.7)};
  const mine=[...meshOwner.keys()].filter(m=>m.visible),h=rc.intersectObjects(mine.concat(obstacles.filter(m=>!meshOwner.has(m)&&seen(m))),false)[0];
  return h&&meshOwner.get(h.object)||null}
 addEventListener('pointerdown',e=>{if(e.target===cv&&e.button===0)down.set(e.pointerId,{x:e.clientX,y:e.clientY,ev:e})},true);
 addEventListener('pointerup',e=>{const d=down.get(e.pointerId);down.delete(e.pointerId);
  // placing or moving an object: a click (not a drag) on the floor puts it there; Shift keeps placing more
  if(placing&&d&&e.target===cv&&e.button===0&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=6){const p=floorAt(e);
   if(p){const x=Math.max(-PX,Math.min(PX,p.x)),z=Math.max(-PZ,Math.min(PZ,p.z));if(placing.move)moveObject(placing.move,x,z);else addObject(placing.type,x,z);if(!e.shiftKey||placing?.move)stopPlacing()}
   e.stopImmediatePropagation();return}
  if(!d||!shown||!built||e.target!==cv||e.button!==0||d.ev.defaultPrevented||busy()||Math.hypot(e.clientX-d.x,e.clientY-d.y)>6)return;
  const b=hitObject(e);if(b){openPanel(b);e.stopImmediatePropagation()}},true);
 addEventListener('pointercancel',e=>down.delete(e.pointerId),true);
 // hover: a pointer cursor over an object (the ray test runs at most every 80 ms; the result is reused in between)
 let hoverAt=0,hovering=false;cv.addEventListener('pointermove',e=>{
  if(placing){const p=floorAt(e);ring.visible=!!p;if(p)ring.position.set(Math.max(-PX,Math.min(PX,p.x)),.012,Math.max(-PZ,Math.min(PZ,p.z)));cv.style.cursor='crosshair';return}   // where it will stand
  if(!shown||!built||e.buttons){hovering=false;return}
  if(performance.now()-hoverAt>80){hoverAt=performance.now();hovering=!!hitObject(e)}if(hovering)cv.style.cursor='pointer'});
 addEventListener('keydown',e=>{if(e.key!=='Escape'||/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||''))return;if(placing)stopPlacing();else if(!panel.hidden)closePanel()});

 // ===================== the Objects tab: add, move, copy and delete garden objects =====================
 const TITLE=t=>SCHEMA[t].title;
 function nextName(type){const base=TITLE(type);let n=1;while(OBJ.some(o=>o.name===base+' '+n))n++;return base+' '+n}
 function addObject(type,x,z,from=null){
  if(OBJ.length>=MAX_OBJECTS){toast('At most '+MAX_OBJECTS+' garden objects');return null}
  const b=makeObject({id:type+'-'+Date.now().toString(36)+'-'+((Math.random()*1e4)|0),type,name:nextName(type),x,z,ry:from?from.ry:0,
   state:from?{...from.state}:{},defaults:from?from.defaults:undefined});
  if(built){applyLooks(b);BUILD[b.type](b);applyPlantTex();sweep()}   // applyPlantTex: its own stem and flower materials get their textures
  save();openPanel(b);return b}
 function removeObject(b,quiet){if(selected===b)closePanel();clearGroup(b.group);setSolids(b,[]);root.remove(b.group);
  [...b.wood.side,b.wood.end,b.stemMat,b.flowerMat,b.petalMat,b.budMat,b.metal,b.board,b.soil,b.liner,b.pot,b.plank,b.frameMat,b.sideMetal,b.slabTop,b.bark,b.mesh,...(b.cb?[...b.cb.seat,b.cb.frame,b.cb.steel]:[]),...(b.mb?[...b.mb.seat,b.mb.leg,b.mb.cap,b.mb.steel,b.mb.frame,b.mb.groove]:[])].forEach(m=>m&&m.dispose());
  (b.texs||[]).forEach(t=>t.dispose());
  if(b.leafGeo){SHARED.delete(b.leafGeo);b.leafGeo.dispose()}
  OBJ.splice(OBJ.indexOf(b),1);if(!quiet){sweep();save()}}
 function moveObject(b,x,z){b.x=x;b.z=z;b.group.position.set(x,0,z);save();refreshOutline()}
 // Position (top of an object's panel): X (west → east) and Y (north → south, across the floor; not height) in
 // metres, the same numbers as in the Objects list, plus arrows that nudge it by the chosen step. The arrows follow
 // the view: ▲ moves it away from you on the screen and ▶ to the right, snapped to the nearest room axis.
 let nudgeStep=.05;
 function posSection(b){const sec=document.createElement('div');sec.className='gdn-sec gdn-pos';
  sec.innerHTML='<label>Position <small>X west→east · Y north→south (m)</small></label>'+
   '<div class="gdn-row gdn-xy"><span>X</span><input type="number" step="0.01" data-ax="x"><span>Y</span><input type="number" step="0.01" data-ax="z"></div>'+
   '<div class="gdn-row gdn-pad"><button type="button" class="gdn-btn" data-n="up" title="Away from you">▲</button><button type="button" class="gdn-btn" data-n="left" title="Left">◀</button>'+
   '<button type="button" class="gdn-btn" data-n="right" title="Right">▶</button><button type="button" class="gdn-btn" data-n="down" title="Towards you">▼</button>'+
   '<span class="gdn-steps">'+[[.01,'1 cm'],[.05,'5 cm'],[.25,'25 cm']].map(([v,t])=>`<button type="button" class="gdn-btn gdn-opt${nudgeStep===v?' on':''}" data-step="${v}">${t}</button>`).join('')+'</span></div>';
  const ix=sec.querySelector('[data-ax="x"]'),iz=sec.querySelector('[data-ax="z"]'),show=()=>{ix.value=b.x.toFixed(2);iz.value=b.z.toFixed(2)};show();
  const go=(x,z)=>{moveObject(b,Math.max(-PX,Math.min(PX,Math.round(x*100)/100)),Math.max(-PZ,Math.min(PZ,Math.round(z*100)/100)));show()};
  for(const inp of[ix,iz])inp.onchange=()=>{const v=+inp.value;if(Number.isFinite(v))go(inp===ix?v:b.x,inp===iz?v:b.z);else show()};
  sec.querySelectorAll('[data-step]').forEach(bt=>bt.onclick=()=>{nudgeStep=+bt.dataset.step;sec.querySelectorAll('[data-step]').forEach(x=>x.classList.toggle('on',x===bt))});
  sec.querySelectorAll('[data-n]').forEach(bt=>bt.onclick=()=>{
   // "up the screen" on the floor: the camera's forward plus its up direction (in the straight-down top view the
   // forward points into the floor and the up gives the screen's top), snapped to the nearest room axis
   const f=new THREE.Vector3();cam.getWorldDirection(f);f.add(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,1));f.y=0;if(f.lengthSq()<1e-6)f.set(0,0,-1);f.normalize();
   const fw=Math.abs(f.x)>Math.abs(f.z)?[Math.sign(f.x),0]:[0,Math.sign(f.z)],rt=[-fw[1],fw[0]];   // right = forward turned clockwise seen from above
   const d={up:fw,down:[-fw[0],-fw[1]],right:rt,left:[-rt[0],-rt[1]]}[bt.dataset.n];go(b.x+d[0]*nudgeStep,b.z+d[1]*nudgeStep)});
  return sec}
 function restoreDefaults(){[...OBJ].forEach(b=>removeObject(b,true));
  defaultLayout().forEach(L=>{const b=makeObject(L);if(built){applyLooks(b);BUILD[b.type](b)}});if(built){applyPlantTex();sweep()}save();toast('Default garden layout restored')}

 // placement: a ring (main view only) follows the pointer on the floor; 'picking' keeps bulbs and paint from taking the click
 let placing=null;   // {type} to add, or {move:object}
 const ring=new THREE.Mesh(new THREE.RingGeometry(.3,.4,48),new THREE.MeshBasicMaterial({color:0x22d3ee,transparent:true,opacity:.85,depthTest:false}));
 ring.rotation.x=-Math.PI/2;ring.layers.set(1);ring.renderOrder=999;ring.visible=false;scene.add(ring);
 const FLOOR=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 function floorAt(e){const r=cv.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);rc.setFromCamera(ndc,cam);return rc.ray.intersectPlane(FLOOR,new THREE.Vector3())}
 function startPlacing(p){if(!shown||!built){toast('Choose the Garden track first');return}placing=p;document.body.classList.add('picking');ring.visible=false;
  toast(p.move?'Click the floor where '+p.move.name+' should stand (Esc cancels)':'Click the floor to place the '+TITLE(p.type).toLowerCase()+' · Shift-click for more · Esc cancels');objectsChanged()}
 function stopPlacing(){if(!placing)return;placing=null;document.body.classList.remove('picking');ring.visible=false;cv.style.cursor='default';objectsChanged()}

 // the tab: a catalogue to add from, and the list of objects on the track
 const tabs=document.querySelector('#side .tabs'),side=document.getElementById('side');let pane=null;
 if(tabs&&side){const tb=document.createElement('button');tb.type='button';tb.dataset.t='objects';tb.textContent='Objects';tb.title='Add, move and remove garden objects';tabs.appendChild(tb);
  pane=document.createElement('section');pane.id='t-objects';pane.className='pane';
  pane.innerHTML='<div class="card"><h3>Add objects <small>garden track</small></h3><p class="mut gdn-note"></p><div class="gdn-cat">'+
   CATALOG.map(c=>`<button type="button" class="gdn-cat-item" data-add="${c.type}"><i>${c.icon}</i><b>${c.text}</b><small>${c.hint}</small></button>`).join('')+
   '</div><p class="mut">Pick an object, then click the floor where it should stand. Hold <b>Shift</b> to place several. Dragging still turns the view; <b>Esc</b> cancels. Tap a placed object to customise, rotate or resize it.</p></div>'+
   roadCard()+
   '<div class="card"><h3>On the track <span class="chip gdn-count">0</span></h3><div class="gdn-list"></div><div class="gdn-row" style="margin-top:8px"><button type="button" class="gdn-btn gdn-restore">↺ Restore default layout</button></div></div>';
  side.appendChild(pane);
  pane.querySelectorAll('[data-add]').forEach(btn=>btn.onclick=()=>{if(placing?.type===btn.dataset.add)stopPlacing();else startPlacing({type:btn.dataset.add})});
  pane.querySelectorAll('[data-road]').forEach(btn=>btn.onclick=()=>road.set(btn.dataset.road));
  pane.querySelectorAll('[data-gravel]').forEach(btn=>btn.onclick=()=>gravel.set(btn.dataset.gravel==='on'));
  if(gravel){gravel.watch(markRoad);gravel.watch(()=>hall.markings())}   // the centre line runs on where the gravel was
  pane.querySelector('.gdn-restore').onclick=()=>{if(confirm('Remove every garden object and put back the default layout (arch, planters, benches, obstacle box and the wall shrubs)?'))restoreDefaults()};}
 // road surface of the track: a button with a picture of each surface, grouped as asphalt, concrete, stone, earth
 function roadCard(){if(!road)return'';const dir=new URL('visual/materials/',document.baseURI).href,groups=[...new Set(road.list.map(r=>r.group))];
  const thumb=r=>r.dir?`background-image:url('${dir}${r.dir}/color.jpg')`:r.slab?`background-image:url('${dir}concrete/color.jpg');filter:brightness(${r.slab.shade})`:'background:#4a4f57';
  return'<div class="card"><h3>Road surface <small>this track</small></h3>'+groups.map(g=>`<p class="mut gdn-rg">${g||'Standard'}</p><div class="gdn-roads">`+
   road.list.filter(r=>r.group===g).map(r=>`<button type="button" class="gdn-road-item" data-road="${r.id}" title="${r.label}"><i style="${thumb(r)}"></i><span>${r.label}</span></button>`).join('')+'</div>').join('')+
   '<p class="mut">The look of the road only: heights, contacts and friction stay the same. Also in Build → Track.</p>'+
   // the gravel patch (s 6.85-8.05 m, along the top straight after the ramp bridge): keep it, or make it plain road
   (gravel?'<p class="mut gdn-rg">Gravel patch</p><div class="gdn-row"><button type="button" class="gdn-btn gdn-opt" data-gravel="on">🪨 Keep gravel</button><button type="button" class="gdn-btn gdn-opt" data-gravel="off">✖ Remove gravel</button></div>'+
    '<p class="mut">Removed, that stretch is plain road: flat, full grip, no loose stones. Also in Build → Track.</p>':'')+'</div>'}
 function markRoad(){if(!pane||!road)return;const id=road.get();pane.querySelectorAll('[data-road]').forEach(b=>{b.classList.toggle('on',b.dataset.road===id);b.disabled=!shown});
  if(gravel){const on=gravel.get();pane.querySelectorAll('[data-gravel]').forEach(b=>{b.classList.toggle('on',(b.dataset.gravel==='on')===on);b.disabled=!shown||!gravel.has()})}}
 function objectsChanged(){if(!pane)return;
  const note=pane.querySelector('.gdn-note');note.innerHTML=shown?'':'These objects belong to the <b>Garden track</b>. <button type="button" class="gdn-btn gdn-go">Switch to the Garden track</button>';
  const go=note.querySelector('.gdn-go');if(go)go.onclick=()=>{const s=document.getElementById('trkTop');if(s){s.value='garden';s.dispatchEvent(new Event('change'))}};
  pane.querySelectorAll('[data-add]').forEach(btn=>{btn.disabled=!shown||OBJ.length>=MAX_OBJECTS;btn.classList.toggle('on',placing?.type===btn.dataset.add)});
  pane.querySelector('.gdn-count').textContent=OBJ.length+' / '+MAX_OBJECTS;markRoad();
  const list=pane.querySelector('.gdn-list');list.innerHTML='';
  if(!OBJ.length)list.innerHTML='<p class="mut">No objects. Add some above.</p>';
  for(const b of OBJ){const row=document.createElement('div');row.className='gdn-item'+(selected===b?' on':'');
   const icon=(CATALOG.find(c=>c.type===b.type)||{}).icon||'';
   row.innerHTML=`<button type="button" class="gdn-name" title="Customise">${icon} ${b.name}<small>${(Math.round(b.x*10)/10||0).toFixed(1)}, ${(Math.round(b.z*10)/10||0).toFixed(1)} m</small></button>`+
    '<button type="button" class="gdn-mini" data-a="move" title="Move: click the floor">✥</button><button type="button" class="gdn-mini" data-a="copy" title="Copy next to it">⧉</button><button type="button" class="gdn-mini" data-a="del" title="Delete">🗑</button>';
   row.querySelector('.gdn-name').onclick=()=>{if(shown&&built)openPanel(b)};
   row.querySelector('[data-a="move"]').disabled=row.querySelector('[data-a="copy"]').disabled=!shown;
   row.querySelector('[data-a="move"]').onclick=()=>startPlacing({move:b});
   row.querySelector('[data-a="copy"]').onclick=()=>addObject(b.type,Math.max(-PX,Math.min(PX,b.x+.6)),Math.max(-PZ,Math.min(PZ,b.z+.6)),b);
   row.querySelector('[data-a="del"]').onclick=()=>removeObject(b);
   list.appendChild(row)}}
 objectsChanged();

 return{show,roadChanged:markRoad,objects:OBJ,open:id=>{const b=OBJ.find(o=>o.id===id);if(b&&built)openPanel(b)},close:closePanel,get quality(){return Q},setQuality,isBuilt:()=>built}}
