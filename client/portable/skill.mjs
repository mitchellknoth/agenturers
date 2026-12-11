import { fail } from './guards.mjs'

function scalar(input) {
  const value = input.trim()
  if (value.startsWith('"')) {
    try { const parsed = JSON.parse(value); if (typeof parsed === 'string') return parsed } catch {}
    fail('unsupported-skill-scalar')
  }
  if (/^'(?:[^']|'')*'$/.test(value)) return value.slice(1,-1).replace(/''/g,"'")
  if (!value || /^[\[\]{}&*!|>@`"'%#?:,-]/.test(value) || /:\s|\s#/.test(value)) fail('unsupported-skill-scalar')
  // Reject plain values for which YAML readers may infer a non-string type.
  if (/^(?:true|false|yes|no|on|off|null|~|[-+]?[\d.][\w.:+ -]*|\.(?:inf|nan))$/i.test(value))
    fail('unsupported-skill-scalar')
  return value
}
export const basicRecipe = (name,summary,instructions) => ({
  schemaVersion:'0.1', name, summary, instructions, examples:[], capabilities:[], provenance:{},
})
export function readSkill(text) {
  const lines = text.replace(/\r\n?/g,'\n').split('\n')
  const end = lines.indexOf('---',1)
  if (lines[0] !== '---' || end < 1) fail('invalid-skill-header')
  const header = new Map(), metadata = new Map()
  let inMetadata = false
  for (const line of lines.slice(1,end)) {
    const match = /^(  )?([a-z][a-z0-9-]*):(?: (.*))?$/.exec(line)
    if (!match) fail('unsupported-skill-header')
    const [,indent,key,value] = match
    const target = indent ? metadata : header
    if (target.has(key)) fail('duplicate-skill-field')
    if (indent) {
      if (!inMetadata || !['agenturers-template-id','author'].includes(key)) fail('unsupported-skill-metadata')
    } else {
      inMetadata = key === 'metadata'
      if (!['name','description','license','metadata'].includes(key)) fail('unsupported-skill-field')
      if (inMetadata) {
        if (value) fail('unsupported-skill-metadata')
        header.set(key,true)
        continue
      }
    }
    target.set(key,scalar(value ?? ''))
  }
  const name = header.get('name')
  if (typeof name !== 'string' || name.length>64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) fail('invalid-skill-name','name')
  const raw = basicRecipe(name,header.get('description'),lines.slice(end+1).join('\n'))
  if (header.has('license')) raw.provenance.license = header.get('license')
  if (metadata.has('author')) raw.provenance.author = metadata.get('author')
  if (metadata.has('agenturers-template-id')) raw.templateId = metadata.get('agenturers-template-id')
  return raw
}
