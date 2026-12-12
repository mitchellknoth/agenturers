import assert from 'node:assert/strict'
import test from 'node:test'
import { townAt } from './settlements.mjs'
import { lodgeSurvey } from './survey.mjs'

test('the lodge includes its six-unit boundary and excludes road, fallen and engaged parties', () => {
  const survey = (x, hp, battle) => {
    const hero = { x, z: -32, hp }
    return lodgeSurvey(hero, { town: townAt(hero)?.name, battle }, [])
  }
  assert.equal(survey(-34, 1, null).length, 8)
  assert.equal(survey(-33.999, 1, null), undefined)
  assert.equal(survey(-40, 0, null), undefined)
  assert.equal(survey(-40, 1, { target:'e-0' }), undefined)
})

test('routes distinguish empty visible roads from unseen terrain and ignore foes inside town', () => {
  const hero = { x:-40, z:-32, hp:1 }
  const routes = lodgeSurvey(hero, { town:townAt(hero).name }, [
    { ...hero, id:'e-0' }, { x:-53, z:0, hp:0, id:'e-1' }
  ])
  const fen = routes.find(r => r.id === 'e-40')
  assert.equal(fen.direct.contact, null)
  assert.equal(fen.direct.beyondSight, false)
  assert.equal(fen.direct.moves, 3)
  assert.notDeepEqual(fen.direct.next, fen.detour.next)
  const far = routes.find(r => r.id === 'e-45')
  assert.equal(far.direct.contact, null)
  assert.equal(far.direct.beyondSight, true)
  for (const {direct,detour} of routes) for (const r of [direct, detour]) {
    assert.ok(Math.abs(Math.hypot(r.next.x-hero.x, r.next.z-hero.z)-12) < 1e-9)
    assert.ok(r.moves > 0 && r.moves <= 26)
  }
})
