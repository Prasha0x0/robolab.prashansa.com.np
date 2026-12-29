import {loadRover} from './rover.mjs';
import {createScene as renderTrack} from './track-film.mjs';
import {filmLabels} from '../scripts/film-labels';
import {loadSurvey} from './scan.mjs';
import {loadSurfaceImages} from './surfaces.mjs';
export async function loadData(){
  const [parts,images,survey]=await Promise.all([loadRover(),loadSurfaceImages(),loadSurvey()]);
  return {parts,images,survey};
}
export function createScene(canvas:HTMLCanvasElement,data:Awaited<ReturnType<typeof loadData>>) {
  const onFrame=filmLabels(document.querySelector<HTMLElement>('.film-art')!);
  return renderTrack(canvas,{...data,onFrame,standalone:new URLSearchParams(location.search).get('composition')==='standalone'});
}
