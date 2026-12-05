const modes = ['casual', 'standard-ranked', 'guild'];
const loaners = ['loaner-damage', 'loaner-shield'];
const earned = ['frontend', 'backend', 'hybrid'];
const ruleset = 'guild-enhancements-v1';
const id = value => typeof value === 'string' && value.length > 0 && value === value.trim();

function accepts(grant, subject, capability, now) {
  return grant?.kind === 'authenticated-evidence' && grant.status === 'active'
    && grant.scope === 'guild-enhancement' && grant.capability === capability
    && grant.playerId === subject.playerId && grant.agentId === subject.agentId
    && grant.revision === subject.revision && id(grant.receiptId)
    && Number.isSafeInteger(grant.validFrom) && Number.isSafeInteger(grant.expiresAt)
    && grant.validFrom <= now && now < grant.expiresAt;
}

// Construct once with the server-owned verifier. Caller supplies server match context.
export function createLoadoutService(verifier) {
  return Object.freeze({
    async pin({matchId, playerId, agentId, revision, mode, equipped, now}) {
      if (![matchId, playerId, agentId, revision].every(id) || !modes.includes(mode)
          || !Number.isSafeInteger(now)) throw new TypeError('Invalid match context');
      const subject = {playerId, agentId, revision};
      const proofIds = [];
      let slot = null;
      if (mode === 'guild') {
        slot = equipped === undefined ? 'loaner-shield' : equipped;
        if (!loaners.includes(slot) && !earned.includes(slot)) throw new Error('Invalid Guild slot');
        if (earned.includes(slot)) {
          const grants = await verifier?.lookup?.(Object.freeze({...subject, scope: 'guild-enhancement', now}));
          const needs = slot === 'hybrid' ? ['frontend', 'backend'] : [slot];
          if (!Array.isArray(grants)) throw new Error('Ineligible Guild slot');
          // Conflicting claims for one evidence ID cannot establish distinct disciplines.
          const front = grants.filter(g => accepts(g, subject, 'frontend', now)).map(g => g.receiptId);
          const back = grants.filter(g => accepts(g, subject, 'backend', now)).map(g => g.receiptId);
          for (const cap of needs) {
            const [candidates, conflicts] = cap === 'frontend' ? [front, back] : [back, front];
            const selected = candidates.filter(x => !conflicts.includes(x)).sort()[0];
            if (!selected) throw new Error('Ineligible Guild slot');
            proofIds.push(selected);
          }
        }
      }
      return Object.freeze({matchId, ...subject, mode, slot, createdAt: now, ruleset,
        rated: false, proofIds: Object.freeze(proofIds)});
    },
  });
}

// Replay only authoritative ordered match events and the stored server pin.
export function replay(pin, actions) {
  if (pin.ruleset !== ruleset || !modes.includes(pin.mode)) throw new Error('Unsupported match pin');
  const seen = new Map();
  let remaining = pin.mode === 'guild' && [...loaners, ...earned].includes(pin.slot) ? 1 : 0;
  const events = [];
  for (const {actionId, actionKind} of actions) {
    if (!id(actionId) || !id(actionKind)) throw new TypeError('Invalid action');
    if (seen.has(actionId)) {
      if (seen.get(actionId) !== actionKind) throw new Error('Conflicting action retry');
      continue;
    }
    seen.set(actionId, actionKind);
    let damage = 0;
    let shield = 0;
    if (remaining && actionKind === 'setup-hit') {
      if (['frontend', 'loaner-damage'].includes(pin.slot)) damage = 2;
      if (pin.slot === 'hybrid') damage = 1;
    }
    if (remaining && actionKind === 'intercept') {
      if (['backend', 'loaner-shield'].includes(pin.slot)) shield = 2;
      if (pin.slot === 'hybrid') shield = 1;
    }
    if (damage || shield) remaining--;
    events.push({actionId, actionKind, damage, shield});
  }
  return {remaining, events};
}
