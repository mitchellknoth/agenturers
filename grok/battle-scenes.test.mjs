import test from 'node:test'
import assert from 'node:assert/strict'
import { performanceAt } from './actors/diction.mjs'
import { pilots } from './pilots.mjs'
import { sequence } from './replay.mjs'
import { sceneRange, sceneFragment, findScene } from './battle-index.mjs'
import { battleScenes, storyboard, strikeReadings, battleReadings } from './battle-scenes.mjs'

const captain = { id: 'p-1', name: 'Marshal', role: 'warden', maxHp: 90 }
function turn(turn, action='strike', pilot=pilots[0]) {
  const before = { rev: turn + 3, hp: 85, xp: 25, level: 1, x: 0, z: 0 }
  const after = { ...before, rev: before.rev + 1, hp: 81 }
  const foe = { id: 'e-0', name: 'Wraith 1', kind: 'wraith', hp: 22, x: 1, z: 0 }
  const member = { name: pilot.name, role: pilot.role, label: 'PRIVATE' }
  const clash = ['rest','guard'].includes(action)
    ? { response: { foe, damage: 4 }, heal: 3 } : { foe, damage: 3, counter: 4 }
  return { action, member, turn, before, after, ...clash }
}
test('stage only consecutive recorded turns from the same encounter and life', () => {
  const entries = [turn(1), turn(2,'guard'), turn(3,'mark'), turn(4,'rest')]
  assert.deepEqual(battleScenes(entries), [{from: 0, to: 3, title: '1–4 · Wraith 1'}])
  for (const change of [
    e => e.turn++, e => { e.before.rev++; e.after.rev++ }, e => e.response.foe.id='e-2',
    (_,p) => p.after.hp=0, (_,p) => p.damage=p.foe.hp,
  ]) {
    const [a,b] = structuredClone(entries)
    change(b,a)
    assert.equal(battleScenes([a,b]).length,2)
  }
  for (const change of [
    e=>delete e.member, e=>delete e.turn, e=>e.action='train', e=>delete e.foe,
    e=>e.member.name='Private captain', e=>e.member.role='seer', e=>e.foe.id='PRIVATE',
  ]) {
    const item = turn(1)
    change(item)
    assert.deepEqual(battleScenes([item]),[])
  }
  const past = Array.from({length:9},(_,i)=>turn(i+7))
  assert.deepEqual(battleScenes(past).map(x=>[x.from,x.to]), [[0,3],[4,7],[8,8]])
  assert.deepEqual(battleScenes([turn(1),{},turn(3)]).map(x=>x.from),[0,2])
})

test('all thirteen fighters get scored, time-varying mouth and eye shapes independent of private labels', () => {
  const individual = new Set()
  for (const pilot of pilots) for (const action of ['strike','mark','guard','rest']) {
    const entry = turn(1,action,pilot)
    const shots = sequence(captain,[entry])
    const cut = storyboard(battleScenes([entry])[0],[entry],shots)
    assert.equal(cut.length,2)
    const line = cut[0].line
    assert.equal(line.speaker,pilot.name)
    if (action === 'strike') individual.add(line.text)
    assert.ok(!JSON.stringify(line).includes('PRIVATE'))
    assert.equal(line.sounds.split(' ').length,line.text.split(' ').length)
    assert.ok(line.accent > 0 && line.duration < 4)
    const samples = line.keys.map(k=>performanceAt(line,k.at))
    assert.ok(Math.max(...samples.map(p=>p.open))>0.4, line.text)
    assert.ok(samples.every(p=>Object.values(p).every(Number.isFinite)),line.text)
    assert.equal(performanceAt(line,line.duration).open,0)
    assert.equal(performanceAt(line,0,true).open,0)
    assert.ok(new Set(samples.map(p=>p.brow)).size>3)
    assert.equal(cut[1].events,shots[0].events)
  }
  assert.equal(individual.size,pilots.length)
})

test('cut keeps the exact action, its pilot and its source, and awards a reaction only on an actual win', () => {
  const entries = [turn(1),turn(2,'guard',pilots[1]),turn(3,'mark',pilots[2]),turn(4,'strike',pilots[3])]
  const finish = entries.at(-1)
  Object.assign(finish,{damage:22,counter:0})
  Object.assign(finish.after,{level:2,xp:50})
  const shots = sequence(captain,entries)
  shots[1].source = 'Linked guest · MCP'
  const [part] = battleScenes(entries)
  const cut = storyboard(part,entries,shots)
  assert.deepEqual(cut.filter(x=>!x.line).map(x=>x.index),[0,1,2,3])
  assert.equal(cut.find(x=>x.index===1 && !x.line).source,shots[1].source)
  assert.equal(cut.at(-1).line.speaker,'Runekeeper')
  assert.equal(cut.at(-1).partner,'Marshal')
  assert.equal(cut.at(-1).index,3)
  assert.deepEqual(cut.at(-1).start,shots.at(-1).end)
  // An assist arriving later at the same revision is deliberately absent.
  finish.damage=3
  finish.after.hp=0
  assert.equal(storyboard(part,entries,sequence(captain,entries)).at(-1).line,undefined)
})

