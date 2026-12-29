import {loadRover} from './rover.mjs';
import {createScene as renderTrack} from './track-film.mjs';
import {ease} from './timeline.mjs';
import {loadSurvey} from './scan.mjs';
import {loadSurfaceImages} from './surfaces.mjs';
export async function loadData(){
  const [parts,images,survey]=await Promise.all([loadRover(),loadSurfaceImages(),loadSurvey()]);
  return {parts,images,survey};
}
export function createScene(canvas:HTMLCanvasElement,data:Awaited<ReturnType<typeof loadData>>) {
  const art=document.querySelector<HTMLElement>('.film-art')!;
  const get=(name:string)=>art.querySelector<HTMLElement>(name)!;
  const measure=get('.measure'),value=get('.measure b'),legend=get('.depth-key');
  const reveal=get('.reveal'),capture=get('.capture'),ledger=get('.ledger');
  const rows=[...ledger.querySelectorAll<HTMLTableRowElement>('tbody tr')];
  function onFrame(f:{t:number;table:number;return:number},hit:{front:number}) {
    measure.hidden=f.t<10 || f.t>=14.1;
    value.textContent=(hit.front/1000).toFixed(3)+' m';
    legend.hidden=f.t<15.8 || f.t>=19.25;
    reveal.hidden=f.t<19.35 || f.t>=25.4;
    reveal.style.opacity=String(1-f.return);
    capture.hidden=f.t>20.65;
    capture.style.opacity=String(ease(f.t,19.35,19.7)*(1-ease(f.t,20.1,20.65)));
    ledger.hidden=f.t<20.65;
    ledger.style.opacity=String(ease(f.t,20.65,21.1));
    for(const row of rows.slice(1))row.hidden=f.table===0;
  }
  return renderTrack(canvas,{...data,onFrame});
}
