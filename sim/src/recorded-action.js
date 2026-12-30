// These labels describe the recorded motion. Range-based safety advice is
// a separate answer and cannot establish which action the robot took.
export function recordedAction(mode,speed,yawRate,blocker){
  const moving=Math.abs(speed)>=.03, turning=Math.abs(yawRate)>=3;
  if(mode==='OBSTACLE_STOP'){
    const reason=blocker?'the '+blocker:'an obstacle';
    return (moving||turning?'braking for ':'stopped for ')+reason;
  }
  if(!moving&&!turning)return mode==='PAUSED'?'paused':'standing still';
  const onPath=mode==='TURNING'||mode==='CRUISING';
  const direction=yawRate>0?'left':'right';
  if(!moving)return 'turning '+direction+' in place';
  if(speed<0)return turning?'reversing and turning '+direction:'reversing';
  if(turning)return 'turning '+direction+(onPath?' along the path':' while driving forward');
  return onPath?'following the path':'driving forward';
}

export function captionObjects(scene){
  const entries=[],people=new Set();
  function visit(object,person){
    if(!object.visible)return;
    if(!person&&object.userData.human)person=object;
    const label=object.userData.label;
    if(label&&(!person||!people.has(person))){
      entries.push({object,isPerson:!!person||label==='lunch server'});
      if(person)people.add(person);
    }
    for(const child of object.children)visit(child,person);
  }
  visit(scene,null);
  return entries;
}