test('shared calls vary by actor, stay quiet on repeats, and precede defensive effects', () => {
  for (const action of ['rest', 'guard', 'mark']) {
    const entries = [pilots[0], pilots[0], pilots[1], pilots[2]].map((p, i) => turn(i + 1, action, p))
    const shots = sequence(captain, entries)
    const before = structuredClone(shots)
    const reel = storyboard(battleScenes(entries)[0], entries, shots)
    const spoken = reel.filter(shot => shot.line)
    assert.deepEqual(spoken.map(s => s.index), [0, 2])
    assert.equal(new Set(spoken.map(s => s.line.text)).size, 2)
    assert.deepEqual(reel.filter(s => !s.line).map(s => s.events), before.map(s => s.events))
    for (const { index, line, start } of spoken) {
      assert.equal(start.self.hp, entries[index].before.hp)
      assert.equal(start.self.guarding, entries[index].before.guarding)
      assert.equal(line.speaker, entries[index].member.name)
      assert.equal(line.sounds.split(' ').length, line.text.split(' ').length)
      assert.ok(line.accent > 0 && line.duration < 4)
      assert.ok(line.keys.every(k => Object.values(performanceAt(line, k.at)).every(Number.isFinite)))
      assert.equal(performanceAt(line, line.duration).open, 0)
    }
    assert.deepEqual(shots, before)
  }
})

test('the reaction to a solo finish stays with that fighter across a chapter boundary', () => {
  const entries = Array.from({ length: 5 }, (_, i) => turn(i + 1, 'strike', pilots[i]))
  const finish = entries[4]
  Object.assign(finish, {damage: finish.foe.hp, counter: 0})
  for (const level of [1, 2]) {
    finish.after.level = level
    const shots = sequence(captain, entries)
    const reaction = storyboard(battleScenes(entries)[1], entries, shots).at(-1)
    assert.equal(reaction.partner, undefined)
    assert.equal(reaction.line.speaker, finish.member.name)
    assert.equal(reaction.line.response, level === 2 ? 'delight' : 'glow')
    assert.deepEqual(reaction.start, shots.at(-1).end)
    assert.ok(reaction.line.keys.every(k => Object.values(performanceAt(reaction.line, k.at)).every(Number.isFinite)))
  }
})

function cutFor(entries, leader = captain) {
  return storyboard(battleScenes(entries)[0], entries, sequence(leader, entries), leader)
}

test('each pilot can perform a measured or bold Strike with a distinct expression, cadence and script', () => {
  const written = new Set()
  for (const pilot of pilots) {
    const lead = { ...captain, name: pilot.name, role: pilot.role }
    const entry = { ...turn(1, 'strike', pilot), via: 'act_in_world' }
    const [standard, hit] = cutFor([entry], lead)
    const takes = ['measured','bold'].map(delivery => {
      const [spoken, move] = cutFor([{ ...entry, delivery }], lead)
      assert.deepEqual(move, hit)
      assert.equal(spoken.delivery, delivery)
      assert.equal(spoken.line.speaker, lead.name)
      const { line } = spoken
      assert.notEqual(line.text, standard.line.text)
      assert.doesNotMatch(JSON.stringify(line), /PRIVATE/)
      assert.equal(line.text.split(' ').length, line.sounds.split(' ').length)
      assert.match(line.sounds, /^[mfslndtaeiou ]+$/i)
      assert.ok(line.accent > 0 && line.duration > 1 && line.duration < 5)
      for (const key of line.keys) {
        const pose = performanceAt(line, key.at)
        assert.ok(Object.values(pose).every(Number.isFinite), line.text)
      }
      assert.equal(performanceAt(line, line.duration + 2).open, 0)
      assert.equal(performanceAt(line, 0, true).open, 0)
      written.add(line.text)
      return line
    })
    assert.notEqual(takes[0].mood, takes[1].mood)
    assert.ok(takes[0].restraint < takes[1].restraint)
    assert.notEqual(takes[0].duration, takes[1].duration)
  }
  assert.equal(written.size, pilots.length * 2)
})

