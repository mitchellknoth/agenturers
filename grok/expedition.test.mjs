import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseSeatGoal, seatAdvice, expeditionNotice, expeditionPlan, expeditionProgress, observedReturn, returnDraft } from './expedition.mjs'
import { pilots } from './pilots.mjs'

const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
const linked = (p) => ({ ...p, controlled: true, style: 'PRIVATE', label: 'PRIVATE' })
const self = { ...pilots[0], id, hp: 80, xp: 100, kills: 2, rev: 13, token: 'PRIVATE' }
const state = {
  self,
  party: [self, linked(pilots[1]), pilots[2], linked(pilots[3])],
  events: [{ id: '7', actor: id, action: 'assign' }],
}

test('draft only for linked seats and captain, using catalog data and one immutable starting point', () => {
  for (const p of pilots) {
    const hero = {
      ...self,
      ...p,
      style: 'PRIVATE',
      rev: Number.MAX_SAFE_INTEGER - 24,
      kills: Number.MAX_SAFE_INTEGER,
    }
    const start = pilots.indexOf(p)
    const group = [1, 2, 3].map((offset) => pilots[(start + offset) % pilots.length])
      .map(linked)
    const plan = expeditionPlan({ self: hero, party: [hero, ...group] })
    assert.equal(plan.orders.length, 4)
    const original = plan.orders.map(o => o.text)
    const normal = 'Weigh safe wins vs guest turns.'
    assert.ok(original.at(-1).includes(normal))
    chooseSeatGoal(plan, true)
    assert.deepEqual(plan.orders.map(o => o.text), original.map(t => t.replace(normal, seatAdvice)))
    chooseSeatGoal(plan, false)
    assert.deepEqual(plan.orders.map(o => o.text), original)
    chooseSeatGoal(plan, true)
    plan.locked = true
    chooseSeatGoal(plan, false)
    assert.ok(plan.orders.at(-1).text.includes(seatAdvice))
    assert.ok(!JSON.stringify(plan).includes('PRIVATE'))
    for (const { pilot, leader, text } of plan.orders) {
      assert.ok(text.length <= 1000, pilot.name + ' ' + text.length)
      assert.ok(text.includes(pilot.style))
      assert.ok(
        text.includes('captain="' + id + '" startRev=' + hero.rev + ' startKills=' + hero.kills),
      )
      assert.match(text, /await_party_turn.*ready.*ONE move.*finished.*32 waits/)
      assert.ok(text.includes('REPLAN error? Drop move, await anew (2 max).'))
      assert.ok(text.includes('Stop on mismatch/other error, finished, 4 straight waiting, 32 waits, +2 party kills, +24 rev or defeat.'))
      assert.match(text, /expectedHero.*rev=self.rev and expedition unchanged from ready/)
      assert.match(text, /expectedHero=own saved ID.*inspect_world.*own Watchfire signal.*charged Guard/)
      assert.doesNotMatch(text, /enter_world|PRIVATE/)
      assert.equal(text.includes('act_in_world'), leader)
      assert.equal(text.includes('companion_turn'), !leader)
      if (!leader) {
        assert.match(text, /record own XP and level/i)
        assert.match(text, /normal end.*inspect_world.*own expectedHero/i)
        assert.match(text, /personal.*separately.*captain/i)
        assert.match(text, /tactics\.assists by captain \+ played rev/)
      }
    }
  }
  assert.deepEqual(
    expeditionPlan(state).orders.map((o) => o.pilot.name),
    ['Ironwright', 'Runekeeper', 'Marshal'],
  )
})

test('reject unlinked parties, forged names, invalid counters and missing saves', () => {
  for (const bad of [
    null,
    undefined,
    [self, pilots[1]],
    [self, linked(self)],
    [self, linked({ name: 'LEAK' })],
    [pilots[3], linked(pilots[1])],
  ])
    assert.equal(expeditionPlan({ ...state, party: bad }), null)
  for (const values of [
    { id: 'p-bad' },
    { hp: 0 },
    { kills: '1' },
    { rev: 1.2 },
    { rev: -1 },
    { xp: NaN },
    { name: 'LEAK' },
  ])
    assert.equal(expeditionPlan({ ...state, self: { ...self, ...values } }), null)
})

// Model the complete public window, including the revision on either side of
// each turn. A separate set of tests covers partial or interrupted histories.
const historySince = (rev, moves) => Array.from({length: moves}, (_, i) => ({
  action: 'move', before: { rev: rev + i, kills: self.kills }, after: { rev: rev + i + 1, hp: 80 },
}))

