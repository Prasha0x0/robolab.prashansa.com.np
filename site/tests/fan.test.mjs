import test from 'node:test';
import assert from 'node:assert/strict';
import {scanPlate} from '../src/data/fan.mjs';
const spec={range_m:[.03,2],rays_per_sensor:9,fov_deg:25};
test('centred plate returns the perpendicular distance',()=>{
 const r=scanPlate(1,0,spec);assert.equal(r.nearest,1);assert.ok(r.hits>0 && r.hits<9);
});
test('side offset can select an oblique ray or miss every ray',()=>{
 const side=scanPlate(1,.30,spec);assert.ok(side.hits>0 && side.nearest>1);
 for(const [x,y] of [[1,.5],[2.1,0]])assert.deepEqual([scanPlate(x,y,spec).nearest,scanPlate(x,y,spec).hits],[2,0]);
});
