export const enhancements = Object.freeze([
  Object.freeze({id: 'baseline', label: 'Guild loaner', description: '+2 shield on intercept.'}),
  Object.freeze({id: 'frontend', label: 'Frontend', description: '+2 damage on setup-hit.'}),
  Object.freeze({id: 'backend', label: 'Backend', description: '+2 shield on intercept.'}),
  Object.freeze({id: 'hybrid', label: 'Breadth', description: '+1 damage on setup-hit or +1 shield on intercept.'}),
]);

const fields = ['type', 'trialId', 'discipline', 'revision', 'version'];

function validReceipt(receipt, revision) {
  return receipt !== null && typeof receipt === 'object' && !Array.isArray(receipt)
    && Object.keys(receipt).length === fields.length && fields.every(key => Object.hasOwn(receipt, key))
    && receipt.type === 'demo-fixture' && receipt.version === 1 && receipt.revision === revision
    && typeof receipt.trialId === 'string' && receipt.trialId.length > 0
    && receipt.trialId.trim() === receipt.trialId
    && (receipt.discipline === 'frontend' || receipt.discipline === 'backend');
}

export function eligibleEnhancements(receipts, revision = 'foundry-v1') {
  const eligible = ['baseline'];
  if (revision !== 'foundry-v1' || !Array.isArray(receipts)) return eligible;
  const trials = new Map();
  for (const receipt of receipts) {
    if (!validReceipt(receipt, revision)) continue;
    const {trialId, discipline} = receipt;
    if (!trials.has(trialId)) trials.set(trialId, discipline);
    else if (trials.get(trialId) !== discipline) trials.set(trialId, null);
  }
  const tracks = new Set(trials.values());
  for (const track of ['frontend', 'backend']) {
    if (tracks.has(track)) eligible.push(track);
  }
  if (tracks.has('frontend') && tracks.has('backend')) eligible.push('hybrid');
  return eligible;
}

export function getModifier({mode, equipped, eligible, actionKind} = {}) {
  const result = {damage: 0, shield: 0};
  if (mode !== 'guild' || typeof equipped !== 'string' || !Array.isArray(eligible)
      || !eligible.includes(equipped)) return result;
  if (actionKind === 'setup-hit') {
    if (equipped === 'frontend') result.damage = 2;
    if (equipped === 'hybrid') result.damage = 1;
  } else if (actionKind === 'intercept') {
    if (equipped === 'backend' || equipped === 'baseline') result.shield = 2;
    if (equipped === 'hybrid') result.shield = 1;
  }
  return result;
}
