import {webcrypto, createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {matchesScope} from './scope.mjs';
import {trialIds, definition, evaluate} from './trials.mjs';
export {trialIds, definition, evaluate};

const {subtle} = webcrypto;
const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const fields = ['schema','issuer','keyId','audience','purpose','subject','trialId','revision','fixture','rubric','inputDigest','outcome'];
const profile = {
  schema:'guild.evidence/1', issuer:'guild-local-test', audience:'guild-practice',
  purpose:'trusted-fixture-completion', revision:'foundry-v1', outcome:'pass'
};
const algorithm = {name:'Ed25519'};
const validSubject = s => typeof s === 'string' && /^[a-z0-9_-]{1,64}$/.test(s);
const bytes = p => Buffer.from(JSON.stringify(fields.map(k => p[k])));
const exact = (v,keys) => v && typeof v === 'object' && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
function pins(trialId) {
  const {states,actions,cases,rubric} = definition(trialId);
  return {fixture:hash([states,actions,cases]),rubric:hash(rubric)};
}
export async function createTestKeys() {
  return subtle.generateKey(algorithm,false,['sign','verify']);
}
async function keyId(publicKey) {
  return createHash('sha256').update(Buffer.from(await subtle.exportKey('raw',publicKey))).digest('hex');
}
// Expected scope and public key are supplied by the consuming service.
export async function verifyReceipt(receipt, expected, publicKey) {
  if (!exact(expected,['subject','trialId']) || !exact(receipt,['payload','signature']) || !exact(receipt.payload,fields)) return false;
  const p = {...receipt.payload};
  if (!validSubject(p.subject) || !trialIds.includes(p.trialId) || !matchesScope(p,expected) ||
      typeof p.inputDigest !== 'string' || !/^[a-f0-9]{64}$/.test(p.inputDigest)) return false;
  const required = {...profile,...pins(p.trialId),keyId:await keyId(publicKey)};
  if (!Object.entries(required).every(([k,v]) => p[k] === v)) return false;
  const sig = receipt.signature;
  if (typeof sig !== 'string' || sig.length !== 86) return false;
  const raw = Buffer.from(sig,'base64url');
  return raw.length === 64 && raw.toString('base64url') === sig &&
    subtle.verify(algorithm,publicKey,raw,bytes(p));
}

export async function openEvidenceService({database,keys}) {
  const kid = await keyId(keys.publicKey);
  const db = new DatabaseSync(database);
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS completions (id TEXT PRIMARY KEY, receipt TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO completions VALUES (?,?) ON CONFLICT(id) DO NOTHING');
  const read = db.prepare('SELECT receipt FROM completions WHERE id=?');
  return {
    async issue({subject,trialId,input}) {
      if (!validSubject(subject)) throw new TypeError('Invalid service subject');
      const result = evaluate(trialId,input);
      if (!result.passed) return {...result,receipt:null,issued:false};
      const payload = {...profile,keyId:kid,subject,trialId,...pins(trialId),inputDigest:hash(input)};
      const signature = Buffer.from(await subtle.sign(algorithm,keys.privateKey,bytes(payload))).toString('base64url');
      const receipt = {payload,signature};
      if (!await verifyReceipt(receipt,{subject,trialId},keys.publicKey)) throw new Error('Invalid issuer key pair');
      // A completion row is the practice milestone. Distinct valid strategies share it.
      const id = hash([profile.issuer,profile.audience,profile.purpose,subject,trialId,profile.revision,payload.fixture,payload.rubric]);
      const issued = insert.run(id,JSON.stringify(receipt)).changes === 1;
      const stored = JSON.parse(read.get(id).receipt);
      if (!await verifyReceipt(stored,{subject,trialId},keys.publicKey)) throw new Error('Stored receipt requires its original verification key');
      return {...result,receipt:stored,issued};
    },
    close() { db.close(); }
  };
}
