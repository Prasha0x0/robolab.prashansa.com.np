import {ease} from '../scene/timeline.mjs';
export function filmLabels(art:HTMLElement){
  const get=(name:string)=>art.querySelector<HTMLElement>(name)!;
  const measure=get('.measure'),value=get('.measure b'),legend=get('.depth-key');
  const reveal=get('.reveal'),capture=get('.capture'),ledger=get('.ledger');
  const rows=[...ledger.querySelectorAll<HTMLTableRowElement>('tbody tr')];
  return function onFrame(f:{t:number;table:number;return:number},hit:{front:number}) {
    measure.hidden=f.t<10 || f.t>=14.1;
    const range=(hit.front/1000).toFixed(3)+' m';
    if(!measure.hidden && value.textContent!==range)value.textContent=range;
    legend.hidden=f.t<15.8 || f.t>=19.25;
    reveal.hidden=f.t<19.35 || f.t>=25.4;
    reveal.style.opacity=String(1-f.return);
    capture.hidden=f.t>20.65;
    capture.style.opacity=String(ease(f.t,19.35,19.7)*(1-ease(f.t,20.1,20.65)));
    ledger.hidden=f.t<20.65;
    ledger.style.opacity=String(ease(f.t,20.65,21.1));
    rows.forEach((row,i)=>row.hidden=i>0 && f.table<(i===1?.06:.55));
  }
}
