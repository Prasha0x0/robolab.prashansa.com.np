import {chapterStarts} from './src/scene/timeline.mjs';
const domain='robolab.prashansa.com.np';
const repo='https://github.com/Prasha0x0/robolab.prashansa.com.np';
/** @type {[string,string,string,string,string,string][]} */
const cues=[
  ['track','The circuit','Reading','the room.','Drive a robot in your browser without an account. Record its camera and sensors as a dataset.','A rim of light picks out the wheels. The painted stripe continues past the rover and into the north straight.'],
  ['wake','Power on','Reading','the room.','A lamp comes on. Above the wheels, a camera faces down the stripe.','The four tyres share a skid-steer chassis. Different wheel speeds on each side turn it.'],
  ['fans','Time of flight','Within','reach.','Nine rays leave each sensor. The first surface they meet sets the geometric range.','Four fans spread across the track. A dot marks a hit. The front label gives the shortest distance across that fan.'],
  ['depth','Camera depth','Light into','distance.','I lift the view over the rails. The amber face of the crate gives way to blue across the far floor.','A second view of the model reveals the crate top and the floor behind it. Each point keeps its place on the track. Colour measures forward depth from the original lens.'],
  ['row','From the recording','A single','row.','The camera saves a picture. Four range readings travel with it into the same row.','The modelled depth study folds away. The onboard image, range channels and depth outline share a capture ID. The four ranges are shown to the nearest millimetre.'],
  ['log','The log','The drive,','in rows.','Each capture takes its place in the log. The next two rows follow the rover along the track.','Each row links the moving rover’s position to the view from its camera. The camera rises back over the circuit.']
];
const chapters=cues.map(([id,label,first,last,detail,reading],i)=>({id,start:chapterStarts[i],label,first,last,title:first+' '+last,detail,reading}));
export const routes=['/','/lab/','/paper/','/about/'];
export default {
  domain,worker:'robolab',slug:'robolab',name:'RoboLab',description:'Drive a simulated rover and follow a camera frame and four range readings into its recording.',author:'Prashansa Tuladhar',repo,licence:'MIT',
  links:{portfolio:'https://prashansa.com.np',hub:'https://wia.prashansa.com.np',repo,data:'/data/sample.zip'},
  palette:{light:{paper:'#f3f0e7',ink:'#122332',muted:'#465762',line:'#8d989a'},dark:{paper:'#0d1e2e',ink:'#f4f2e7',muted:'#bccbd1',line:'#738492'}},
  accent:{light:'#785209',dark:'#ffda69'},classes:['#f8cf58','#8ab3cf'],
  fonts:{display:'Newsreader, Georgia, serif',body:'Manrope, system-ui, sans-serif'},
  pages:{story:true,lab:true,paper:true,about:true},
  film:{duration:26,chapters,snapshots:[0,7.5,12.85,18.8,22.1,23.95],poster:{wide:0,tall:0,og:12.85,card:12.85},loop:{start:7.6,length:7}}
};
