// All ways of selecting a view use the same transition, including depth tools
// which activate Bot cam by clicking its dock button.
export function initRoomViews(apply){
  const buttons={orbit:'bIso',top:'bTop',follow:'bFollow',chase:'bChase',bot:'bCam'};
  const keys={Digit1:'orbit',Digit2:'top',Digit3:'follow',KeyG:'chase',KeyB:'bot'};
  let active='orbit',previous='orbit';
  function select(view){
    if(view==='bot' && active!=='bot')previous=active;
    active=view;
    for(const [name,id] of Object.entries(buttons)){
      const button=document.getElementById(id);
      button.classList.toggle('on',view===name);
      button.setAttribute('aria-pressed',String(view===name));
    }
    document.body.classList.toggle('botview',view==='bot');
    apply(view);
  }
  function activate(view){
    if(view===active && view==='bot')select(previous);
    else if(view===active && (view==='follow'||view==='chase'))select('orbit');
    else select(view);
  }
  for(const [name,id] of Object.entries(buttons))document.getElementById(id).onclick=()=>activate(name);
  addEventListener('keydown',event=>{
    if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.target?.isContentEditable||/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;
    if(keys[event.code]){event.preventDefault();activate(keys[event.code])}
  });
  return {select};
}
