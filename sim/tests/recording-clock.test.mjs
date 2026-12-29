import assert from 'node:assert/strict';
import test from 'node:test';
import {elapsedIntervals} from '../src/recording-clock.js';

test('fractional physics steps keep camera and row clocks on their requested cadence', () => {
  const interval=.2;
  assert.equal(elapsedIntervals(interval-1e-14,interval),1);
  assert.equal(elapsedIntervals(.199,interval),0);
  let next=0;
  for (const [render,expected] of [[.2,.4],[.425,.6],[.6,.8],[1.23,1.4]]) {
    assert.ok(render+1e-9>=next);
    next+=(1+elapsedIntervals(render-next,interval))*interval;
    assert.ok(Math.abs(next-expected)<1e-9);
  }
});
