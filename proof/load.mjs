import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

export function percentile(sorted, percentile) {
  return sorted.length ? Number(sorted[Math.ceil(sorted.length * percentile)-1].toFixed(2)) : null;
}
export async function runLoad({createMatch, perform, closeMatch = async()=>{}, matches, actionsPerMatch, actionsPerSecond, maxInFlight = 128, waveSize = matches, mode = 'local-only'}) {
  if (!Number.isInteger(matches) || matches < 1 || matches > 10000 ||
      !Number.isInteger(actionsPerMatch) || actionsPerMatch < 1 || actionsPerMatch > 100 ||
      !Number.isFinite(actionsPerSecond) || actionsPerSecond <= 0 || actionsPerSecond > 10000 ||
      !Number.isInteger(waveSize) || waveSize < 1 || waveSize > matches ||
      !Number.isInteger(maxInFlight) || maxInFlight < 1 || maxInFlight > 2048) throw new Error('invalid load envelope');
  const sessions = [];
  const inFlight = new Set();
  const busy = new Set();
  const durations = [];
  const startLags = [];
  const failureKinds={};
  let accepted = 0, unexpected = 0, notStarted = 0;
  const flag=reason=>{failureKinds[reason]=(failureKinds[reason]||0)+1;};
  try {
    // Both startup cost and command cost are meaningful. Keep them separate.
    const setupStarted = performance.now();
    for (let i=0; i<matches; i++) sessions.push(await createMatch(i));
    const setupMs = performance.now()-setupStarted;
    const started = performance.now();
    const utilization = performance.eventLoopUtilization();
    const throughput = new Map();
    function bucket(offsetMs) {
      const second = Math.floor(offsetMs/1000);
      if (!throughput.has(second)) throughput.set(second,{second,offered:0,started:0,accepted:0});
      return throughput.get(second);
    }
    let peakInFlight = 0;
    const total = matches * actionsPerMatch;
    for (let n=0;n<total;n++) {
      const due = started + n*1000/actionsPerSecond;
      const wait = due - performance.now();
      if (wait > 0) await sleep(wait);
      const waveStart = Math.floor(n/(waveSize*actionsPerMatch))*waveSize;
      const width = Math.min(waveSize,matches-waveStart);
      const inWave = n-waveStart*actionsPerMatch;
      const m = waveStart + inWave%width;
      const seq = Math.floor(inWave/width);
      bucket(n*1000/actionsPerSecond).offered++;
      // Preserve one queued command at most per match. Do not hide backpressure
      // by silently throttling the offered rate to the server's completion rate.
      if (busy.has(m) || inFlight.size >= maxInFlight) { notStarted++; flag(busy.has(m)?'not-started: prior same-match command in flight':'not-started: global in-flight cap'); continue; }
      busy.add(m);
      const actual = performance.now();
      bucket(actual-started).started++;
      startLags.push(Math.max(0,actual-due));
      const p = Promise.resolve().then(async()=>{
        try {
          const result = await perform(sessions[m], {sequence:seq,commandId:'load-'+m+'-'+seq},due,started);
          if (result?.accepted !== true) {unexpected++;flag(typeof result?.failure==='string'?result.failure:'command rejected');return;}
          accepted++;
          bucket(performance.now()-started).accepted++;
          durations.push(performance.now()-actual);
        } catch {
          unexpected++;flag('transport or adapter failure');
        }
      }).finally(()=>{busy.delete(m);inFlight.delete(p);});
      inFlight.add(p);
      peakInFlight=Math.max(peakInFlight,inFlight.size);
    }
    await Promise.all(inFlight);
    const elapsedSeconds = (performance.now()-started)/1000;
    durations.sort((a,b)=>a-b);
    startLags.sort((a,b)=>a-b);
    return {
      mode, waveSize, peakInFlight, maxInFlight,
      eventLoopUtilization:performance.eventLoopUtilization(utilization).utilization,
      throughput:[...throughput.values()].sort((a,b)=>a.second-b.second), matches, actionsPerMatch, targetActionsPerSecond:actionsPerSecond,
      offered:total, accepted, unexpected, notStarted, failureKinds,
      drainMs:Math.max(0,elapsedSeconds*1000-total*1000/actionsPerSecond),
      setupMs:Number(setupMs.toFixed(2)), elapsedSeconds:Number(elapsedSeconds.toFixed(3)),
      observedActionsPerSecond:Number((accepted/Math.max(elapsedSeconds,0.001)).toFixed(2)),
      errorRate:(unexpected+notStarted)/total,
      successfulLatencyMs:{p50:percentile(durations,.50),p95:percentile(durations,.95),p99:percentile(durations,.99)},
      generatorLagMs:{p95:percentile(startLags,.95),p99:percentile(startLags,.99)}
    };
  } finally {
    await Promise.all(sessions.map(session=>closeMatch(session)));
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [adapter, m='50', a='10', q='25']=process.argv.slice(2);
  if (!adapter) throw new Error('usage: node load.mjs <trusted local adapter.mjs> [matches] [actionsPerMatch] [actionsPerSecond]');
  const hooks = await import(pathToFileURL(adapter).href);
  const report = await runLoad({...hooks,matches:Number(m),actionsPerMatch:Number(a),actionsPerSecond:Number(q)});
  console.log(JSON.stringify(report, null, 2));
  if (report.errorRate > .001) process.exitCode = 1;
}
