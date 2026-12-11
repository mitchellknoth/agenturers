import {openGuestMatch} from './guest-match.mjs'
import {clearDownloads, showDownloads, keepMatchDownload} from './downloads.mjs'
import {clearPractice, selectPracticeCard} from './practice.mjs'
import {describeMove} from './board.mjs'
import { maxSourceBytes, previewTemplate } from './portable/index.mjs'

const byId = id => document.getElementById(id)
const say = message => { byId('status').textContent = message }
const sample = {
  schemaVersion: '0.1', templateId: 'paper-finch', name: 'Paper Finch',
  summary: 'Organize scattered notes into a short brief.',
  instructions: 'Group related notes. Give each group a heading and suggest a next step.',
  examples: [], provenance: {},
  capabilities: [{id: 'calendar', required: false}, {id: 'reminders', required: false}],
}

let generation = 0
let original
let current
let approvedCard = null

// Read in this document only. The recipe never enters the board handoff.
export function getApprovedCard() {
  return structuredClone(approvedCard)
}

function invalidate() {
  byId('hosted').hidden = true
  byId('retain').checked = false
  clearDownloads()
  clearPractice()
  approvedCard = null
  generation++
  current = undefined
  byId('approve').disabled = true
  byId('card').hidden = byId('transfer').hidden = true
  byId('manifest').textContent = ''
  return generation
}
function reset() {
  invalidate()
  original = undefined
  byId('review').hidden = true
  for (const id of ['name', 'summary', 'role']) byId(id).value = ''
  for (const id of ['instructions', 'card-name', 'move', 'class', 'stats', 'kept',
    'setup', 'unsupported', 'activation']) byId(id).textContent = ''
  say('Choose material to preview.')
}
function show(result) {
  current = result
  const {recipe, card, receipt} = result
  byId('manifest').textContent = JSON.stringify(recipe, null, 2)
  byId('card-name').textContent = card.name
  byId('class').textContent = card.primaryClass + ' · Common. ' + card.classReason
  byId('move').textContent = 'Signature move · ' + card.move + ' · ' + describeMove(card.move)
  byId('stats').textContent = Object.entries(card.stats).map(([key,value]) => key + ' ' + value).join(' · ')
  byId('kept').textContent = receipt.kept.join(', ')
  const describe = ids => ids.map(id => {
    const capability = recipe.capabilities.find(item => item.id === id)
    return id + (capability.required ? ' (required)' : ' (optional)')
  })
  byId('setup').textContent = describe(receipt.needsSetup).join(', ') || 'None'
  byId('unsupported').textContent = [...describe(receipt.unsupported), 'Credentials', 'private memory'].join(', ')
  byId('activation').textContent = receipt.activationBlocked
    ? 'Host activation blocked. A required capability is unresolved. Private card review is available.'
    : 'No tools connected. Approval keeps this preview in this tab.'
  byId('review').hidden = byId('card').hidden = byId('transfer').hidden = false
  byId('approve').disabled = false
  say('Ready for private approval.')
}
function report(error) {
  // A1 diagnostics contain only known codes and field locations.
  say('Cannot preview. ' + (error.code && error.field ? error.code + ' (' + error.field + ').' : 'Check the source and try again.'))
}
async function importSource(read) {
  reset()
  const ticket = generation
  try {
    const result = await previewTemplate(await read())
    if (ticket !== generation) return
    original = result.recipe
    byId('name').value = original.name
    byId('summary').value = original.summary
    byId('role').value = original.primaryClass || ''
    byId('instructions').textContent = original.instructions
    show(result)
  } catch (error) {
    if (ticket === generation) report(error)
  }
}
async function correct() {
  if (!original) return
  const ticket = invalidate()
  const recipe = {...original, name: byId('name').value, summary: byId('summary').value}
  delete recipe.revision
  if (byId('role').value) recipe.primaryClass = byId('role').value
  else delete recipe.primaryClass
  try {
    const result = await previewTemplate({format:'json', text:JSON.stringify(recipe)})
    if (ticket === generation) show(result)
  } catch (error) {
    if (ticket === generation) report(error)
  }
}

byId('source').oninput = reset
byId('paste').onclick = () => importSource(() => ({format:'paste', text:byId('source').value}))
byId('sample').onclick = () => {
  byId('source').value = ''
  importSource(() => ({format:'json', text:JSON.stringify(sample)}))
}
byId('file').onchange = () => {
  const files = Array.from(byId('file').files)
  byId('file').value = byId('source').value = ''
  importSource(async () => {
    const [file] = files
    const format = file?.name.toLowerCase() === 'skill.md' ? 'skill' :
      file?.name.toLowerCase().endsWith('.json') ? 'json' : undefined
    if (files.length !== 1 || !format) throw {code:'unsupported-file', field:'source'}
    if (file.size > maxSourceBytes) throw {code:'invalid-source-size', field:'source'}
    const text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer())
    return {format, text}
  })
}
for (const id of ['name', 'summary', 'role']) byId(id).oninput = correct
byId('approve').onclick = () => {
  if (!current) return
  approvedCard = current.card
  byId('hosted').hidden = false
  selectPracticeCard(getApprovedCard())
  showDownloads(current.recipe, current.receipt)
  byId('approve').disabled = true
  say('Approved privately for this page visit. No tools connected.')
}

byId('open-match').onclick = () => {
  if (!approvedCard) return
  try {
    openGuestMatch(approvedCard, byId('retain').checked ? current.recipe : null)
    keepMatchDownload(current.recipe)
  }
  catch (error) { say(error.message) }
}
