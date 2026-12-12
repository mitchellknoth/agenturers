import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {runLoad} from './load.mjs';

// Real timers still yield to each adapter. Advance the offer clock at
// completion so a busy host cannot turn the on-time cases into overload.
function offerClock(t, stall = 0) {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  return due => { now = Math.max(now, due, stall); };
}

test('reports every accepted command and closes all sessions', async t=>{
  const advance=offerClock(t);
  let closed=0;
  const r=await runLoad({matches:5, actionsPerMatch:4,actionsPerSecond:500,
    createMatch:async()=>({next:0}),closeMatch:async()=>{closed++},
    perform:async(s,c,due)=>{
      advance(due);
      return {accepted:s.next++ === c.sequence};
    }});
  assert.equal(closed,5);
  assert.equal(r.accepted,20);
  assert.equal(r.notStarted,0);
  assert.equal(r.errorRate,0);
});
test('does not hide saturation and failures in successful latency',async()=>{
  const r=await runLoad({matches:1, actionsPerMatch:4,actionsPerSecond:1000,
    createMatch:async()=>({}),perform:async()=>{await sleep(40);throw new Error('unavailable')}});
  assert.equal(r.offered,r.accepted+r.unexpected+r.notStarted);
  assert.ok(r.notStarted>=1);
  assert.equal(r.errorRate,1);
  assert.equal(r.successfulLatencyMs.p95,null);
});

async function partialWave(t, stall) {
  const commands = [];
  const advance = offerClock(t, stall);
  const result = await runLoad({
    matches: 3, actionsPerMatch: 2, actionsPerSecond: 100, waveSize: 2,
    createMatch: async i => i,
    perform: async (i, c, due) => {
      advance(due);
      commands.push([i, c.sequence]);
      return {accepted: true};
    },
  });
  assert.deepEqual(commands, [[0,0],[1,0],[0,1],[1,1],[2,0],[2,1]]);
  assert.equal(result.accepted, 6);
  assert.equal(result.offered, result.throughput.reduce((sum,bucket)=>sum+bucket.offered,0));
  return result;
}

test('waves finish rooms during the offer window and include a partial last wave', async t=>{
  const r = await partialWave(t, 0);
  assert.equal(r.peakInFlight, 1);
  assert.equal(r.generatorLagMs.p99, 0);
});

test('a late wakeup can offer two different rooms together without losing order', async t=>{
  // On waking at 20 ms both the 10 ms and 20 ms offers are due.
  const r = await partialWave(t, 20);
  assert.equal(r.peakInFlight, 2);
  assert.equal(r.generatorLagMs.p99, 10);
});
