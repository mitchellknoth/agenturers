import test from 'node:test'
import assert from 'node:assert/strict'
import { previewTemplate } from '../client/portable/index.mjs'

const body = 'Organize notes into a checklist.\n\n```text\n---\n```'
const json = recipe => previewTemplate({format:'json', text:JSON.stringify(recipe)})
const skill = (instructions, extra = '') => previewTemplate({
  format:'skill', text:'---\nname: paper-finch\ndescription: Organize notes.\n'+extra+'---\n'+instructions
})
const paste = () => previewTemplate({format:'paste', text:body, name:'paper-finch', summary:'Organize notes.'})

test('equivalent independent paste, native Skill and neutral JSON yield the same versioned card', async () => {
  const a = await paste()
  const b = await skill(body)
  const c = await json({schemaVersion:'0.1', templateId:a.recipe.templateId, name:'paper-finch',
    summary:'Organize notes.', instructions:body, examples:[], capabilities:[], provenance:{}})
  assert.deepEqual(a.recipe,b.recipe)
  assert.deepEqual(c.recipe,b.recipe)
  assert.deepEqual(a.card,c.card)
  assert.equal(a.card.primaryClass,'Utility')
  assert.equal(a.card.move,'mark')
  assert.deepEqual(Object.keys(a.card.stats),['power','guard','speed','insight','focus'])
  assert.equal(a.card.rulesVersion,'hollow-card-v1')
  assert.deepEqual(a.receipt.activeBindings,[])
  assert.equal(a.recipe.instructions,body)
  assert(!Object.values(a.card).includes(body))
  assert.deepEqual((await json(a.recipe)).card,a.card)
})

test('native body edits preserve a declared ID and take precedence over any stale revision or sidecar', async () => {
  const first = await paste()
  const second = await previewTemplate({format:'skill',
    text:'---\nname: paper-finch\ndescription: Organize notes.\nmetadata:\n  agenturers-template-id: '+first.recipe.templateId+'\n---\nUpdated draft.',
    sidecar:first.recipe})
  assert.equal(first.recipe.templateId, second.recipe.templateId)
  assert.notEqual(first.recipe.revision, second.recipe.revision)
  assert.equal(second.recipe.instructions,'Updated draft.')
})

test('declared capabilities report transfer loss and block required setup without granting a binding', async () => {
  const base = (await paste()).recipe
  const capabilities = [{id:'calendar',required:true},{id:'unknown-tool',required:false}]
  const result = await json({...base,revision:undefined,capabilities,provenance:{author:'Finch Studio',license:'MIT'}})
  assert.deepEqual(result.recipe.provenance,{author:'Finch Studio',license:'MIT'})
  assert.deepEqual(result.receipt.needsSetup,['calendar'])
  assert.deepEqual(result.receipt.unsupported,['unknown-tool'])
  assert.equal(result.receipt.activationBlocked,true)
  assert.deepEqual(result.receipt.activeBindings,[])
  assert.ok(result.receipt.kept.includes('instructions'))
  assert.equal(result.card.move,'mark')
  const optional = await json({...base,revision:undefined,capabilities:[{id:'unknown-tool',required:false}]})
  assert.equal(optional.receipt.activationBlocked,false)
  assert.equal((await json({...base,revision:undefined,capabilities:[{id:'unknown-tool',required:true}]})).receipt.activationBlocked,true)
})

test('native frontmatter imports explicit author and license without executing code fences', async () => {
  const result = await skill(body,'license: MIT\nmetadata:\n  author: "Finch Studio"\n')
  assert.deepEqual(result.recipe.provenance,{author:'Finch Studio',license:'MIT'})
  assert.equal(result.recipe.instructions,body)
})

test('reviewed metadata retains identity while revision and pinned class change deterministically', async () => {
  const {recipe,card} = await paste()
  const corrected = {...recipe,revision:undefined,name:'Renamed',primaryClass:'Defense'}
  const a = await json(corrected)
  assert.equal(a.card.templateId,card.templateId)
  assert.notEqual(a.card.revision,card.revision)
  assert.equal(a.card.move,'guard')
  assert.deepEqual((await json(corrected)).card,a.card)
  const {card:longer} = await json({...corrected,instructions:'More words. '.repeat(80)})
  assert.deepEqual(a.card.stats,longer.stats)
  assert.equal(a.card.move,longer.move)
  assert.equal((await json({...corrected,primaryClass:'Offense'})).card.move,'strike')
})

