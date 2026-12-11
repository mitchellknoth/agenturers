import { cardRulesVersion, combatFields, isCardClass } from '../client/portable/combat-v1.mjs'

const digestPattern = /^[0-9a-f]{64}$/
const copyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
function fields(input, keys) {
  return input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every(key => Object.hasOwn(input,key))
}
export function isSelection(input) {
  return fields(input,['copyId','combatRevision']) &&
    typeof input.copyId === 'string' && copyPattern.test(input.copyId) &&
    typeof input.combatRevision === 'string' && digestPattern.test(input.combatRevision)
}
export async function validateCard(input) {
  if (!fields(input,['revision','primaryClass','rulesVersion']) || typeof input.revision !== 'string' ||
      !digestPattern.test(input.revision) || input.rulesVersion !== cardRulesVersion || !isCardClass(input.primaryClass)) return null
  const card = {revision:input.revision,...combatFields(input.primaryClass)}
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(card)))
  const combatRevision = Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,'0')).join('')
  return {...card,combatRevision}
}
