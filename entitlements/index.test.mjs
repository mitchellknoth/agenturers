import test from 'node:test';
import assert from 'node:assert/strict';
import {createLoadoutService, replay} from './index.mjs';

const subject = {playerId:'player', agentId:'agent', revision:'rev1'};
const base = {...subject, matchId:'match', mode:'guild', now:100};
const grant = {...subject, scope:'guild-enhancement', capability:'frontend', status:'active',
  kind:'authenticated-evidence', receiptId:'f', validFrom:99, expiresAt:101};
const back = {...grant, receiptId:'b', capability:'backend'};
const service = (...grants) => createLoadoutService({lookup: async () => grants});
const hit = {actionId:'a', actionKind:'setup-hit'};
const block = {actionId:'b', actionKind:'intercept'};
const totals = result => result.events.map(e => [e.damage, e.shield]);

test('both ordinary queues suppress every boost and skip verification', async () => {
  for (const mode of ['casual','standard-ranked']) {
    const pin = await createLoadoutService({lookup(){throw Error('unexpected lookup')}})
      .pin({...base,mode,equipped:'hybrid'});
    assert.equal(pin.slot,null);
    assert.deepEqual(totals(replay(pin,[hit,block])),[[0,0],[0,0]]);
  }
  await assert.rejects(service().pin({...base,mode:'ranked'}));
});

test('evidence must come from verifier and bind all eligibility fields at creation',async () => {
  for (const patch of [{kind:'demo-fixture'},{kind:'display-only'},{status:'revoked'},
    {playerId:'other'},{agentId:'other'},{revision:'old'},{scope:'passport'},
    {capability:'backend'},{expiresAt:100},{validFrom:101},{receiptId:''}]) {
    await assert.rejects(service({...grant,...patch}).pin({...base,equipped:'frontend'}), /Ineligible/);
  }
  await assert.rejects(createLoadoutService().pin({...base,equipped:'frontend',receipts:[grant]}));
  await assert.rejects(service(grant,{...back,receiptId:'f'}).pin({...base,equipped:'hybrid'}));
  await assert.rejects(service(grant,back).pin({...base,equipped:['frontend','backend']}));
});

test('default choices match specialists in strength and timing', async () => {
  for (const [loaner,specialist,proof,expected] of [
    ['loaner-damage','frontend',grant,[[2,0],[0,0]]],
    ['loaner-shield','backend',back,[[0,0],[0,2]]]]) {
    for (const equipped of [loaner,specialist]) {
      const pin = await service(...(equipped === loaner ? [] : [proof])).pin({...base,equipped});
      assert.deepEqual(totals(replay(pin,[hit,block])),expected);
      assert.equal(pin.rated,false);
    }
  }
  assert.equal((await service().pin(base)).slot,'loaner-shield');
});

test('hybrid spends one shared charge and retries are idempotent',async () => {
  const pin = await service(back,grant).pin({...base,equipped:'hybrid'});
  for (const [first,second,expected] of [[hit,block,[1,0]],[block,hit,[0,1]]]) {
    const actions = [first,first,second];
    const result = replay(pin,actions);
    assert.equal(result.remaining,0);
    assert.deepEqual(totals(result),[expected,[0,0]]);
    assert.deepEqual(result,replay(JSON.parse(JSON.stringify(pin)),actions));
  }
  assert.throws(() => replay(pin,[hit,{...block,actionId:hit.actionId}]),/Conflicting/);
});

test('pin survives setting and verifier changes', async () => {
  const settings = {...base,equipped:'frontend'};
  const grants = [grant];
  const pin = await createLoadoutService({lookup:async () => grants}).pin(settings);
  settings.equipped = 'backend';
  settings.mode = 'casual';
  grants.length = 0;
  assert.throws(() => {pin.slot='backend'}, TypeError);
  assert.throws(() => pin.proofIds.push('fake'), TypeError);
  assert.deepEqual(totals(replay(pin,[block,hit])),[[0,0],[2,0]]);
});