test('rejects unsafe and malformed material with bounded diagnostics and no preview product', async () => {
  const {recipe} = await paste()
  const marker = 'synthetic-never-echo'
  const cases = [
    [{format:'paste',text:'api_key = '+marker},'sensitive-content'],
    [{format:'paste',text:'PK\u0003\u0004'+marker},'binary-content'],
    [{format:'paste',text:'😀'.repeat(17000)},'invalid-source-size'],
    [{format:'zip',text:marker},'unsupported-format'],
    [{format:'paste',text:'Read https://example.invalid/'+marker},'external-reference'],
    [{format:'paste',text:'Read [notes](resources/'+marker+'.md)'},'external-reference'],
    [{format:'paste',text:'Read scripts/example.py first.'},'external-reference'],
    [{format:'skill',text:'---\nname: slug\ndescription: good\nallowed-tools: Run\n---\n'+marker},'unsupported-skill-field'],
    [{format:'json',text:JSON.stringify({...recipe,schemaVersion:'1.0'})},'unsupported-version'],
    [{format:'json',text:JSON.stringify({...recipe,[marker]:true})},'unsupported-fields'],
    [{format:'json',text:JSON.stringify({...recipe,instructions:marker})},'revision-mismatch'],
    [{format:'json',text:JSON.stringify({...recipe,provenance:{author:'Bearer '+marker+'12345'}})},'sensitive-content'],
    [{format:'json',text:'{"name":"'+marker+'",'+JSON.stringify(recipe).slice(1)},'duplicate-json-field'],
  ]
  for (const [source,code] of cases) {
    await assert.rejects(previewTemplate(source),error => {
      assert.equal(error.code,code)
      assert.ok(![error.message,JSON.stringify(error)].join('').includes(marker))
      return true
    })
  }
})

test('preserves meaningful whitespace in native instructions across formats and pins the hash algorithm', async () => {
  const first = await paste()
  assert.equal(first.recipe.templateId,'tpl-9ae1ed1226c279806f0e0d2c1bb1d4c9f548e8ff126d4db279c7f82974facc55')
  assert.equal(first.recipe.revision,'28687bdd51ff08beff09fc0c0a6db51286f5399b02c7fb7a4391866a70259b59')
  const indented = '    First code block\n\nA line break  \ncontinued.\n'
  const result = await skill(indented.replaceAll('\n','\r\n'))
  assert.equal(result.recipe.instructions,indented)
  assert.equal((await json(result.recipe)).recipe.instructions,indented)
})

test('accepts only unambiguous single-line string fields in the native frontmatter subset', async () => {
  const native = name => previewTemplate({format:'skill',text:'---\nname: '+name+'\ndescription: Good.\n---\nUse it.'})
  await assert.rejects(native('true'),{code:'unsupported-skill-scalar'})
  assert.equal((await native('"true"')).recipe.name,'true')
  await assert.rejects(skill(body,'metadata:\n  template: ../bundled.md\n'),{code:'unsupported-skill-metadata'})
})

test('blocks attachment and asset references in ordinary instructions', async () => {
  for (const text of ['Use the attached budget.xlsx', 'Review logo.png before drawing.',
    'Use the attached sample.uncommonformat', 'Open the attachment “diagram.jpeg”.']) {
    await assert.rejects(previewTemplate({format:'paste',text}),{code:'external-reference'})
  }
})

test('enforces declared input lengths before trimming and canonicalizing fields', async () => {
  const {recipe} = await paste()
  await assert.rejects(json({...recipe,name:' '.repeat(128)+'a',revision:undefined}),{code:'invalid-text',field:'name'})
  await assert.rejects(json({...recipe,provenance:{author:'Finch'+' '.repeat(124)},revision:undefined}),{code:'invalid-text',field:'provenance'})
  await assert.rejects(json({...recipe,instructions:'a'.repeat(32767)+'\r\n',revision:undefined}),{code:'invalid-text',field:'instructions'})
})

test('keeps ordinary slash prose and long in-budget plain text', async () => {
  for (const instructions of ['Choose and/or combine the two summaries.', 'a'.repeat(32768)]) {
    assert.equal((await previewTemplate({format:'paste',text:instructions})).recipe.instructions,instructions)
  }
})

test('distinguishes extensionless files with explicit file cues from slash-separated options', async () => {
  await assert.rejects(previewTemplate({format:'paste',text:'Read the file templates/outline before answering.'}),
    {code:'external-reference'})
  const text = 'Include yes/no options in the reply.'
  assert.equal((await previewTemplate({format:'paste',text})).recipe.instructions,text)
})