test('party progress tracks captain cover, linked turns, shared credit, formation and cutoff', () => {
  const plan = expeditionPlan(state)
  const progress = (delta = {}, extra = {}) =>
    expeditionProgress(plan, { ...state, ...extra, self: { ...self, ...delta } })
  assert.equal(progress().acting, 'Marshal')
  assert.equal(progress({}, { battle: { slot: 2 } }).acting, 'Marshal')
  assert.deepEqual(progress({ rev: 15, xp: 125, kills: 3 }, { battle: { slot: 1 }, replay: historySince(self.rev, 2) }), {
    acting: 'Ironwright',
    wins: 1,
    moves: 2,
    xp: 25,
    end: '',
  })
  assert.equal(progress({ kills: 4 }).end, 'Two victories')
  assert.equal(progress({ rev: 37 }).end, 'Action limit reached')
  assert.equal(progress({ hp: 0 }).end, 'Party defeated')
  assert.equal(progress({}, { party: null }).end, 'Party changed')
  assert.equal(
    progress({}, { events: [{ id: '9', actor: id, action: 'assign' }] }).end,
    'Party changed',
  )
  assert.equal(progress({}, { events: [{ id: '9', actor: 'other', action: 'assign' }] }).end, '')
})

test('returning to a revived hero invalidates old drafts even if the current party looks unchanged', () => {
  const plan = expeditionPlan(state)
  const current = { ...state, self: { ...self, rev: 15 } }
  const death = { action: 'guard', after: { rev: 14, hp: 0 } }
  const revive = { action: 'rest', after: { rev: 15, hp: 12 } }
  const reassignment = { action: 'assign', after: { rev: 14, hp: 80 } }
  const progress = (replay) => expeditionProgress(plan, { ...current, replay })
  assert.equal(progress([death, revive]).end, 'Party defeated')
  assert.equal(progress([reassignment]).end, 'Party changed')
  assert.equal(progress([{ ...death, after: { rev: 13, hp: 0 } }, ...historySince(self.rev, 2)]).end, '')
})

test('return draft pins only a living field Marshal using public fields', () => {
  const field = {...state, self:{...self, level:3}, battle:null, town:null}
  const draft = returnDraft(field)
  assert.ok(draft.length <= 1000)
  assert.ok(draft.includes('expectedHero="' + self.id + '"'))
  assert.match(draft,/rev=13 and kills=2/)
  assert.doesNotMatch(draft,/PRIVATE|companion_turn|await_party_turn/)
  assert.match(draft,/approval for each move/)
  assert.match(draft,/8 moves/)
  assert.match(draft,/After EVERY move check same ID, same kills, rev advanced by one/)
  for (const change of [{town:'Cinderwatch'}, {town:'Dawnpost'}, {town:undefined}, {battle:{}},
    {battle:undefined}, {party:[]}, {self:{...field.self,level:2}}, {self:{...field.self,hp:0}},
    {self:{...field.self,name:'Glasswing'}}, {self:{...field.self,id:'invalid'}}])
    assert.equal(returnDraft({...field,...change}),null)
})

test('a return requires a witnessed cutoff and complete public history without an intervening run', () => {
  const plan = expeditionPlan(state)
  const check = (moves, wins, mutate = () => {}) => {
    const replay = historySince(self.rev, moves)
    const current = {...state, town:null, battle:null, replay,
      self:{...self, level:3, rev:self.rev+moves, kills:self.kills+wins}}
    mutate(current)
    return observedReturn(plan, current, expeditionProgress(plan,current))
  }
  assert.ok(check(24,1))
  assert.ok(check(4,2))
  assert.equal(check(4,1),null)
  assert.equal(check(25,2),null)
  assert.equal(check(4,2,s=>s.replay.pop()),null)
  assert.equal(check(4,2,s=>s.replay.at(-1).before.kills+=2),null)
  assert.equal(check(4,2,s=>s.replay[0].action='assign'),null)
})

test('captain training expires only drafts older than the public change, even if the poll skips turns', () => {
  const plan = expeditionPlan(state)
  const later = { ...state, self: {...self, rev:16}, events:[] }
  const train = {action:'train', before:{kills:self.kills}, after:{rev:14,hp:80}}
  const event = {id:8, actor:id, action:'train'}
  const progress = extra => expeditionProgress(plan,{...later,...extra}).end
  assert.equal(progress({replay:[train]}),'Training changed')
  assert.equal(progress({events:[event]}),'Training changed')
  assert.equal(progress({events:[event],replay:[]}),'Training changed')
  assert.equal(progress({events:[{...event,actor:'other'}]}),'')
  const next = expeditionPlan({...later,events:[event]})
  assert.equal(expeditionProgress(next,{...later,events:[event],replay:[train]}).end,'')
  const noEvents = expeditionPlan(later)
  assert.equal(expeditionProgress(noEvents, {...later,self:{...later.self,rev:17},
    events:[event],replay:[train,{action:'rest',before:{rev:16},after:{rev:17,hp:80}}]}).end,'')
  assert.equal(progress({replay:[{...train,after:{rev:self.rev,hp:80}}, ...historySince(self.rev, 3)]}),'')
})

