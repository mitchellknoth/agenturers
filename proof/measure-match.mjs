import {createServer} from 'node:http';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Match} from '../match-server/match.mjs';
import {runLoad} from './load.mjs';

const moves=['mark','strike','end','guard','strike','end','guard','strike','end','mark','strike'];
const owner='local-proof-guest';
const root=mkdtempSync(join(tmpdir(),'agenturers-load-'));
const objects=new Map();
let finished=0, terminals=0;
const server=createServer(async(req,res)=>{
  try {
    const id=req.url.match(/^\/match\/([0-9]+)$/)?.[1];
    const m=objects.get(id);
    if (!m || req.method!=='POST') { res.writeHead(404).end(); return; }
    let body='';
    for await (const chunk of req) {
      body += chunk;
      if (body.length>1024) {res.writeHead(413).end();return;}
    }
    const result=m.match.command(owner,JSON.parse(body));
    res.writeHead(result.status,{ 'Content-Type':'application/json' }).end(JSON.stringify(result));
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
try {
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const matches=Number(process.argv[2]||50), actionsPerSecond=Number(process.argv[3]||50);
  const report=await runLoad({
    matches, actionsPerMatch:moves.length, actionsPerSecond, maxInFlight:1024,
    async createMatch(i) {
      const id=String(i);
      const db=new DatabaseSync(join(root,id+'.db'));
      db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
      const sql=(statement,...args)=>db.prepare(statement).all(...args);
      const transaction=fn=>{
        db.exec('BEGIN IMMEDIATE');
        try {const ret=fn();db.exec('COMMIT');return ret;}
        catch(err){db.exec('ROLLBACK');throw err;}
      };
      const match=new Match(sql,transaction);
      const created=match.create('load-'+id,owner,{
        'copy-giltwing':'giltwing-'+id,'copy-vaultback':'vaultback-'+id,'copy-cinderlance':'cinderlance-'+id,
      });
      if(created.status!==200){db.close();throw new Error('benchmark setup could not create a match');}
      const session={id,db,match};
      objects.set(id,session);
      return session;
    },
    async perform({id},{sequence,commandId}){
      const r=await fetch(base+'/match/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedSeq:sequence,commandId,action:moves[sequence]})});
      const out=await r.json();
      return {accepted:r.ok && out.seq===sequence+1 && out.commandId===commandId,failure:r.ok?'receipt mismatch':'HTTP '+r.status+': '+String(out.error||'unknown').slice(0,80)};
    },
    async closeMatch({id,db,match}) {
      const state=match.read(owner,0);
      const [event]=match.pending();
      if(state.state?.boss===0) finished++;
      if(event?.body.won && match.pending().length===1) terminals++;
      db.close();
      objects.delete(id);
    }
  });
  console.log(JSON.stringify({...report,runtime:process.version,driver:'loopback HTTP, one process, native SQLite WAL+FULL per match, trusted test caller, no edge/real auth/reward',finished,terminals},null,2));
  if(report.errorRate>.001 || finished!==matches || terminals!==matches) process.exitCode=1;
} finally {
  server.closeAllConnections();
  server.close();
  for (const s of objects.values()) s.db.close();
  rmSync(root,{recursive:true,force:true});
}
