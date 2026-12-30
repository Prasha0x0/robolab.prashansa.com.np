import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene} from 'three';
import {captionObjects,recordedAction} from '../src/recorded-action.js';

for(const [mode,v,w,object,expected] of [
  ['MANUAL',0,0,null,'standing still'],['MANUAL',.2,0,null,'driving forward'],
  ['MANUAL',-.15,0,null,'reversing'],['MANUAL',0,-14,null,'turning right in place'],
  ['MANUAL',-.12,15,null,'reversing and turning left'],['TURNING',.08,12,null,'turning left along the path'],
  ['CRUISING',.2,0,null,'following the path'],['CRUISING',0,0,null,'standing still'],
  ['OBSTACLE_STOP',0,0,'walking person','stopped for the walking person'],
  ['OBSTACLE_STOP',0,0,'trolley','stopped for the trolley'],
  ['OBSTACLE_STOP',.15,0,'trolley','braking for the trolley'],['PAUSED',0,0,null,'paused'],
])test(mode+' at '+v+' m/s and '+w+' deg/s: '+expected,()=>{
  assert.equal(recordedAction(mode,v,w,object),expected);
});

test('capture each person once, including two different people at the same position',()=>{
  const scene=new Scene();
  function node(parent,label,human=false){const g=new Group();Object.assign(g.userData,{label,human});parent.add(g);return g}
  const walker=node(scene,'Lunch queue',true);
  node(walker,'walking person',true);
  const apartment=node(scene,null,true);node(apartment,'person',true);
  const table=node(scene,'table');node(table,'seated diner',true);
  const hidden=node(scene,'operator',true);hidden.visible=false;node(hidden,'person',true);
  const entries=captionObjects(scene);
  assert.deepEqual(entries.map(e=>e.object.userData.label),['Lunch queue','person','table','seated diner']);
  assert.equal(entries.filter(e=>e.isPerson).length,3);
});
