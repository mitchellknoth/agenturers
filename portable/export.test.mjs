import test from 'node:test'
import assert from 'node:assert/strict'
import {previewTemplate} from '../client/portable/index.mjs'
import {exportRecipe} from '../client/portable/export.mjs'

const raw = {schemaVersion:'0.1', templateId:'finch-1', name:'Paper Finch', summary:'Organize notes.',
  instructions:'Group notes.\n\n  Keep indentation.\n', examples:['Three groups.'],
  primaryClass:'Defense', capabilities:[{id:'calendar', required:false}],
  provenance:{author:'A "quoted" name', license:'MIT'}}
const preview = (recipe) => previewTemplate({format:'json', text:JSON.stringify(recipe)})

test('approved JSON exactly round-trips the recipe, projection and receipt', async () => {
  const original = await preview(raw)
  const output = await exportRecipe(original.recipe)
  assert.deepEqual(await previewTemplate({format:'json',text:output.json}), original)
  assert.deepEqual(Object.keys(JSON.parse(output.json)),Object.keys(original.recipe))
})
test('native Skill reimports each kept field and discloses every lossy field', async () => {
  const original = await preview(raw)
  const {skill} = await exportRecipe(original.recipe)
  const restored = await previewTemplate({format:'skill', text:skill.text})
  for (const field of skill.kept) assert.deepEqual(restored.recipe[field], original.recipe[field], field)
  assert.equal(restored.recipe.name, 'paper-finch')
  assert.deepEqual(skill.changed.sort(), ['name','examples','capabilities','primaryClass','revision'].sort())
  assert.deepEqual(restored.receipt.activeBindings,[])
})
test('required capability blocks lossy Skill export and flagged input blocks all exports', async () => {
  const original = await preview({...raw, capabilities:[{id:'calendar',required:true}]})
  const output = await exportRecipe(original.recipe)
  assert.equal(output.skill.text, undefined)
  assert.match(output.skill.reason, /required capability/i)
  await assert.rejects(exportRecipe({...raw, instructions:'password=synthetic-only'}), {code:'sensitive-content'})
})

test('Skill frontmatter escapes Unicode noncharacters in YAML scalars', async () => {
  const recipe = {...raw, summary:'Notes\uFFFEhere', provenance:{author:'A\uFFFFZ'}}
  const {skill} = await exportRecipe((await preview(recipe)).recipe)
  assert.ok(skill.text.includes('Notes\\ufffehere'))
  assert.ok(skill.text.includes('A\\uffffZ'))
  const restored = (await previewTemplate({format:'skill',text:skill.text})).recipe
  assert.equal(restored.summary, recipe.summary)
  assert.deepEqual(restored.provenance, recipe.provenance)
})
