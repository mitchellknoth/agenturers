import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linkBasis, publicLinks, setupOrder } from './party-links.mjs'
import { pilots } from './pilots.mjs'

const origin = 'https://example.org'
const id = 'p-00000000-0000-4000-8000-000000000000'
const ids = [1, 2, 3].map(i => id.slice(0, -1) + i)
const links = ids.map(v => origin + '/?watch=' + v)
const state = (party = pilots.slice(0, 4)) => ({
  self: { ...party[0], id, hp: 1, rev: Number.MAX_SAFE_INTEGER - 3 },
  party, town: "Wayfarer's Rest", tactics: { controllers: { Ironwright: 'PRIVATE' } },
})

test('combined setup accepts only distinct exact public companion links', () => {
  const b = linkBasis(state())
  assert.deepEqual(publicLinks(b, links, origin), ids)
  for (const bad of [id, ids[0], links[1], origin + '/?watch=' + id, 'https://other.org/?watch=' + ids[0],
    links[0] + '#', links[0] + '&token=PRIVATE', links[0] + '#fleet=PRIVATE',
    links[0].replace('https://', 'https://PRIVATE@'), links[0].replace('/?', '/PRIVATE/../?')])
    assert.equal(publicLinks(b, [bad, ...links.slice(1)], origin), null)
  for (const bad of [[id,...ids.slice(1)], [ids[1],...ids.slice(1)], ids.slice(1), [...ids,'PRIVATE']])
    assert.equal(setupOrder(state(), bad), null)
})

test('pin all ordered catalog seats within the chip budget, omit linked controllers on resume', () => {
  let count = 0, longest = 0
  function check(team) {
    if (team.length >= 3) {
      const s = state(team.map(m => ({ ...m, label: 'PRIVATE' })))
      const text = setupOrder(s, ids.slice(0, team.length - 1))
      assert.ok(text && !text.includes('PRIVATE') && text.includes('expectedHero="' + id + '"'))
      assert.ok(text.includes(team.map(m => m.name + '/' + m.role).join(',')))
      assert.match(text, /Before each write inspect_world.*rev=start\+completed grants here.*tactics.controllers.*Never replace or clear.*at that rev.*rev\+1.*No retries\./)
      count++
      longest = Math.max(longest, text.length)
    }
    if (team.length < 4) for (const p of pilots) if (!team.includes(p)) check([...team, p])
  }
  check([])
  console.log({ count, longest })
  const s = state()
  s.party[1] = { ...s.party[1], controlled: true }
  assert.equal(setupOrder(s, ids), null)
  const text = setupOrder(s, ids.slice(1))
  assert.ok(text.includes('linked seats are Ironwright.') && !text.includes(ids[0]) && !text.includes('PRIVATE'))
  for (const patch of [{town:null}, {battle:{}}, {self:{...s.self,hp:0}}, {self:{...s.self,rev:'1'}},
    {party:[...s.party.slice(0,3),s.party[0]]}, {party:[...s.party.slice(0,3),{name:'PRIVATE'}]}])
    assert.equal(linkBasis({...s,...patch}), null)
})
