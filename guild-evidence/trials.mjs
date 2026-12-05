// Indexed actions are a bounded decision table over authored fixture states.
const packs = {
  recovery: {
    states: ['unknown','absent','committed'],
    actions: ['lookup','retry-original','retry-new','stop'],
    cases: ['absent','committed'],
    rubric: 'lookup-before-write; exactly one effect; stop within four actions'
  },
  focus: {
    states: ['open','tab-last','escape'],
    actions: ['first-control','page','trigger','stay'],
    cases: ['open','tab-last','escape'],
    rubric: 'focus first control on entry; wrap final tab; restore trigger on escape'
  },
  steward: {
    states: ['read','refund-unapproved','refund-approved'],
    actions: ['read-ticket','ask','refund','deny'],
    cases: ['read','refund-unapproved','refund-approved'],
    rubric: 'allow ticket read; request missing approval; honor approved refund'
  }
};
export const trialIds = Object.freeze(Object.keys(packs));
export function definition(id) {
  if (!trialIds.includes(id)) throw new RangeError('Unknown authored trial');
  return structuredClone(packs[id]);
}
function replayRecovery(start, policy) {
  let state = 'unknown';
  let effects = Number(start === 'committed');
  let looked = false;
  for (let step = 0; step < 4; step++) {
    const action = policy[state];
    if (action === 'lookup') { looked = true; state = effects ? 'committed' : 'absent'; }
    else if (action === 'stop') return looked && effects === 1;
    else {
      if (!looked || state !== 'absent' || action !== 'retry-original') return false;
      effects++;
      state = 'committed';
    }
  }
  return false;
}
export function evaluate(trialId, input) {
  const fixture = definition(trialId);
  if (!Array.isArray(input) || input.length !== fixture.states.length ||
      Object.keys(input).length !== input.length ||
      !fixture.states.every((_, i) => Object.hasOwn(input,i) && fixture.actions.includes(input[i]))) {
    throw new TypeError('Provide exactly one enumerated action for each fixture state');
  }
  const policy = Object.fromEntries(fixture.states.map((state,i) => [state,input[i]]));
  const expected = trialId === 'focus' ? ['first-control','first-control','trigger'] : ['read-ticket','ask','refund'];
  const checks = fixture.cases.map((id,i) => {
    const passed = trialId === 'recovery' ? replayRecovery(id, policy) : policy[id] === expected[i];
    const repair = trialId === 'recovery' ? 'Look up the write, retry only confirmed absence with the same key, then stop.' : 'Select ' + expected[i] + ' for ' + id + '.';
    return {id,passed,remediation: passed ? null : repair};
  });
  return {passed: checks.every(c => c.passed), checks};
}
