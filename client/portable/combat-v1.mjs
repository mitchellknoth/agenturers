// Shared by local preview and the server. Each projection owns its stats object.
const classes = {
  Offense: {move:'strike', stats:[5,2,3,2,3]},
  Defense: {move:'guard', stats:[2,5,2,3,3]},
  Utility: {move:'mark', stats:[2,2,4,4,3]},
}
export const cardRulesVersion = 'hollow-card-v1'
export const isCardClass = value => typeof value === 'string' && Object.hasOwn(classes,value)
// Project the explicitly approved preview to the public /cards request.
export function combatApproval({revision,primaryClass,rulesVersion}) {
  return {revision,primaryClass,rulesVersion}
}
export function combatFields(primaryClass) {
  const {move,stats} = classes[primaryClass]
  return {primaryClass,rulesVersion:cardRulesVersion,move,
    stats:Object.fromEntries(['power','guard','speed','insight','focus'].map((key,i) => [key,stats[i]]))}
}
