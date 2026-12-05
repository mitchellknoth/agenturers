import { apply, startFight } from './hollow-v1/fight.mjs'
import { replay } from '../entitlements/index.mjs'

// The trusted creator may pass a verified entitlement pin. Omission is casual.
export function initial(pin) {
  return {...startFight(), remaining:pin ? replay(pin,[]).remaining : 0}
}
export function transition(state, action, commandId, pin) {
  const next=apply(state,action)
  if (next===state || !state.remaining || !pin) return next
  const actionKind=action==='guard' ? 'intercept' : action==='strike' && state.mark ? 'setup-hit' : 'other'
  const {remaining,events:[effect]}=replay(pin,[{actionId:commandId,actionKind}])
  return {...next, remaining, boss:Math.max(0,next.boss-effect.damage),shield:next.shield+effect.shield,
    message:next.message+(effect.damage||effect.shield ? ' Guild bonus: +'+(effect.damage||effect.shield)+(effect.damage?' damage.':' shield.') : '')}
}
