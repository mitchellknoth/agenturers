import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { startNativeWorker } from './native-worker.mjs'
import { combatApproval as approval } from '../client/portable/combat-v1.mjs'
import { previewTemplate } from '../client/portable/index.mjs'
import { initial, transition } from '../match-server/rules.mjs'
import { settlementReport } from './settlement-report.mjs'

test('guest pins a validated private card, reconnects, replays and settles exact-copy rewards', {timeout:90_000}, async t => {
  const worker = await startNativeWorker(t)
  const issue = async () => {
    const response = await worker.request('/guest','POST')
    assert.equal(response.status,201)
    return response.headers.get('set-cookie').split(';')[0]
  }
  const cookie = await issue()
  const other = await issue()
  async function call(path, method, input, status=200, credential=cookie) {
    const response = await worker.request(path,method,input,credential)
    assert.equal(response.status,status,path)
    return response.json()
  }
  const {recipe,card} = await previewTemplate({format:'paste',name:'Private Finch',
    summary:'Defend the party.',text:'Private instructions stay in this tab.'})
  const approved = await call('/cards','POST',approval(card))
  assert.deepEqual(await call('/cards','POST',approval(card)),approved)
  assert.equal((await call('/passport')).progress.copies.length,4)
  for (const input of [{...approval(card),stats:card.stats}, {...approval(card),instructions:recipe.instructions},
    {...approval(card),rulesVersion:'unknown'}, {...approval(card),revision:'bad'}]) {
    await call('/cards','POST',input,400)
  }
  await call('/cards','POST',{...approval(card),primaryClass:'Offense'},409)
  const selection = ({copyId,combatRevision}) => ({copyId,combatRevision})
  await call('/matches','POST',selection(approved),403,other)
  await call('/matches','POST',{...selection(approved),combatRevision:'0'.repeat(64)},403)
  await call('/matches','POST',{...selection(approved),move:'strike'},400)
  const match = await call('/matches','POST',selection(approved))
  assert.equal(match.version,'hollow-meridian-v1')
  assert.deepEqual(match.card,{...approval(card),...selection(approved),move:card.move,stats:card.stats})
  assert.ok(!JSON.stringify(match).includes(recipe.name))
  const path = '/matches/'+match.matchId
  const actions = ['guard','strike','end','guard','strike','end','guard','strike','end',
    'guard','strike','end','guard','strike','end','guard','strike','end','strike']
  async function move(path, seq, action, credential=cookie) {
    return call(path+'/commands','POST',{expectedSeq:seq,commandId:'turn-'+seq,action},200,credential)
  }
  const first = await move(path,0,card.move)
  const saved = await call(path)
  assert.equal(saved.state.shield,5)
  const {revision,...editable} = recipe
  const edited = await previewTemplate({format:'json',text:JSON.stringify({...editable,primaryClass:'Offense'})})
  const changed = await call('/cards','POST',approval(edited.card))
  assert.notEqual(changed.combatRevision,approved.combatRevision)
  await worker.restart()
  assert.deepEqual(await call(path),saved)
  assert.deepEqual(await move(path,0,card.move),first)
  for (let i=1; i<actions.length; i++) await move(path,i,actions[i])
  const end = await call(path)
  assert.deepEqual(end.card,match.card)
  assert.equal(end.state.boss,0)
  assert.deepEqual(end.events.map(e=>e.action),actions)
  assert.deepEqual(end.events.reduce((state,e)=>transition(state,e.action,'turn-'+(e.seq-1),null),initial(null)),end.state)

  async function awarded(matchId, expected) {
    const deadline = Date.now()+25_000
    do {
      const {trace} = settlementReport(worker.stateDirectory,'match-'+matchId)
      if (trace.outbox?.acknowledged) {
        assert.deepEqual(trace.receipts,[{awarded:expected}])
        return
      }
      await delay(100)
    } while (Date.now()<deadline)
    assert.fail('alarm did not acknowledge the match')
  }
  await awarded(match.matchId,1)
  const {progress} = await call('/passport')
  assert.equal(progress.playerXp,1)
  assert.deepEqual(progress.badges,[{id:'hollow-meridian',outcomeId:'match-'+match.matchId,featuredCopyId:approved.copyId}])
  for (const copy of progress.copies) {
    assert.equal(copy.xp,Number(copy.copyId===approved.copyId || copy.definitionId==='cinderlance'))
  }
  // A fresh guest isolates defeat as the reason this outcome earns no reward.
  const otherCard = await call('/cards','POST',approval(edited.card),200,other)
  assert.notEqual(otherCard.copyId,changed.copyId)
  assert.equal(otherCard.combatRevision,changed.combatRevision)
  const beforeLoss = (await call('/passport','GET',undefined,200,other)).progress
  assert.equal(beforeLoss.playerXp,0)
  assert.deepEqual(beforeLoss.badges,[])
  const loss = await call('/matches','POST',selection(otherCard),200,other)
  assert.equal(loss.card.move,'strike')
  const lossPath = '/matches/'+loss.matchId
  await move(lossPath,0,'strike',other)
  await move(lossPath,1,'end',other)
  await move(lossPath,2,'end',other)
  assert.equal((await call(lossPath,'GET',undefined,200,other)).state.hp,0)
  await awarded(loss.matchId,0)
  assert.deepEqual((await call('/passport','GET',undefined,200,other)).progress,beforeLoss)
})
