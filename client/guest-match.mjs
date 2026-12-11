import {combatApproval, cardRulesVersion, isCardClass} from './portable/combat-v1.mjs'

const key = 'agenturers.reviewed-match.v1'

export function openGuestMatch(card, recipe) {
  const destination = new URL('./#guest-match', location.href).href
  const tab = window.open('about:blank', '_blank')
  if (!tab) throw Error('Allow a new tab to open the guest match.')
  try {
    tab.opener = null
    tab.sessionStorage.setItem(key, JSON.stringify({
      approval:combatApproval(card), name:card.name, ...(recipe && {recipe}),
    }))
    tab.location.replace(destination)
  } catch {
    tab.close()
    throw Error('The match tab needs tab storage to recover moves after refresh.')
  }
}

export function readGuestMatch() {
  if (location.hash !== '#guest-match') return null
  try {
    const match = JSON.parse(sessionStorage.getItem(key))
    const approval = match?.approval
    if (approval?.rulesVersion === cardRulesVersion && isCardClass(approval.primaryClass) &&
        typeof approval.revision === 'string' && /^[0-9a-f]{64}$/.test(approval.revision) &&
        typeof match.name === 'string') return match
  } catch { /* Unavailable tab storage leaves the ordinary guest entry available. */ }
  return null
}

export function saveGuestMatch(match) {
  sessionStorage.setItem(key, JSON.stringify(match))
}
