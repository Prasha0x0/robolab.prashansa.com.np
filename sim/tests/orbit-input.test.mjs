import test from 'node:test';
import assert from 'node:assert/strict';
import {wheelKind} from '../src/orbit-input.js';

const ev=(o,t)=>({deltaX:0,deltaY:0,deltaMode:0,ctrlKey:false,wheelDeltaY:0,timeStamp:t,...o});

test('a touchpad pinch zooms: browsers send it as a wheel event with ctrlKey',()=>{
 const s={};assert.equal(wheelKind(ev({ctrlKey:true,deltaY:-3.5},0),s),'pinch');
 assert.equal(wheelKind(ev({ctrlKey:true,deltaY:100,wheelDeltaY:-120},10),s),'pinch')});

test('a mouse wheel notch zooms (Chrome pixels, Firefox lines)',()=>{
 assert.equal(wheelKind(ev({deltaY:100,wheelDeltaY:-120},0),{}),'mouse');
 assert.equal(wheelKind(ev({deltaY:3,deltaMode:1},0),{}),'mouse')});

test('a two-finger touchpad swipe looks around instead of zooming',()=>{
 assert.equal(wheelKind(ev({deltaY:4.5,wheelDeltaY:-5}),{}),'swipe');
 assert.equal(wheelKind(ev({deltaX:-12,deltaY:2}),{}),'swipe');
 assert.equal(wheelKind(ev({deltaY:-18}),{}),'swipe')});

test('a swipe burst stays a swipe, even when one event looks like a notch',()=>{
 const s={};assert.equal(wheelKind(ev({deltaY:6.2},0),s),'swipe');
 assert.equal(wheelKind(ev({deltaY:100,wheelDeltaY:-120},16),s),'swipe');
 // a new burst after a pause is judged again
 assert.equal(wheelKind(ev({deltaY:100,wheelDeltaY:-120},1000),s),'mouse')});

test('a burst that started as a mouse turns into a swipe at the first touchpad trait',()=>{
 const s={};assert.equal(wheelKind(ev({deltaY:100,wheelDeltaY:-120},0),s),'mouse');
 assert.equal(wheelKind(ev({deltaX:3,deltaY:20},20),s),'swipe')});
