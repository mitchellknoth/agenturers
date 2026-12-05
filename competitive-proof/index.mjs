import { createHash, webcrypto } from 'node:crypto';
import { evaluate } from '../guild-evidence/trials.mjs';

const subtle = webcrypto.subtle;
const domain = 'guild/local-synthetic-provenance/v1';
export const fixtureScope = Object.freeze({
  player: 'fixture-player-01',
  agentRevision: 'fixture-agent/alpha@1',
  repository: 'synthetic-only/foundry-fixture',
  commit: '1'.repeat(40),
  runId: '41001',
  attempt: 2,
  signerWorkflow: 'synthetic-only/reference/.github/workflows/report.yml',
  signerCommit: '2'.repeat(40),
  fixtureId: 'mock-order-recovery/1',
  rubricId: 'recover-one-order',
  rubricVersion: 1
});
const names = Object.keys(fixtureScope);
function statementBytes(statement) {
  return Buffer.from(JSON.stringify([domain,...names.map(k => statement[k]),statement.reportDigest]));
}
export function reportDigest(reportText) {
  return createHash('sha256').update(reportText,'utf8').digest('hex');
}
const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k));

export async function simulateDecision({reportText,statement,signature}, pinnedKey) {
  const denied = reason => ({simulatedGrant:false,provenance:'failed',replay:'skipped',reason});
  if (typeof reportText !== 'string' || Buffer.byteLength(reportText) > 1024) return denied('report-size-or-type');
  if (!exact(statement,[...names,'reportDigest']) || !names.every(k => statement[k] === fixtureScope[k])) return denied('scope-mismatch');
  if (reportDigest(reportText) !== statement.reportDigest) return denied('digest-mismatch');
  if (typeof signature !== 'string' || signature.length !== 86) return denied('signature-invalid');
  const bytes = Buffer.from(signature,'base64url');
  if (bytes.length !== 64 || bytes.toString('base64url') !== signature ||
      !await subtle.verify('Ed25519',pinnedKey,bytes,statementBytes(statement))) return denied('signature-invalid');

  let result;
  try {
    const report = JSON.parse(reportText);
    if (!exact(report,['inputs','claimedScore']) || !Number.isInteger(report.claimedScore) ||
        report.claimedScore < 0 || report.claimedScore > 100) throw new TypeError('report-schema');
    result = evaluate('recovery',report.inputs);
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
    return {simulatedGrant:false,provenance:'verified-local',replay:'invalid-input',reason:'report-schema'};
  }
  return {simulatedGrant:result.passed,provenance:'verified-local',replay:result.passed ? 'passed' : 'failed',checks:result.checks};
}

// Local fixture authoring helper. Keys exist only in memory.
export async function createFixtureSigner() {
  const keys = await subtle.generateKey('Ed25519',false,['sign','verify']);
  return {
    publicKey: keys.publicKey,
    async sign(reportText, scope = fixtureScope) {
      const statement = {...scope,reportDigest:reportDigest(reportText)};
      const signature = await subtle.sign('Ed25519',keys.privateKey,statementBytes(statement));
      return {reportText,statement,signature:Buffer.from(signature).toString('base64url')};
    }
  };
}
