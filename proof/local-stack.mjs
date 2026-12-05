import {DatabaseSync} from 'node:sqlite';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {generateKeyPairSync,webcrypto} from 'node:crypto';
import {openEvidenceService,trialIds,definition} from '../guild-evidence/index.mjs';
import {join} from 'node:path';
import {Match} from '../match-server/match.mjs';
import {Duel,privateDuels} from '../duel-server/duel.mjs';
import {handle as matchIngress, definitions} from '../match-server/ingress.mjs';
import {PassportStore} from '../passport-server/store.mjs';
import {issueGuest, authenticateGuest} from '../passport-server/ingress.mjs';

const cookieName='__Host-agenturers';
const dbId=/^[a-z0-9-]{1,80}$/i;
const reply=(status,body,headers={})=>Response.json(body,{status,headers:{'cache-control':'no-store',...headers}});
const cookie=req=>req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-agenturers=([^;]+)/)?.[1];
const open=(path)=>{
  const db=new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
  const sql=(statement,...args)=>db.prepare(statement).all(...args);
  const atomic=fn=>{
    db.exec('BEGIN IMMEDIATE');
    try {const ret=fn();db.exec('COMMIT');return ret;}
    catch(e){db.exec('ROLLBACK');throw e;}
  };
  return {db,sql,atomic};
};

async function openLocalEvidence(dir) {
  // This stable key is only for local practice; the signed audience cannot unlock rank.
  const path=join(dir,'local-practice-key.json');
  let fixture;
  try { fixture=JSON.parse(readFileSync(path,'utf8')); }
  catch (err) {
    if (err.code!=='ENOENT') throw err;
    const {publicKey,privateKey}=generateKeyPairSync('ed25519');
    fixture={pub:publicKey.export({type:'spki',format:'der'}).toString('base64'),
      priv:privateKey.export({type:'pkcs8',format:'der'}).toString('base64')};
    writeFileSync(path,JSON.stringify(fixture),{mode:0o600,flag:'wx'});
  }
  const algorithm={name:'Ed25519'};
  const keys={
    publicKey:await webcrypto.subtle.importKey('spki',Buffer.from(fixture.pub,'base64'),algorithm,true,['verify']),
    privateKey:await webcrypto.subtle.importKey('pkcs8',Buffer.from(fixture.priv,'base64'),algorithm,false,['sign'])
  };
  return openEvidenceService({database:join(dir,'practice-evidence.db'),keys});
}
async function smallJson(req){
  if(!req.body)return undefined;
  const reader=req.body.getReader();
  const chunks=[];
  let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>1024){await reader.cancel();return undefined;}
    chunks.push(value);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{return undefined;}
}

export function localStack(dir) {
  mkdirSync(dir,{recursive:true,mode:0o700});
  const makeNamespace=(prefix,create)=>{
    const references=new Map();
    return {
      getByName(id) {
        if (typeof id!=='string' || !dbId.test(id)) throw new Error('invalid object identity');
        if(!references.has(id)){
          const conn=open(join(dir,prefix+'-'+id+'.db'));
          references.set(id,{db:conn.db,value:create(conn)});
        }
        return references.get(id).value;
      },
      close(){for(const {db} of references.values())db.close();references.clear();}
    };
  };
  const PASSPORTS=makeNamespace('passport',({sql,atomic})=>new PassportStore({exec:sql,atomic}));
  const MATCHES=makeNamespace('match',({sql,atomic})=>new Match(sql,atomic));
  const DUELS=makeNamespace('duel',({db})=>new Duel(db));
  const env={PASSPORTS,MATCHES};
  const duels=privateDuels(env,(id,create)=>create||existsSync(join(dir,'duel-'+id+'.db'))?DUELS.getByName(id):null);
  let openedEvidence, practice;
  const practiceService=()=>openedEvidence||=(openLocalEvidence(dir).then(s=>(practice=s)));
  return {
    async fetch(req) {
      const url=new URL(req.url);
      if (url.pathname==='/guest' && req.method==='POST') {
        if (req.headers.get('origin')!==url.origin || req.body) return reply(400,{error:'same-origin empty request required'});
        const {credential,...rest}=await issueGuest(env,definitions);
        return reply(201,rest,{'Set-Cookie':cookieName+'='+credential+'; Path=/; HttpOnly; Secure; SameSite=Lax'});
      }
      if (url.pathname==='/passport' && req.method==='GET') {
        const principal=await authenticateGuest(env,cookie(req));
        return principal?reply(200,principal):reply(401,{error:'authentication required'});
      }
      const duelPath=/^\/duels\/([0-9a-f-]{36})(?:\/(join|commands|close))?$/.exec(url.pathname);
      if (url.pathname==='/duels' || duelPath) {
        const method=req.method;
        if(method==='POST'&&req.headers.get('origin')!==url.origin)return reply(403,{error:'origin required'});
        const credential=cookie(req);
        let result;
        if(!duelPath&&method==='POST'){
          if(req.body)return reply(400,{error:'body must be empty'});
          result=await duels.create(credential);
        } else if(duelPath && method==='GET'&&!duelPath[2]){
          const after=url.searchParams.get('after')??'0';
          if(!/^\d{1,6}$/.test(after))return reply(400,{error:'invalid cursor'});
          result=await duels.read(credential,duelPath[1],Number(after));
        } else if(duelPath && method==='POST'&&duelPath[2]){
          const [,id,action]=duelPath;
          if(action==='close'){
            if(req.body)return reply(400,{error:'body must be empty'});
            result=await duels.close(credential,id);
          } else{
            const input=await smallJson(req);
            if(!input)return reply(400,{error:'invalid input'});
            if(action==='join'){
              if(Object.keys(input).join(',')!=='invite'||typeof input.invite!=='string')return reply(400,{error:'invalid input'});
              result=await duels.join(credential,id,input.invite);
            }else result=await duels.command(credential,id,input);
          }
        } else return reply(404,{error:'unknown route'});
        return reply(result.status,result);
      }
      if(url.pathname==='/guild/trials'&&req.method==='GET'){
        return reply(200,{trials:trialIds.map(id=>{
          const {states,actions}=definition(id);
          return {id,states,actions};
        })});
      }
      if(url.pathname==='/guild/practice'&&req.method==='POST'){
        if(req.headers.get('origin')!==url.origin)return reply(403,{error:'origin required'});
        const principal=await authenticateGuest(env,cookie(req));
        if(!principal)return reply(401,{error:'authentication required'});
        const body=await smallJson(req);
        if(!body||Object.keys(body).sort().join(',')!=='input,trialId'||!trialIds.includes(body.trialId))
          return reply(400,{error:'invalid trial input'});
        const run=await (await practiceService()).issue({subject:principal.playerId,trialId:body.trialId,input:body.input});
        return reply(200,run);
      }
      return matchIngress(req,env);
    },
    // Test seam for the Worker alarm. Apply in the Player DB before acking Match DB.
    // Throw after receipt to test failure at the single non-atomic boundary.
    async settle(matchId,{afterReceipt}={}) {
      const match=MATCHES.getByName(matchId);
      const [event]=match.pending();
      if (!event) return null;
      const receipt=await PASSPORTS.getByName(event.owner).settle(event.body);
      if (afterReceipt) await afterReceipt(receipt);
      if(receipt.outcomeId===event.body.outcomeId) match.ack(receipt.outcomeId);
      return receipt;
    },
    close(){practice?.close(); PASSPORTS.close(); MATCHES.close(); DUELS.close();}
  };
}