test('only the recorded pilot can select delivery, even if a captain covers the same seat next turn', () => {
  const guest = { ...turn(1, 'strike', pilots[1]), delivery: 'bold', via: 'companion_turn' }
  guest.member.controlled = true
  const spoken = cutFor([guest])[0]
  assert.equal(spoken.delivery, 'bold')
  for (const patch of [
    { via: 'act_in_world' }, { via: '/world/act' }, { via: undefined },
    { member: { ...guest.member, controlled: false } },
    { member: { ...guest.member, controlled: false }, via: 'act_in_world' },
    { delivery: 'constructor' }, { delivery: 'PRIVATE' }, { delivery: ['bold'] },
  ]) {
    // The route can change the credit, but cannot grant a delivery.
    const entry = { ...guest, ...patch }
    assert.deepEqual(cutFor([entry])[0], cutFor([{ ...entry, delivery: undefined }])[0])
  }
  for (const type of ['mark','guard','rest']) {
    const entry = { ...turn(1, type), via: 'act_in_world' }
    assert.deepEqual(cutFor([{ ...entry, delivery:'bold' }]), cutFor([entry]))
  }
  const own = { ...turn(1), delivery: 'measured', via: 'act_in_world' }
  for (const via of ['/world/act','companion_turn',undefined])
    assert.equal(cutFor([{ ...own, via }])[0].delivery, undefined)
  assert.equal(cutFor([{ ...own, via:'companion_turn', member:{...own.member,controlled:true} }])[0].delivery, undefined)
  const turns = ['bold', 'measured', 'measured', undefined].map((delivery, i) => ({
    ...turn(i+1), via:'act_in_world', delivery,
  }))
  const takes = cutFor(turns)
  assert.deepEqual(takes.filter(x=>x.line).map(x=>x.delivery), ['bold','measured','measured'])
  assert.deepEqual(takes.filter(x=>!x.line).map(x=>x.index), [0,1,2,3])
})

test('Inspect and live recordings share every key in the three readings of each pilot', () => {
  for (const pilot of pilots) {
    const lead = { ...captain, name: pilot.name, role: pilot.role }
    const samples = strikeReadings(pilot.name)
    assert.deepEqual(samples.map(x => x.reading), ['Standard', 'Measured', 'Bold'])
    for (const [index, delivery] of [undefined, 'measured', 'bold'].entries()) {
      const entry = { ...turn(1, 'strike', pilot), via: 'act_in_world', delivery }
      const { reading, ...score } = samples[index]
      assert.deepEqual(cutFor([entry], lead)[0].line, score)
    }
  }
  assert.deepEqual(strikeReadings('constructor'), [])
  assert.deepEqual(strikeReadings('private label'), [])
})

test('Guard, Mark and Rest belong to the pilot, in Inspect and on the recorded turn', () => {
  const phrases = new Set()
  for (const pilot of pilots) {
    const preview = battleReadings(pilot.name)
    assert.deepEqual(preview.slice(0, 3), strikeReadings(pilot.name))
    assert.deepEqual(preview.slice(3).map(x => x.reading), ['Guard', 'Mark', 'Rest', 'Shelter', 'Flare', 'Ember', 'Stone', 'Bloom'])
    for (const line of preview) {
      const { reading, ...score } = line
      const action = reading.toLowerCase()
      assert.equal(phrases.has(line.text), false, line.text)
      phrases.add(line.text)
      if (!['guard', 'mark', 'rest'].includes(action)) continue
      const entry = turn(1, action, pilot)
      assert.deepEqual(cutFor([entry])[0].line, score)
      assert.match(line.sounds, /^[aeiouAEIOUmfsldtn ]+$/u)
      assert.equal(line.sounds.split(' ').length, line.text.split(' ').length, line.text)
      assert.ok(line.duration > 1 && line.duration < 4, line.text + ' · ' + line.duration)
      assert.ok(line.change > 0 && line.change < line.duration - 0.35, line.text)
      const poses = line.keys.map(k => performanceAt(line, k.at))
      assert.ok(poses.every(pose => Object.values(pose).every(Number.isFinite)), line.text)
      assert.ok(poses.some(pose => pose.open > 0.33), line.text)
      assert.ok(poses.some(pose => Math.abs(pose.brow - poses[0].brow) > 0.2), line.text)
      assert.equal(poses.at(-1).open, 0)
      assert.equal(performanceAt(line, 0, true).blink, 0)
    }
  }
  assert.equal(phrases.size, 143)
  assert.deepEqual(battleReadings('__proto__'), [])
  assert.deepEqual(battleReadings('constructor'), [])
})

