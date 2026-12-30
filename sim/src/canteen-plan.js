// Coordinates are metres east and south of the centre of the hall.
export const zones = [
  ['kitchen', [-9,9,-6,-3.6]],
  ['entrance area', [-9,-7.1,-1.25,1.25]],
  ['cashier', [2.5,5,-3.6,-.85]],
  ['serving line', [-5.8,2.5,-3.6,-.85]],
  ['vending area', [6.2,9,-3.6,-1.2]],
  ['dining hall', [-9,9,-6,6]],
];
export const tables = [-6.2,-2,2.2,6.4].flatMap(x => [1.26,4.05].map(z => ({x,z})));
export const fixtures = [
  ['serving counter',-1.6,-3.05,7.9,1],
  ['till',3.7,-2.6,1.85,.8],
  ['refrigerator',-7.85,-5.08,.7,.76],
  ['oven range',-4.1,-5.09,.6,.7],
  ['sink cabinet',-.8,-5.10,1.2,.68],
  ['prep table',2.3,-5.08,1.8,.9],
  ['drinks machine',7.05,-3.02,.96,.8],
  ['snack machine',8.2,-3.02,.96,.8],
];
export const queuePosts = [-5.2,-3.2,-1.2,.8,2.8];
export const route = [
  [-8.15,-.35],[-7.45,-.48],[-5,-.48],[0,-.48],[5,-.48],[7.85,-.48],
  [8.28,-.08],[8.28,1.95],[8.10,2.52],[7.65,2.68],[3.8,2.68],[.8,2.68],
  [.10,2.95],[.1,4.85],[-.25,5.38],[-1,5.46],[-3,5.46],[-5.5,5.46],[-7.45,5.46],
  [-8.1,5.2],[-8.28,4.7],[-8.28,.4],
];
export const walkers = [
  ['Lunch queue',[-4.7,-1.86],[1.8,-1.86],.32],
  ['Crossing the hall',[-4.1,-1.7],[-4.1,4.85],.65],
  ['Window aisle',[.1,3.8],[.1,-.7],.72],
  ['Vending aisle',[8.28,-1.8],[8.28,3.4],.61],
];
