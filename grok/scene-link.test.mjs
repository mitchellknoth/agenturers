import test from 'node:test'
import assert from 'node:assert/strict'
import { publicWatchBase } from './scene-link.mjs'

test('link a scene to just the recorded captain in a standalone public watch', () => {
  const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
  const other = id.replace('52a0', '1000')
  const link = 'https://game.example/?watch=' + id
  assert.equal(publicWatchBase(new URL(link + '#scene=4-5'), id), link)
  const local = 'http://localhost:8091/?watch=' + id
  assert.equal(publicWatchBase(new URL(local), id), local)
  for (const bad of [
    link + '&token=secret', link + '&watch=' + id,
    'https://game.example/', link.replace('game', 'saved:pw@game'),
    link.replace('/?', '/another?'), link.replace(id, other),
    'file:///?watch=' + id, 'about:srcdoc',
  ]) assert.equal(publicWatchBase(new URL(bad), id), undefined, bad)
  assert.equal(publicWatchBase(new URL(link.replace(id, 'label')), 'label'), undefined)
})
