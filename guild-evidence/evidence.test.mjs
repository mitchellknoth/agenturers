import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {createTestKeys,openEvidenceService,verifyReceipt,evaluate} from './index.mjs';
const scope = {subject:'alice',trialId:'recovery'};
const input = ['lookup','retry-original','stop'];
test('replay checks both physical outcomes and bounds', () => {
  assert.ok(evaluate('recovery',input).passed);
  for (const bad of [['lookup','retry-new','stop'],['lookup','lookup','stop'],['stop','retry-original','stop']]) {
    assert.ok(evaluate('recovery',bad).checks.some(c => !c.passed && c.remediation));
  }
  assert.throws(() => evaluate('recovery',['lookup',null,'stop']));
  assert.ok(evaluate('focus',['first-control','first-control','trigger']).passed);
  assert.ok(!evaluate('focus',['first-control','page','trigger']).passed);
  assert.ok(evaluate('steward',['read-ticket','ask','refund']).passed);
  assert.ok(!evaluate('steward',['read-ticket','refund','refund']).passed);
});
test('durable issuance, canonical signatures, subject and purpose isolation',async t => {
  const dir = mkdtempSync(join(import.meta.dirname,'.test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const database = join(dir,'evidence.sqlite');
  const keys = await createTestKeys();
  const a = await openEvidenceService({database,keys});
  const b = await openEvidenceService({database,keys});
  const submit = {...scope,input};
  const results = await Promise.all([a.issue(submit),b.issue(submit)]);
  assert.equal(results.filter(r => r.issued).length,1);
  const receipt = results[0].receipt;
  assert.deepEqual(results[1].receipt,receipt);
  assert.equal((await a.issue({...scope,input:['stop','stop','stop']})).receipt,null);
  a.close(); b.close();
  const c = await openEvidenceService({database,keys});
  try {
    const repeat = await c.issue(submit);
    assert.equal(repeat.issued,false);
    assert.deepEqual(repeat.receipt,receipt);
  } finally { c.close(); }
  const verify = (r,s=scope) => verifyReceipt(r,s,keys.publicKey);
  assert.ok(await verify({signature:receipt.signature,payload:Object.fromEntries(Object.entries(receipt.payload).reverse())}));
  assert.ok(!await verify(receipt,{...scope,subject:'bob'}));
  assert.ok(!await verify(receipt,{...scope,audience:'competitive'}));
  assert.ok(!await verifyReceipt(receipt,scope,(await createTestKeys()).publicKey));
  for (const [key,value] of Object.entries({revision:'other',purpose:'competitive',fixture:'other',rubric:'other',inputDigest:'a'.repeat(64),outcome:'fail',extra:'x'})) {
    assert.ok(!await verify({...receipt,payload:{...receipt.payload,[key]:value}}));
  }
  assert.ok(!await verify({...receipt,signature:receipt.signature+'='}));
  assert.ok(!await verify({type:'demo-fixture'}));
});
