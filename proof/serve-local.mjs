// Loopback-only integration server. The intended deployed path is a Worker
// with SQLite Durable Objects, not this process or these local files.
import {createServer} from 'node:http';
import {readFileSync,readdirSync} from 'node:fs';
import {join,extname} from 'node:path';
import {Readable} from 'node:stream';
import {localStack} from './local-stack.mjs';
const port=Number(process.env.AGENTURERS_PORT||4173);
if (!Number.isInteger(port)||port<1024||port>65535) throw new Error('invalid port');
const bind='127.0.0.1';
const root=new URL('../client/',import.meta.url);
const duelRoot=new URL('../duel-client/',import.meta.url);
const encounterModules = new Set(['/hollow-v1/fight.mjs', '/hollow-v1/modules/enhancements.mjs']);
const state=process.env.AGENTURERS_DATA;
if (!state) throw new Error('set AGENTURERS_DATA to a private, local state path');
const app=localStack(state);
const staticTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
let settling=false;
const pending=setInterval(async()=>{
  if(settling)return; settling=true;
  try {
    for (const filename of readdirSync(state)) {
      const matchId=/^match-([0-9a-f-]{36})\.db$/.exec(filename)?.[1];
      if (matchId) {try {await app.settle(matchId);} catch { /* retry on next tick */ }}
    }
  } finally {settling=false;}
},1000);
pending.unref();
const server=createServer(async(req,res)=>{
  const expectedHost=bind+':'+port;
  if (req.headers.host!==expectedHost) {res.writeHead(400).end();return;}
  const url=new URL(req.url,'http://'+expectedHost);
  const path=url.pathname;
  try {
    if (req.method==='GET' && (path==='/' || path==='/duel/' || /^\/[a-z0-9._/-]+$/i.test(path) && !path.split('/').some(s=>s==='..') && staticTypes[extname(path)])) {
      const duel=path.startsWith('/duel/');
      const name=path==='/'||path==='/duel/'?'index.html':path.slice(duel?6:1);
      try {
        const source = encounterModules.has(path) ? new URL('../match-server/'+name,import.meta.url) :
          new URL(name,duel?duelRoot:root);
        const bytes=readFileSync(source);
        res.writeHead(200,{'Content-Type':staticTypes[extname(name)],'cache-control':'no-store','x-content-type-options':'nosniff'}).end(bytes);
        return;
      } catch(e) { if(e.code!=='ENOENT')throw e; }
    }
    const headers=new Headers();
    for(const [k,v] of Object.entries(req.headers)){if(v!==undefined)for(const val of Array.isArray(v)?v:[v])headers.append(k,val);}
    const hasBody=!!req.headers['transfer-encoding'] || Number(req.headers['content-length'])>0;
    const response=await app.fetch(new Request(url,{headers,method:req.method,...(hasBody?{body:Readable.toWeb(req),duplex:'half'}:{})}));
    res.writeHead(response.status,Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
  } catch {
    if(!res.headersSent)res.writeHead(500);
    res.end();
  }
});
server.listen(port,bind,()=>console.log('Agenturers local proof ready at http://'+bind+':'+port+'/'));
const shutdown=()=>{clearInterval(pending);server.closeAllConnections();server.close(()=>app.close());};
process.once('SIGINT',shutdown);
process.once('SIGTERM',shutdown);
