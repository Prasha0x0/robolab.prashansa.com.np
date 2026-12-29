import csv from '../../../data/sample/data.csv?raw';
import depth from '../../../data/sample/depth.json';
import metadata from '../../../data/sample/metadata.json';
const [keys,...lines]=csv.trim().split(/\r?\n/).map(line=>line.split(','));
export const rows=lines.map(values=>Object.fromEntries(keys.map((k,i)=>[k,values[i]])));
export const columnCount=keys.length;
export const directions=['front','left','right','back'];
export const selectionCount=depth.depth.valid_samples;
export const tof=metadata.tof;
