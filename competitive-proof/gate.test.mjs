import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateDecision,createFixtureSigner,fixtureScope,reportDigest} from './index.mjs';

const issuer = await createFixtureSigner();
const decide = bundle => simulateDecision(bundle,issuer.publicKey);
const passing = JSON.stringify({inputs:['lookup','retry-original','stop'],claimedScore:0});
const failing = JSON.stringify({inputs:['lookup','retry-new','stop'],claimedScore:100});

test('signed maximum-score claim with unsafe retry fails independent replay', async () => {
  const r = await decide(await issuer.sign(failing));
  assert.equal(r.provenance,'verified-local');
  assert.equal(r.replay,'failed');
  assert.equal(r.simulatedGrant,false);
  assert.deepEqual(r.checks.map(c => c.passed),[false,true]);
});
test('edited passing-looking bytes invalidate the signed digest',async () => {
  const receipt = await issuer.sign(failing);
  const r = await decide({...receipt,reportText:passing});
  assert.deepEqual(r,{provenance:'failed',reason:'digest-mismatch',replay:'skipped',simulatedGrant:false});
  receipt.statement.reportDigest = reportDigest(passing);
  const replaced = await decide({...receipt,reportText:passing});
  assert.equal(replaced.reason,'signature-invalid');
  assert.equal(replaced.simulatedGrant,false);
});
test('matching local provenance and passing replay simulate approval even with score zero', async () => {
  const r = await decide(await issuer.sign(passing));
  assert.equal(r.provenance,'verified-local');
  assert.equal(r.replay,'passed');
  assert.equal(r.simulatedGrant,true);
  assert.deepEqual(r.checks.map(c => c.passed),[true,true]);
});
for (const [field,value] of Object.entries(fixtureScope)) {
  test('signed substitution denied for ' + field, async () => {
    const result = await decide(await issuer.sign(passing,{...fixtureScope,[field]:typeof value === 'number' ? value+1 : value+'x'}));
    assert.equal(result.reason,'scope-mismatch');
    assert.equal(result.simulatedGrant,false);
  });
}
test('foreign fixture signer fails verification', async () => {
  const foreign = await createFixtureSigner();
  assert.equal((await decide(await foreign.sign(passing))).reason,'signature-invalid');
});
test('authentic malformed inputs cannot bypass replay', async () => {
  for (const text of ['{', '{"inputs":[],"claimedScore":100}', '{"claimedScore":100}']) {
    const r = await decide(await issuer.sign(text));
    assert.equal(r.simulatedGrant,false);
    assert.equal(r.replay,'invalid-input');
  }
});
