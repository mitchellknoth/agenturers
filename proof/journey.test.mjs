import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localStack} from './local-stack.mjs';
const origin='http://localhost';
const request=(path,options={})=>new Request(origin+path,options);
const moves=['mark','strike','end','guard','strike','end','guard','strike','end','mark','strike'];
test('authenticated play, restart after lost acknowledgement, exactly one reward for each played copy',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'agenturers-e2e-'));
  let app=localStack(dir);
  try{
    const createGuest=async()=>{
      const r=await app.fetch(request('/guest',{method:'POST',headers:{origin}}));
      assert.equal(r.status,201);
      const header=r.headers.get('set-cookie');
      assert.match(header,/HttpOnly; Secure; SameSite=Lax/);
      const body=await r.json();
      assert.equal('credential' in body,false);
      return {cookie:header.split(';')[0],...body};
    };
    const alice=await createGuest(), bob=await createGuest();
    const res=await app.fetch(request('/matches',{method:'POST',headers:{origin,cookie:alice.cookie}}));
    assert.equal(res.status,200);
    const matchId=(await res.json()).matchId;
    const post=(i,who=alice,action=moves[i])=>app.fetch(request('/matches/'+matchId+'/commands',{method:'POST',headers:{origin,cookie:who.cookie},body:JSON.stringify({commandId:'move-'+i,expectedSeq:i,action})}));
    assert.equal((await post(0,bob)).status,403);
    assert.equal((await app.fetch(request('/matches/'+matchId,{headers:{cookie:bob.cookie}}))).status,403);
    for(let i=0;i<moves.length;i++) assert.equal((await (await post(i)).json()).seq,i+1);
    await assert.rejects(app.settle(matchId,{afterReceipt(){throw new Error('interrupted after Passport committed');}}),/interrupted/);
    app.close();
    app=localStack(dir);
    assert.equal((await (await post(10)).json()).seq,11);
    const after=await (await app.fetch(request('/matches/'+matchId+'?after=10',{headers:{cookie:alice.cookie}}))).json();
    assert.equal(after.state.boss,0);
    assert.equal(after.events.length,1);
    assert.equal((await app.settle(matchId)).awarded,1);
    assert.equal(await app.settle(matchId),null);
    const a=(await (await app.fetch(request('/passport',{headers:{cookie:alice.cookie}}))).json()).progress;
    const b=(await (await app.fetch(request('/passport',{headers:{cookie:bob.cookie}}))).json()).progress;
    assert.equal(a.playerXp,1);
    assert.equal(a.badges.length,1);
    assert.equal(a.copies.length,3);
    assert.ok(a.copies.every(c=>c.xp===1));
    assert.equal(b.playerXp,0);
  }finally {app.close();rmSync(dir,{recursive:true,force:true});}
});
test('guest earns a signed practice receipt, which stays practice-only after restart',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'agenturers-guild-e2e-'));
  let app=localStack(dir);
  try {
    const created=await app.fetch(request('/guest',{method:'POST',headers:{origin}}));
    const {playerId}=await created.json();
    const cookie=created.headers.get('set-cookie').split(';')[0];
    const run=(input)=>app.fetch(request('/guild/practice',{method:'POST',headers:{origin,cookie},body:JSON.stringify({trialId:'recovery',input})}));
    const fail=await (await run(['retry-original','retry-original','stop'])).json();
    assert.equal(fail.passed,false);
    assert.equal(fail.receipt,null);
    const pass=await (await run(['lookup','retry-original','stop'])).json();
    assert.equal(pass.issued,true);
    assert.equal(pass.receipt.payload.subject,playerId);
    assert.equal(pass.receipt.payload.audience,'guild-practice');
    assert.match(pass.receipt.signature,/^[A-Za-z0-9_-]+$/);
    app.close();
    app=localStack(dir);
    const again=await (await run(['lookup','retry-original','stop'])).json();
    assert.equal(again.issued,false);
    assert.deepEqual(again.receipt,pass.receipt);
    const rejected=await app.fetch(request('/matches',{method:'POST',headers:{origin,cookie},body:JSON.stringify({mode:'guild',receipt:pass.receipt})}));
    assert.equal(rejected.status,400);
  } finally {app.close();rmSync(dir,{recursive:true,force:true});}
});
test('integrated private duel: one-use authenticated admission, turns, and no reward',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'agenturers-pvp-e2e-'));
  let app=localStack(dir);
  try {
    const guest=async()=>((await app.fetch(request('/guest',{method:'POST',headers:{origin}}))).headers.get('set-cookie').split(';')[0]);
    const host=await guest(), challenger=await guest(), outsider=await guest();
    const call=(path,cookie,method='GET',body)=>app.fetch(request(path,{method,headers:{origin,cookie},...(body?{body:JSON.stringify(body)}:{})}));
    assert.equal((await app.fetch(request('/duels',{method:'POST',headers:{origin:'http://elsewhere',cookie:host}}))).status,403);
    const create=await call('/duels',host,'POST');
    assert.equal(create.status,201);
    const {id,invite}=await create.json();
    const route='/duels/'+id;
    assert.equal((await call(route,outsider)).status,403);
    assert.equal((await call(route+'/join',host,'POST',{invite})).ok,false);
    assert.equal((await call(route+'/join',challenger,'POST',{invite})).status,200);
    assert.equal((await call(route+'/join',outsider,'POST',{invite})).ok,false);
    const move=(seq,who,action)=>call(route+'/commands',who,'POST',{expectedSeq:seq,commandId:'duel-'+seq,action});
    assert.equal((await move(0,challenger,'strike')).ok,false);
    const first=await move(0,host,'mark');
    assert.equal(first.status,200);
    const receipt=await first.json();
    app.close();app=localStack(dir);
    assert.deepEqual(await (await move(0,host,'mark')).json(),receipt);
    for(const [seq,who,act] of [[1,challenger,'strike'],[2,host,'strike'],[3,challenger,'guard'],[4,host,'mark'],[5,challenger,'strike'],[6,host,'strike']]){
      assert.equal((await move(seq,who,act)).status,200);
    }
    const final=await (await call(route,challenger)).json();
    assert.equal(final.terminal.winnerSeat,0);
    assert.equal(final.seq,7);
    for(const who of [host,challenger])
      assert.equal((await (await call('/passport',who)).json()).progress.playerXp,0);
  }finally{app.close();rmSync(dir,{recursive:true,force:true});}
});
