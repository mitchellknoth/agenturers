// Pure, local preview. The caller owns any file picker, storage, or publication.
import { basicRecipe, readSkill } from './skill.mjs'
import { checkText, fail, readJson } from './guards.mjs'

const encoder = new TextEncoder()
export const maxSourceBytes = 64 * 1024
const idPattern = /^[a-z0-9][a-z0-9-]{0,79}$/
const classes = {
  Offense: {move:'strike', stats:[5,2,3,2,3]},
  Defense: {move:'guard', stats:[2,5,2,3,3]},
  Utility: {move:'mark', stats:[2,2,4,4,3]},
}
function record(value, keys, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.includes(key))) fail('unsupported-fields',field)
  return value
}
function string(value, limit, field) {
  if (typeof value !== 'string' || value.length > limit * 2 || [...value].length > limit)
    fail('invalid-text',field)
  const normalized = value.replace(/\r\n?/g,'\n')
  const text = ['instructions','examples'].includes(field) ? normalized : normalized.trim()
  if (!text.trim()) fail('invalid-text',field)
  checkText(text,field)
  return text
}
function list(value, limit, field) {
  if (!Array.isArray(value) || value.length > limit) fail('invalid-list',field)
  return value
}

function normalize(raw) {
  record(raw,['schemaVersion','templateId','revision','name','summary','instructions','examples',
    'capabilities','provenance','primaryClass'],'recipe')
  if (raw.schemaVersion !== '0.1') fail('unsupported-version','schemaVersion')
  const provenance = record(raw.provenance,['author','license'],'provenance')
  const normalized = {
    schemaVersion:'0.1',
    name:string(raw.name,128,'name'),
    summary:string(raw.summary,1024,'summary'),
    instructions:string(raw.instructions,32768,'instructions'),
    examples:list(raw.examples,16,'examples').map(example => string(example,2048,'examples')),
    capabilities:list(raw.capabilities,16,'capabilities').map(item => {
      record(item,['id','required'],'capabilities')
      if (typeof item.id !== 'string' || !idPattern.test(item.id) || typeof item.required !== 'boolean')
        fail('invalid-capability','capabilities')
      checkText(item.id,'capabilities')
      return {id:item.id,required:item.required}
    }),
    provenance:{},
  }
  for (const key of ['author','license']) {
    if (Object.hasOwn(provenance,key)) normalized.provenance[key] = string(provenance[key],128,'provenance')
  }
  if (Object.hasOwn(raw,'primaryClass')) {
    if (typeof raw.primaryClass !== 'string' || !Object.hasOwn(classes,raw.primaryClass)) fail('invalid-class','primaryClass')
    normalized.primaryClass = raw.primaryClass
  }
  normalized.capabilities.sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  if (new Set(normalized.capabilities.map(c => c.id)).size !== normalized.capabilities.length)
    fail('duplicate-capability','capabilities')
  return normalized
}
async function digest(data) {
  const bytes = await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(data)))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('')
}
function project(recipe) {
  const description = recipe.summary
  let suggestion = 'Utility'
  if (/\b(defend|defense|guard|protect|shield)\b/i.test(description)) suggestion = 'Defense'
  else if (/\b(attack|strike|offense|damage)\b/i.test(description)) suggestion = 'Offense'
  const primaryClass = recipe.primaryClass ?? suggestion
  const {move,stats} = classes[primaryClass]
  const classReason = recipe.primaryClass ? 'Selected by the creator.' :
    suggestion === 'Defense' ? 'The summary describes protection.' :
    suggestion === 'Offense' ? 'The summary describes direct damage.' : 'Support is the default role.'
  return {
    templateId:recipe.templateId, revision:recipe.revision, rulesVersion:'hollow-card-v1',
    name:recipe.name, primaryClass, classReason, move,
    stats:Object.fromEntries(['power','guard','speed','insight','focus'].map((key,i) => [key,stats[i]])),
  }
}
export async function previewTemplate({format,text,name = 'Imported agent',summary = 'Reusable instructions.'}) {
  if (!['json','skill','paste'].includes(format)) fail('unsupported-format')
  if (typeof text !== 'string' || text.length>maxSourceBytes || encoder.encode(text).length>maxSourceBytes) fail('invalid-source-size')
  let raw
  if (format === 'json') {
    raw = readJson(text)
    if (!raw || !Object.hasOwn(raw,'templateId')) fail('missing-id','templateId')
  } else if (format === 'skill') raw = readSkill(text)
  else raw = basicRecipe(name,summary,text)
  const normalized = normalize(raw)
  const templateId = Object.hasOwn(raw,'templateId') ? raw.templateId : 'tpl-'+await digest(normalized)
  if (typeof templateId !== 'string' || !idPattern.test(templateId)) fail('invalid-id','templateId')
  checkText(templateId,'templateId')
  const revision = await digest({templateId,...normalized})
  if (Object.hasOwn(raw,'revision') && raw.revision !== revision) fail('revision-mismatch','revision')
  const recipe = {templateId,revision,...normalized}
  if (encoder.encode(JSON.stringify(recipe)).length > maxSourceBytes) fail('invalid-source-size')
  const needsSetup = [], unsupported = []
  for (const capability of recipe.capabilities) {
    // Calendar is a recognized declaration. Binding happens at the receiving host.
    const loss = capability.id === 'calendar' ? needsSetup : unsupported
    loss.push(capability.id)
  }
  return {
    recipe, card:project(recipe),
    receipt:{
      kept:['name','summary','instructions',
        ...(recipe.examples.length ? ['examples'] : []),
        ...(Object.keys(recipe.provenance).length ? ['provenance'] : []),
        ...(recipe.capabilities.length ? ['capabilities'] : []),
        ...(recipe.primaryClass ? ['primaryClass'] : [])],
      needsSetup, unsupported, activeBindings:[],
      activationBlocked:recipe.capabilities.some(capability => capability.required),
    },
  }
}
