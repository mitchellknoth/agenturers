export function matchesScope(payload, expected) {
  return typeof expected?.subject === 'string' && typeof expected.trialId === 'string' &&
    payload.subject === expected.subject && payload.trialId === expected.trialId;
}
