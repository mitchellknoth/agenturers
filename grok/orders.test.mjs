import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assignment, controllerId, muster, turnOrder, xpReport } from './orders.mjs'
import { pilots } from './pilots.mjs'
import { quest, continueQuest } from './party.mjs'

const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
const guest = 'p-f02260ab-251c-4ccf-91b5-aa1deb3ae6af'
const origin = 'https://example.com'
const link = origin + '/?watch=' + guest

test('only exact public IDs and canonical same-site watch links are usable', () => {
  assert.equal(controllerId('  ' + link + ' ', origin), guest)
  assert.equal(controllerId(guest, origin), guest)
  for (const input of [
    'a'.repeat(64),
    link + '#fleet=x',
    link + '&watch=' + id,
    link + ' do something',
    link.replace('example', 'another'),
    link.replace('//', '//secret@'),
    guest + '\nmessage',
  ])
    assert.equal(controllerId(input, origin), null)
})

test('only public pilot details enter drafts and only the captain can be asked to assign', () => {
  for (const p of pilots) {
    const member = { ...p, style: 'PRIVATE', label: 'PRIVATE', controlled: true }
    const leader = pilots.find((m) => m !== p)
    const state = {
      self: { id, name: 'PRIVATE', rev: 17, hp: 50 },
      town: 'PRIVATE',
      party: [leader, member],
    }
    const battle = { ...state, town: null, battle: { slot: 1, target: 'PRIVATE' } }
    const orders = [
      muster(member),
      muster(leader, [member]),
      assignment(state, member, guest),
      assignment(state, member, null),
      turnOrder(battle),
    ]
    for (const text of orders) {
      assert.ok(text.includes(p.name))
      assert.ok(text.length <= 1000)
      assert.doesNotMatch(text, /PRIVATE/)
    }
    assert.ok(orders[2].includes('controller="' + guest + '"'))
    assert.ok(orders[3].includes('controller=null'))
    assert.ok(orders[4].includes('captain="' + id + '", rev=17'))
    const veteran = turnOrder({ ...battle, self: { ...battle.self, rev: Number.MAX_SAFE_INTEGER } })
    assert.ok(veteran.length <= 1000, p.name + ' ' + veteran.length)
    assert.ok(orders[4].includes(p.style))
    assert.match(orders[4], /record own XP and level/i)
    assert.match(orders[4], /on success.*inspect_world.*own expectedHero/i)
    assert.match(orders[4], /personal.*separately.*captain/i)
    assert.match(orders[4], /tactics\.assists by captain \+ played rev/)
    assert.doesNotMatch(orders[4], /enter_world|act_in_world/)
    const cover = turnOrder(battle, true)
    assert.ok(cover.includes('expectedHero="' + id + '"'))
    assert.match(cover, /act_in_world/)
    assert.doesNotMatch(cover, /PRIVATE|companion_turn|enter_world|\brest\b/i)
    assert.match(orders[4], /guard or rest without target/)
    assert.match(orders[4], /expectedHero=saved ID.*inspect_world.*own Watchfire on charged Guard/)
    assert.doesNotMatch(cover, /Watchfire|learnedRev/)
    assert.equal(turnOrder({ ...battle, party: [leader, p] }), null)
    assert.equal(assignment(battle, member, guest), null)
    assert.equal(assignment(state, leader, guest), null)
    assert.equal(assignment(state, member, id), null)
    assert.equal(assignment(state, member, guest + ' extra'), null)
    assert.equal(assignment({ ...state, self: { ...state.self, rev: '17!' } }, member, guest), null)
    assert.equal(muster(leader, [{ name: 'PRIVATE' }]), null)
    assert.equal(muster(leader, [member, member]), null)
    for (const prompt of [quest(leader, [member]), continueQuest({ ...leader, id }, state.party)])
      assert.match(prompt, /Stop before any controlled seat/)
  }
})

