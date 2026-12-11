import {exportRecipe} from './portable/export.mjs'

const byId = id => document.getElementById(id)
let generation = 0
export function clearDownloads() {
  generation++
  byId('exports').hidden = true
  for (const id of ['json-download', 'skill-download']) {
    const link = byId(id)
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href)
    link.removeAttribute('href')
    link.hidden = true
  }
  byId('export-info').textContent = ''
}
function download(id, filename, contents, type) {
  const link = byId(id)
  link.href = URL.createObjectURL(new Blob([contents], {type}))
  link.download = filename
  link.hidden = false
}

export async function showDownloads(recipe, receipt) {
  clearDownloads()
  const ticket = generation
  try {
    const {json, skill} = await exportRecipe(recipe)
    if (ticket !== generation) return
    download('json-download', 'agenturers-'+recipe.templateId+'.json', json, 'application/json')
    const info = byId('export-info')
    function line(message) {
      const p = document.createElement('p')
      p.textContent = message
      info.append(p)
    }
    line('JSON preserves all approved fields, provenance and the card revision.')
    if (receipt.needsSetup.length) line('Needs setup on the receiving host: '+receipt.needsSetup.join(', ')+'.')
    if (receipt.unsupported.length) line('Unsupported here: '+receipt.unsupported.join(', ')+'.')
    if (skill.text) {
      line('Skill name: '+skill.name+'. Kept on reimport: '+skill.kept.join(', ')+'.')
      const differences = {
        name:'The name becomes '+skill.name+'.',
        examples:'Examples are omitted.',
        capabilities:'Capability declarations are omitted.',
        primaryClass:'The class override is omitted. Reimport infers the class and move from the summary.',
        revision:'Reimport computes a new revision from the converted fields.',
      }
      for (const field of skill.changed) line(differences[field])
      download('skill-download', 'SKILL.md', skill.text, 'text/markdown')
    } else line(skill.reason)
  } catch {
    if (ticket !== generation) return
    byId('export-info').textContent = 'Export unavailable. Review the recipe again.'
  }
  byId('exports').hidden = false
}
