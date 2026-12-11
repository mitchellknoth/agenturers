import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {runLoad} from './load.mjs';
test('reports every accepted command and closes all sessions', async()=>{
  let closed=0;
  const r=await runLoad({matches:5, actionsPerMatch:4,actionsPerSecond:500,
    createMatch:async()=>({next:0}),closeMatch:async()=>{closed++},
    perform:async(s,c)=>({accepted:s.next++ === c.sequence})});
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

test('waves finish rooms during the offer window and include a partial last wave',async()=>{
  const commands=[]
  const r=await runLoad({matches:3,actionsPerMatch:2,actionsPerSecond:100,waveSize:2,
    createMatch:async i=>i, perform:async (i,c)=>{
      commands.push([i,c.sequence])
      return {accepted:true}
    }})
  assert.deepEqual(commands,[[0,0],[1,0],[0,1],[1,1],[2,0],[2,1]])
  assert.equal(r.peakInFlight,1)
  assert.equal(r.offered,r.throughput.reduce((sum,bucket)=>sum+bucket.offered,0))
})