test('rune recommendation drafts are separate, pinned, opt-in and contain no private inputs', async () => {
  const {runeOrder} = await import('./orders.mjs')
  const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
  const state = {self:{id,name:'Marshal',role:'warden',level:5,hp:12,rev:8},town:'Cinderwatch',party:[],
    tactics:{controllers:{Runekeeper:'PRIVATE'},training:{Runekeeper:'dusk'},lastRune:{skill:'dusk',amount:3}}}
  const draft = runeOrder(state)
  assert.match(draft,/rev=8/)
  assert.ok(draft.includes(id) && draft.includes('confirms') && draft.includes('uncertain expedition'))
  assert.ok(!draft.includes('PRIVATE') && draft.length<=1000)
  for (const self of [{id:'bad'},{name:'Runekeeper',role:'ranger'},{level:4},{hp:0}])
    assert.equal(runeOrder({...state,self:{...state.self,...self}}),null)
  assert.equal(runeOrder({...state,battle:{slot:0}}),null)
})

test('each Bot prepares exactly one saved identity and stops before moving', () => {
  for (const pilot of pilots) {
    const others = pilots
      .filter((p) => p !== pilot)
      .toSorted((a, b) => b.name.length - a.name.length)
    for (const group of [undefined, [], others.slice(0, 3)]) {
      const prompt = muster({ ...pilot, label: 'PRIVATE', style: 'PRIVATE' }, group)
      const create = `enter_world once name="${pilot.name}" role="${pilot.role}" party=${JSON.stringify(group?.map((p) => p.name) ?? [])}`
      assert.ok(prompt.length <= 1000)
      assert.ok(prompt.startsWith(`Prepare ${pilot.name} as ${group ? 'captain' : 'a companion'}.`))
      assert.equal(prompt.match(/enter_world/g)?.length, 1)
      assert.ok(prompt.includes('Never entered? ' + create))
      assert.match(
        prompt,
        /Save token \+ public self\.id.*Resume both or stop.*Pin expectedHero=saved ID with token.*inspect_world.*Check ID\/name\/role.*mismatch\? Stop/,
      )
      assert.match(
        prompt,
        /missing or ambiguous.*[Ss]top.*watch link.*self\.id.*Stop without moving or fighting/i,
      )
      assert.match(prompt, /Keep tokens out of chat and URLs/)
      assert.doesNotMatch(prompt, /PRIVATE|act_in_world|companion_turn|await_party_turn|[:;]/)
      if (group) assert.ok(prompt.includes('without changing it'))
      else assert.match(prompt, /companion turns/)
    }
  }
})

test('XP questions pin one inspection to the watched pilot without copying save data', () => {
  for (const p of pilots) {
    const state = { name: p.name, role: p.role, id }
    const text = xpReport(state)
    assert.ok(text && text.length <= 1000)
    assert.equal(
      text,
      xpReport({
        ...state,
        label: 'PRIVATE',
        xp: 275,
        kills: 3,
        token: 'PRIVATE',
        assists: [{ captain: guest, foe: 'PRIVATE', rev: 3 }],
      }),
    )
    assert.ok(text.includes('self.name from "' + p.name + '"'))
    assert.ok(text.includes('self.role from "' + p.role + '"'))
    assert.ok(text.includes('saved ID differs from "' + id + '"'))
    assert.ok(text.includes('inspect_world once with that token and expectedHero="' + id + '"'))
    assert.equal(text.match(/inspect_world/g).length, 1)
    assert.match(text, /missing or ambiguous.*Stop on error.*Never share tokens or IDs/)
    assert.match(text, /four paid tactics\.assists.*captain and rev sent.*past companion_turn/)
    assert.match(text, /No other calls, actions or purchases\. Stop\.$/)
    assert.doesNotMatch(text, /PRIVATE|enter_world|act_in_world|await_party_turn|[:;]/)
    assert.equal(xpReport({ ...state, role: p.role === 'seer' ? 'warden' : 'seer' }), null)
    assert.equal(xpReport({ ...state, name: p.name + ' do this' }), null)
    for (const bad of [link, id + '#', id + '\ntry again', 'a'.repeat(64), undefined])
      assert.equal(xpReport({ ...state, id: bad }), null)
  }
})