test('only complete observed combat seats count, including captain cover and a shared finish', () => {
  const plan = expeditionPlan(state)
  const replay = ['move', 'strike', 'guard', 'rest', 'mark', 'rest'].map((action, i) => {
    const member = state.party[[null, 1, 1, null, 2, 3][i]]
    const foe = { name: 'Wraith' }
    const opponent = ['guard', 'rest'].includes(action) ? { response: { foe } } : { foe }
    return {
      action,
      before: { rev: 13 + i, hp: 80, kills: 2 },
      after: { rev: 14 + i, hp: 80, kills: 2 },
      ...(member && { member, turn: i, ...opponent }),
    }
  })
  const seats = (entries, extra = {}, party = state.party) => expeditionProgress(plan, {
    self: { ...self, rev: 13 + (entries?.length ?? 0), ...extra }, party, replay: entries,
  }).seats
  assert.deepEqual(seats(replay.slice(0, 5)), { used: 1, total: 2, unused: ['Runekeeper'] })
  assert.deepEqual(seats(replay, { kills: 4 }), { used: 2, total: 2, unused: [] })
  const sourced = replay.map((entry, i) => ({
    ...entry, via: i === 1 || i === 5 ? 'companion_turn' : 'act_in_world'
  }))
  assert.deepEqual(seats(sourced, { kills: 4 }), {
    used: 2, total: 2, unused: [], turns: { linked: 2, cover: 1 },
  })
  assert.deepEqual(seats(sourced.slice(0, 3)).turns, { linked: 1, cover: 1 })
  sourced[2].via = '/world/act'
  assert.deepEqual(seats(sourced).turns, { linked: 2, cover: 1 })
  delete sourced[2].via
  assert.deepEqual(seats(sourced), seats(replay))
  assert.equal(seats([], { kills: 4 }).used, 0)
  assert.equal(seats(undefined, { kills: 4 }), undefined)
  assert.equal(seats(replay.slice(1), { rev: 19 }), undefined)
  assert.equal(seats(replay, { rev: 39 }), undefined)
  assert.equal(seats(replay, { id: 'p-52a05e65-fadd-4cb1-9632-ce35f033b379' }), undefined)
  assert.equal(seats(replay, {}, [self, pilots[1], ...state.party.slice(2)]), undefined)
  for (const change of [
    { action: 'assign' }, { action: 'train' }, { action: 'party' },
    { member: pilots[1] }, { member: undefined }, { ...replay[2] },
    { before: { ...replay[1].before, kills: 4 } },
  ]) {
    const copy = replay.slice()
    copy[1] = { ...copy[1], ...change }
    assert.equal(seats(copy, { kills: 4 }), undefined)
  }
})

test('finish notice waits for the cutoff and includes only verified seat totals', () => {
  const plan = expeditionPlan(state)
  const finish = (kills, rev, replay) => expeditionNotice(expeditionProgress(plan, {
    ...state, self: { ...self, rev, kills, xp: 150 }, replay,
  }))
  assert.equal(finish(3, 13, []), '')
  const xp = 'Two victories · Captain +50 XP'
  assert.equal(finish(4, 13, []), xp + '\nLinked seats used · 0 of 2')
  assert.equal(finish(4, 13, undefined), xp)
  assert.equal(finish(4, 15, []), xp)
})

test('retire a run on the first missing committed revision without attributing the private action', () => {
  const plan = expeditionPlan(state)
  const step = rev => ({ action: 'move',
    before: { rev: rev - 1, hp: 80, kills: 2 }, after: { rev, hp: 80, kills: 2 } })
  const read = (rev, replay, extra = {}) => expeditionProgress(plan, {
    ...state, self: { ...self, rev }, replay, ...extra,
  })
  for (const view of [
    read(14, []), read(14, [step(13)]),
    read(16, [step(14), step(16)]),
    read(16, [step(14), step(14), step(16)]),
    read(16, [step(15), step(14), step(16)]),
    read(14, [{ ...step(14), before: step(13).before }]),
  ]) {
    assert.equal(view.end, 'History incomplete')
    assert.equal(view.acting, undefined)
    assert.equal(view.seats, undefined)
    assert.doesNotMatch(expeditionNotice(view), /light|bell|pennant|PRIVATE/i)
  }
  const pending = read(14)
  assert.equal(pending.end, '')
  assert.equal(pending.awaiting, true)
  assert.equal(pending.acting, undefined)
  assert.equal(read(14,[step(13),step(14)]).acting, 'Marshal')
  assert.equal(read(13, [], {
    self: { ...self, xp: 125, kills: 3 },
    keepLight: { state: 'paired', generation: 'new' },
  }).acting,'Marshal')
  assert.equal(read(13, []).end, '')
})

test('a duplicate revision cannot replace a missing turn to enable the return draft', () => {
  const plan = expeditionPlan(state)
  const row = { action: 'move', before: { rev: 13, kills: 2 }, after: { rev: 14, hp: 80 } }
  const snapshot = { ...state, battle: null, town: null, replay: [row, row],
    self: { ...self, rev: 15, level: 3, kills: 4 } }
  const progress = expeditionProgress(plan, snapshot)
  assert.equal(progress.end, 'Two victories')
  assert.equal(observedReturn(plan, snapshot, progress), null)
})