test('a scene link follows only the selected turns as the replay window moves', () => {
  const history = Array.from({length: 8}, (_,i) => turn(i+1))
  const scene = battleScenes(history)[1]
  const ref = sceneFragment(history, scene)
  assert.equal(ref, '#scene=9-12')
  const range = sceneRange(ref)
  assert.deepEqual(findScene(history, range), scene)
  // The new chapter boundary no longer coincides with the shared range.
  assert.deepEqual(findScene(history.slice(2), range), {from: 2, to: 5, title: '5–8 · Wraith 1'})
  assert.equal(findScene(history.slice(5), range), undefined)
  assert.equal(findScene(history.slice(0,-1), range), undefined)
  assert.equal(findScene(history.filter((_,i)=>i!==5), range), undefined)
  assert.equal(findScene(history, sceneRange('#scene=8-8')).title, '4 · Wraith 1')
  for (const change of [
    e => e.turn++, e => e.foe.id='e-1', e => e.damage=e.foe.hp, e => e.after.hp=0,
    e => e.action='train', e => delete e.member, e => e.member.name='PRIVATE'
  ]) {
    const mixed = structuredClone(history)
    change(mixed[5])
    assert.equal(findScene(mixed,range), undefined)
  }
})

test('public scene selectors are canonical, positive one-to-four-turn ranges', () => {
  for (const raw of ['','#lines=Marshal/bold','#scene=0-1','#scene=1-5','#scene=3-2',
    '#scene=02-3','#scene=+1-2','#scene=3.0-4','#scene=1-2&token=PRIVATE',
    '#scene=1-2/something','#scene=9007199254740992-9007199254740992']) {
    assert.equal(sceneRange(raw), undefined, raw)
  }
  assert.equal(sceneFragment([]), undefined)
  assert.equal(sceneFragment([turn(1), {action:'train'}]), '#scene=5-5')
  assert.equal(sceneFragment([{action:'train'}]), undefined)
})

test('dialogue attributes the exact decision, saving captain gains for the reaction', () => {
  const linked = (n, action, pilot) => ({
    ...turn(n, action, pilot), via: 'companion_turn',
    member: { ...pilot, controlled: true, label: 'PRIVATE' },
  })
  const first = { ...turn(1), via: 'act_in_world', delivery: 'measured' }
  const guard = linked(2, 'guard', pilots[1])
  const cover = { ...linked(3, 'mark', pilots[2]), via: '/world/act' }
  const finish = { ...linked(4, 'strike', pilots[3]), delivery: 'bold', damage: 22 }
  Object.assign(finish.after, { xp: 50, level: 2 })
  const entries = [first, guard, cover, finish, turn(5)]
  const later = { ...captain, xp: 200, level: 5 }
  const shots = sequence(later, entries)
  const spoken = storyboard({ from: 1, to: 3 }, entries, shots, later).filter(s => s.line)
  assert.deepEqual(spoken.map(s => [s.index, s.context, s.gain]), [
    [1, 'Linked guest · Guard', ''],
    [2, 'Captain cover · Mark', ''],
    [3, 'Linked guest · Bold Strike', ''],
    [3, 'Linked guest · Bold Strike', 'Captain +25 XP · Level 2'],
  ])
  assert.equal(cutFor([first])[0].context, 'Captain · Measured Strike')
  assert.equal(cutFor([{ ...cover, via: 'act_in_world' }])[0].context, 'Captain cover · Mark')
  assert.equal(cutFor([{ ...cover, via: 'PRIVATE' }])[0].context, 'Mark')
  assert.equal(cutFor([turn(1, 'rest')])[0].context, 'Rest')
  assert.equal(cutFor([{ ...first, via: 'companion_turn' }])[0].context, 'Strike')
  for (const [via, context] of [['act_in_world', 'Captain cover · Strike'], [undefined, 'Strike']]) {
    const end = cutFor([{ ...finish, via }]).at(-1)
    assert.equal(end.context, context)
    assert.equal(end.gain, 'Captain +25 XP · Level 2')
  }
  delete finish.after.level
  assert.equal(cutFor([finish]).at(-1).gain, 'Captain +25 XP')
  finish.before.xp = finish.after.xp
  assert.equal(cutFor([finish]).at(-1).gain, '')
  delete finish.before.xp
  assert.equal(cutFor([finish]).at(-1).gain, '')
})
