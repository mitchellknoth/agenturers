import {previewTemplate} from './index.mjs'

function skillText(recipe, name) {
  // Keep YAML-sensitive Unicode line breaks and controls inside quoted scalars.
  const quote = value => JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029\ufffe\uffff]/g,
    char => '\\u'+char.charCodeAt(0).toString(16).padStart(4,'0'))
  const header = ['---', 'name: '+quote(name), 'description: '+quote(recipe.summary)]
  if (recipe.provenance.license) header.push('license: '+quote(recipe.provenance.license))
  header.push('metadata:', '  agenturers-template-id: '+quote(recipe.templateId))
  if (recipe.provenance.author) header.push('  author: '+quote(recipe.provenance.author))
  return [...header, '---', recipe.instructions].join('\n')
}

async function convertSkill(recipe) {
  if (recipe.capabilities.some(cap => cap.required))
    return {reason:'A required capability cannot be declared in this Skill format. Use JSON to preserve it.'}
  const name = recipe.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
  if (!name || name.length > 64)
    return {reason:'Choose a name that converts to a 1–64 character Skill slug, or download JSON.'}
  const text = skillText(recipe, name)
  let restored
  try {
    restored = (await previewTemplate({format:'skill', text})).recipe
  } catch {
    return {reason:'This conversion exceeds the supported Skill format. Download JSON to keep the recipe.'}
  }
  // Report the fields this exact file will restore, including derived identity.
  const kept = [], changed = []
  for (const field of Object.keys(recipe)) {
    const same = JSON.stringify(recipe[field]) === JSON.stringify(restored[field])
    if (same) kept.push(field)
    else changed.push(field)
  }
  return {text, name, kept, changed}
}

export async function exportRecipe(approved) {
  const {recipe} = await previewTemplate({format:'json', text:JSON.stringify(approved)})
  return {json:JSON.stringify(recipe), skill:await convertSkill(recipe)}
}
