import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {previewTemplate} from '../../client/portable/index.mjs'
import {exportRecipe} from '../../client/portable/export.mjs'

test('SDK stdio preview preserves the game projection and reports conversion losses', async t => {
  const transport = new StdioClientTransport({
    command:process.execPath,args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],stderr:'pipe'
  })
  const client = new Client({name:'synthetic-proof',version:'1'})
  let stderr = ''
  transport.stderr.on('data', data => { stderr += data })
  t.after(() => client.close())
  await client.connect(transport)
  const {tools} = await client.listTools()
  assert.deepEqual(tools.map(tool => tool.name),['preview_template'])
  assert.deepEqual(tools[0].annotations,{
    readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false
  })
  const call = args => client.callTool({name:'preview_template',arguments:args})
  const input = {format:'paste',name:'paper-finch',summary:'Guard fictional exhibit cards.',
    text:'Sort the fictional exhibit cards by title.\nCheck each fictional caption for a missing word.'}
  const preview = await call(input)
  const expected = await previewTemplate(input)
  assert.deepEqual(preview.structuredContent,expected)
  assert.deepEqual(JSON.parse(preview.content[0].text),expected)
  assert.equal(expected.card.move,'guard')
  const exported = await exportRecipe(expected.recipe)
  for (const [format,text] of [['json',exported.json],['skill',exported.skill.text]]) {
    assert.deepEqual((await call({format,text})).structuredContent,expected)
  }
  const declared = {...expected.recipe,capabilities:[
    {id:'calendar',required:false},{id:'inspect-captions',required:true}
  ]}
  delete declared.revision
  const result = await call({format:'json',text:JSON.stringify(declared)})
  assert.deepEqual(result.structuredContent.receipt,{
    kept:['name','summary','instructions','capabilities'],needsSetup:['calendar'],
    unsupported:['inspect-captions'],activeBindings:[],activationBlocked:true
  })

  const marker = 'synthetic-private-marker'
  for (const args of [{...input,text:'password='+marker},{...input,[marker]:1},
    {...input,format:marker},{format:'paste',text:'é'.repeat(32769)},
    {format:'json',text:'{"duplicate":0,"duplicate":1}'},
    {format:'json',text:exported.json,name:marker},
    {format:'skill',text:'file:///private/'+marker}]) {
    const rejected = await call(args)
    assert.deepEqual(rejected,{isError:true,content:[{type:'text',text:'Invalid preview request.'}]})
  }
  assert.deepEqual((await call(input)).structuredContent,expected)
  assert.equal(stderr,'')
})
