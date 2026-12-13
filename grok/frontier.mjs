import { readings } from './battle-scenes.mjs'
import { sceneRange } from './battle-index.mjs'
import './world.css'
import { runeResult } from './rune-text.mjs'
import { newerWatch } from './replay.mjs'
import { theater } from './theater.mjs'
import { showSigils, sigilTitle } from './sigils.mjs'
import { afterAction, reviewBasis } from './sigil-history.mjs'
import { copyText } from './clipboard.mjs'
import { counterWarning } from './forecast.mjs'
import { storyAtRest, stillAtStory } from './trail-stories.mjs'
import { lampPanel } from './lamp-panel.mjs'
import { lampState } from './lamplight.mjs'
import { storyPanel } from './dialogue-panel.mjs'
import { stage } from './stage.mjs'
import { watchedOpponent, watchedRally } from './framing.mjs'
import { place } from './land.mjs'
import { roadChoice, sameRoadChoice, roadGestures } from './road-choice.mjs'
import { drawMap, huntList, rallying } from './atlas.mjs'
import { pilots } from './pilots.mjs'
import { companions, quest, continueQuest, skillName } from './party.mjs'
import { paintCompany, partyEditor, portrait } from './company.mjs'
import { expeditionPlan, expeditionProgress, expeditionNotice, observedReturn, returnDraft } from './expedition.mjs'
import { prepareParty, assignPanel, expeditionPanel } from './dispatch.mjs'
import { runeOrder, turnOrder } from './orders.mjs'
import { drillSeat, sameDrillBasis } from './drill.mjs'
import { commandPanel } from './first-command-panel.mjs'
import { canPrepareCommand } from './first-command.mjs'
import { drillPanel } from './drill-panel.mjs'
import { trainingPanel } from './training.mjs'
import { watchfireTown, watchfireChoice, watchfireOrder } from './watchfire-choice.mjs'
import { watchfirePanel } from './watchfire-panel.mjs'
import { huntHallPanel } from './hunt-hall-panel.mjs'
import { atLodge, surveyPanel } from './survey-panel.mjs'
import { linkBasis } from './party-links.mjs'
import { linkPanel } from './dispatch.mjs'
import { towns, townAt } from './settlements.mjs'
import './inspection.css'
import './encounter-hud.css'
import { showExperience } from './experience.mjs'

const $ = (id) => document.getElementById(id)
const parentCard = parent !== window
const buttons = [...document.querySelectorAll('[data-act]')]
const limit = (v) => Math.max(-100, Math.min(100, v))
let roster = pilots,
  index = 0,
  token = '',
  watch = '',
  snapshot = null,
  locked = false,
  focus = '',
  generation = 0,
  lastEvent = 0,
  animationUntil = 0,
  ready = 0
let timer,
  recoveryTimer,
  pending,
  tracked,
  keys = new Set(),
  noticeTimer
const storage = {
  get(k) {
    try {
      return localStorage.getItem('frontier:' + k)
    } catch {
      return null
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('frontier:' + k, v)
    } catch {
      notice('Storage unavailable. This session will reset on reload.')
    }
  },
}
const approachHint = 'Closing the distance. Choose your move when in range.'
function clearApproachHint() {
  if ($('notice').textContent === approachHint) $('notice').hidden = true
}
function notice(text, finish = false) {
  // New messages such as a lost connection take priority over a story.
  if ($('realm').classList.contains('telling')) story.close()
  clearTimeout(noticeTimer)
  $('notice').classList.toggle('expedition-finish', finish)
  $('notice').hidden = false
  $('notice').textContent = text
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 3700)
}
function dialog(title, ...lines) {
  clearPanel()
  $('heading').textContent = title
  $('copy').replaceChildren()
  for (const line of lines) {
    const p = document.createElement('p')
    p.textContent = line
    $('copy').append(p)
  }
  $('panel').showModal()
  $('panel').scrollTop = 0
  $('close').focus()
}
function option(text, fn) {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = fn
  $('copy').append(b)
  return b
}
// Only explicit dismissal restores a missing HUD launcher. Commits and view
// changes close the panel independently and keep their own focus behavior.
function dismissPanel(event) {
  if (event && $('copy').querySelector('.road-feedback, .watchfire, .lamp-yard')) shieldRoadTransition(event)
  $('panel').close()
  if (shieldLauncher && !shieldLauncher.button.getClientRects().length &&
      shieldLauncher.generation === generation && !watch && snapshot?.self.id === shieldLauncher.hero &&
      $('company').getClientRects().length) $('company').focus()
}
$('close').onclick = dismissPanel
$('panel').addEventListener('cancel', event => {
  if (!shieldLauncher) return
  event.preventDefault()
  dismissPanel()
})
$('help').onclick = () =>
  dialog(
    'The Ashen Marches',
    'Play with Grok Bot prepares a quest for your primary Bot. Send it in Grok to have the Bot choose its own route, fights and rests. Follow its watch link. Replay shows up to 24 recent actions. Select Live to return.',
    'For separate Bot chats, choose Set up Bot turns. In the captain’s watch link open Party in town and assign each Bot using its own watch link. A diamond marks a linked companion. Copy its turn from Party when it acts. The captain can always take over.',
    'Enter world gives you a separate hero saved in this browser. Move with WASD or tap the ground. Drag to orbit, use the map to travel, or tap a creature to approach.',
    'Inspect shows the leader. Choose Party in the viewer for the formation. Drag or use the arrow keys to rotate, Home for the front, and Escape to return. The camera saves a picture without controls or bot names. On the road, switch between a close and wide view.',
    'Select Party to choose up to three companions before joining. Swap them in Cinderwatch, Dawnpost or Wayfarer’s Rest. Party members take turns using the captain’s HP and level. Travel near a foe or choose Engage to begin battle. Each turn draws a counter if the foe survives. Flee returns you to town.',
    'At level 3, open Party and Training in town to teach Ironwright, Pathfinder or Glasswing a skill, even in reserve. Marshal can learn First Command at Cinderwatch. In a watch view, Party also lets you copy a follow-up quest for the original Bot chat.',
    'With linked Bots, Party → Shared expedition prepares a draft for each active chat. Send companions first and the captain last. Each Bot waits for its turn and picks a move. Use single turns if the chats cannot run together.',
    'Select the level badge to inspect sigils. Choose one at level 2 and switch at full health.',
    'Strike deals damage. Mark weakens a foe for 8 seconds. Guard reduces the next counter. Every third guardian counter is charged. Allies can draw it first. A finishing blow prevents the counter. Rest heals or revives. Allies who help take down a foe share XP. Each 50 XP raises your level.',
  )
function loadRoster() {
  const raw = location.hash.slice(1)
  if (!raw.startsWith('fleet=')) return
  try {
    const entries = JSON.parse(decodeURIComponent(raw.slice(6)))
    const projected = entries.slice(0, pilots.length).map(([i, label]) => {
      if (!Number.isInteger(i) || !pilots[i] || typeof label !== 'string') throw Error()
      return { ...pilots[i], label: label.slice(0, 38) }
    })
    if (projected.length) roster = [...new Map(projected.map((p) => [p.name, p])).values()]
  } catch {
    notice('Invalid local roster. Showing default adventurers.')
  }
}
// The watch reply is authoritative for HP and the next turn. While its
// queued animation plays, follow the model with the portrait and caption.
let shown = null
function showCast() {
  const { party, battle, self } = snapshot
  const playing =
    watch && battle && shown?.hero === self.id && shown.target === battle.target && party[shown.slot]
  const actor = playing || party[battle?.slot]
  paintCompany($('company'), party, playing ? shown.slot : battle?.slot)
  const face = $('fighter')
  if (actor && face.dataset.performer !== actor.name) {
    face.dataset.performer = actor.name
    face.replaceChildren(portrait(actor))
  }
  const cue = $('beat')
  cue.hidden = !playing
  if (!playing) return
  const counter = shown.action === 'counter'
  const label = { guard: shown.signal ? skillName(shown.signal) : 'Guard', mark: 'Mark', rest: 'Rest', strike: 'Strike' }[shown.action]
  const move = counter ? 'Counter → ' : ' · ' + label
  if (cue.textContent === (counter ? move + actor.name : actor.name + move)) return
  const name = document.createElement('span')
  name.textContent = actor.name
  if (counter) cue.replaceChildren(move, name)
  else cue.replaceChildren(name, move)
}
function showBeat(beat) {
  if (!watch || !snapshot?.party) {
    shown = null
    $('beat').hidden = true
    return
  }
  shown = beat
  showCast()
}
let world
try {
  world = stage($('view'), $('labels'), onPoint, showBeat)
} catch (err) {
  console.warn('3D unavailable', err)
}
if (!world) notice('WebGL 2 unavailable. Use the world map to travel.')
else $('inspect').hidden = $('lens').hidden = $('bearing').hidden = false
$('bearing').onclick = () => {
  const foe = current()
  if (foe && !snapshot.battle && !historyView.active) world.faceTarget(foe)
}
const display = (member) =>
  watch ? member.name : roster.find((p) => p.name === member.name)?.label || member.name
const lineupKey = (p) => 'party-' + p.name
const groupFor = (p) => companions(roster, p, storage.get(lineupKey(p)))
$('lineup').onclick = () => {
  const p = roster[index]
  dialog(
    'Bot party',
    'Pick up to three companions in turn order for new heroes and the Grok quest. Tap again to remove. Change a saved party in town.',
  )
  partyEditor($('copy'), roster, [p, ...groupFor(p)], (names) => {
    storage.set(lineupKey(p), JSON.stringify(names))
    $('panel').close()
    select(index)
  })
}
let expedition, refreshExpedition, completedReturn
function showExpedition() {
  if ($('saveParty')?.dataset.dirty === 'true') {
    $('order').textContent = 'Confirm the formation before starting an expedition.'
    return
  }
  expedition ??= expeditionPlan(snapshot)
  if (!expedition) return
  completedReturn = null
  dialog(
    'Shared expedition',
    watch
      ? 'Send one draft per active chat, companions first and captain last. Each Bot waits for its turn and chooses a move.'
      : 'Send a draft to each companion’s active chat, then play the captain here. Each Bot waits for its turn.',
    'Uses Grok credits. Bots stop after two wins, 24 actions, defeat or repeated timeouts. If chats can’t run together, use single turns in Party.',
  )
  const plan = expedition
  refreshExpedition = expeditionPanel(dispatchRoot(), plan, watch, async () => {
    if (expedition !== plan) return false
    if (watch) {
      const data = await replayData()
      if (expedition !== plan || live !== data) return false
      update(data)
    } else if (!await refresh()) return false
    return expedition === plan
  })
  refreshExpedition(expeditionProgress(expedition, snapshot))
}
let refreshDrill
async function rehearse(member) {
  const opened = snapshot
  const command = member === 'Marshal'
  const eligible = command ? canPrepareCommand(opened) : drillSeat(opened) !== null
  if (expedition || !eligible || $('saveParty')?.dataset.dirty === 'true') return
  dialog(command ? 'First Command' : 'Crownfall rehearsal')
  const root = dispatchRoot()
  let state = opened, preview = null
  if (!watch) {
    root.textContent = 'Inspecting the confirmed party…'
    try {
      state = await request('look')
    } catch {
      if (root.isConnected) root.textContent = 'Inspection failed. Reopen rehearsal to try again.'
      return
    }
    if (!root.isConnected || !$('panel').open) return
    preview = command ? state.tactics?.firstCommand : state.tactics?.drill
    const basis = preview?.basis
    if (expedition || !basis || !sameDrillBasis(basis, opened.self) ||
        !sameDrillBasis(basis, snapshot.self) || (!command && drillSeat(state) !== preview.seat)) {
      root.textContent = 'The party changed. Leave and reopen rehearsal.'
      await refresh().catch(() => notice('Waiting for world connection'))
      return
    }
  }
  const panel = command ? commandPanel : drillPanel
  refreshDrill = panel(root, state, {
    drill: preview,
    copy: copyQuest,
    close: () => {
      $('panel').close()
      if (expeditionPlan(snapshot)) notice('Party → Shared expedition has fresh drafts. Send companions first.')
    },
    train: (skill, basis) => {
      if (watch || expedition || !canEdit() || !sameDrillBasis(basis, snapshot.self)) return
      $('panel').close()
      act('train', { rev: basis.rev, member, skill, drill: basis })
    }
  })
  controls()
}
function canEdit() {
  return !watch && snapshot?.self.hp && !snapshot.battle && townAt(snapshot.self)
}
let refreshLamps
function openLamps(event) {
  if ($('saveParty')?.dataset.dirty === 'true') {
    $('order').textContent = 'Confirm your formation before visiting the lamps.'
    return
  }
  if (locked || historyView.active || snapshot.town !== 'Cinderwatch' || snapshot.battle) return
  const hero = snapshot.self.id
  const watching = Boolean(watch)
  keys.clear()
  cancelTravel()
  shieldRoadTransition(event)
  dialog('Two Lights')
  const root = dispatchRoot()
  const active = () => root.isConnected && $('panel').open && generation === visit &&
    Boolean(watch) === watching && snapshot?.self.id === hero && !historyView.active
  const visit = generation
  refreshLamps = lampPanel(root, {
    watching, active, protect: shieldRoadTransition,
    fresh: async () => {
      if (!active()) return
      if (parentCard) {
        const data = await replayData()
        if (!active() || live !== data) return
        update(data)
      } else if (!await refresh()) return
      return active() ? snapshot : null
    },
    act: reviewed => {
      if (!watch && !expedition && active() && !locked && snapshot.self.rev === reviewed.rev)
        return act('keep_light', { rev: reviewed.rev, light: reviewed.offer }, reviewed.hero)
    },
    tell: world && ((play, event) => {
      if (!active() || !stillAtStory(snapshot, play)) return
      keys.clear()
      $('panel').close()
      story.enter(snapshot, event, play)
    }),
  })
  controls()
}
async function openHuntHall() {
  const opened = snapshot
  if (watch || !opened?.tactics?.huntHall) return
  dialog('Dawnpost Hunt Hall')
  const root = document.createElement('div')
  $('copy').append(root)
  const active = () => !watch && root.isConnected && $('panel').open && snapshot?.self.id === opened.self.id
  const read = () => request('look', {}, opened.self.id)
  try {
    const state = await read()
    if (!active()) return
    if (!state.tactics.huntHall || state.self.rev !== opened.self.rev) {
      root.textContent = 'The captain moved. Reopen the hall.'
      return
    }
    huntHallPanel(root, state, {
      busy: locked || Boolean(expedition),
      browse: () => { if (active() && !snapshot.battle) $('ledger').click() },
      confirm: async action => {
        try {
          const fresh = await read()
          if (!active()) return
          if (locked || expedition || performance.now() < ready || fresh.self.rev !== opened.self.rev ||
              snapshot.self.rev !== opened.self.rev || !fresh.tactics.legalActions.includes(action)) {
            root.textContent = 'The party or challenge changed. Reopen the hall before choosing.'
            return
          }
          $('panel').close()
          await act(action, {rev: opened.self.rev}, opened.self.id)
        } catch { if (active()) root.textContent = 'Inspection failed. Reopen the hall.' }
      }
    })
  } catch { if (active()) root.textContent = 'Inspection failed. Reopen the hall.' }
}
$('company').onclick = () => {
  keys.clear()
  if (!watch) cancelTravel()
  if (!snapshot) return
  const town = canEdit()
  const turn = turnOrder(snapshot)
  const group = snapshot.party || [snapshot.self, ...(town ? groupFor(snapshot.self) : [])]
  dialog(
    town ? town.name : 'Bot party',
    watch
      ? turn
        ? 'Send one draft to the acting Bot or let the captain cover this turn.'
        : 'Watching this party in turn order.'
      : snapshot.battle
        ? 'Finish the encounter before changing companions in town.'
        : town
          ? 'Choose companions in turn order. Remove one to free a slot. Party members fight using the captain’s HP and level.'
          : 'Visit a town to change your party. Select a town on the map to travel.',
  )
  const play = world && !historyView.active && storyAtRest(snapshot)
  if (play) {
    const opened = snapshot.self
    option((play.cast ? 'Trail talk · ' : 'Town story · ') + play.title, (event) => {
      if ($('saveParty')?.dataset.dirty === 'true') {
        $('order').textContent = 'Confirm your formation before the story.'
        return
      }
      if (locked || historyView.active) return
      if (!stillAtStory(snapshot, play) || snapshot.self.id !== opened.id ||
          snapshot.self.rev !== opened.rev) {
        shieldRoadTransition(event)
        $('panel').close()
        $('company').focus()
        notice('The party changed. Reopen Party to see the current scene.')
        return
      }
      keys.clear()
      $('panel').close()
      story.enter(snapshot, event)
    }).id = play.cast ? 'trailStory' : 'townStory'
  }
  if (snapshot.town === 'Cinderwatch' && snapshot.self.hp && !snapshot.battle && lampState(snapshot))
    option('Two Lights', openLamps).id = 'lampDoor'
  offerWatchfire()
  const shield = snapshot.tactics?.shield
  if (!watch && !expedition && (shield?.ask || shield?.answer))
    option(shield.answer ? 'Guard requested · Review' : 'Ask another party to Guard', openShield)
  if (!watch && shield?.answered) {
    const note = document.createElement('p')
    note.textContent = 'Another party took the charge. Recheck the counter.'
    $('copy').append(note)
  }
  if (snapshot.lastPartyRune) {
    const last = document.createElement('p')
    last.textContent = 'Last rune used · Runekeeper · ' + runeResult(snapshot.lastPartyRune)
    $('copy').append(last)
  }
  if (pointBasis(snapshot, current())) option('Who opens? · ' + current().name, openTakePoint)
  const hall = snapshot.tactics?.huntHall
  if (!watch && hall && (hall.status === 'won' || town?.name === 'Dawnpost' || snapshot.battle?.target === hall.target))
    option(town?.name === 'Dawnpost' ? 'Hunt Hall' : 'Under the Bell', openHuntHall)
  if (expedition || expeditionPlan(snapshot)) {
    option('Shared expedition', showExpedition)
  }
  if (completedReturn && !expedition) {
    const original = completedReturn
    option('Return to Cinderwatch…', () => showReturnDraft(original)).id = 'openReturn'
  }
  if (turn) {
    const name = snapshot.party[snapshot.battle.slot].name
    option('Copy turn for ' + name, () => copyQuest(turn)).className = 'gold'
    if (watch) {
      const cover = turnOrder(snapshot, true)
      option('Copy captain takeover for one turn', () => copyQuest(cover))
    }
  }
  if (snapshot.party?.length > 1 && snapshot.town && snapshot.self.hp && !snapshot.battle) {
    option('Assign Bot turns', () => {
      if ($('saveParty')?.dataset.dirty === 'true') {
        $('order').textContent = 'Confirm the formation before assigning Bots.'
        return
      }
      dialog(
        'Assign Bot turns',
        'The captain can cover a linked Bot’s turn. Effective hits, blocks and heals can earn its own hero base XP when the captain qualifies. Direct contributors have priority for the 32 reward places. Changing formation clears links.',
        watch
          ? 'Send each draft to the captain’s original chat. Wait for confirmation before the next one.'
          : 'Select a companion to grant or remove control in town.',
      )
      if (watch && !parentCard && !expedition && linkBasis(snapshot))
        option('Set up remaining Bot turns together', () => {
          if (expedition || !linkBasis(snapshot)) return
          dialog(
            'Link independent Bots',
            'Check that all chats have stopped. Paste each Bot’s public watch link from its original chat. Never paste tokens.',
            'Only free seats are included. Grants last until cleared or the lineup changes. If interrupted, check the diamonds and reopen for the remaining seats.',
          )
          refreshAssignment = linkPanel(dispatchRoot(), snapshot, () => snapshot,
            id => request('watch', { id }))
        })
      refreshAssignment = assignPanel(
        dispatchRoot(),
        snapshot,
        watch
          ? null
          : (member, controller) => {
              if (!canEdit() || locked || performance.now() < ready) {
                $('linkHelp').textContent = 'Wait for recovery before assigning.'
                return
              }
              $('panel').close()
              act('assign', { member, controller })
            },
        copyQuest,
      )
      controls()
    })
  }
  partyEditor(
    $('copy'),
    roster,
    group.map((p) => ({ ...p, label: display(p) === p.name ? undefined : display(p) })),
    town
      ? (names) => {
          if (!canEdit()) return
          $('panel').close()
          act('party', { party: names })
        }
      : null,
  )
  if (snapshot.party?.some((m) => m.controlled) && town) {
    const warning = document.createElement('p')
    warning.textContent = 'Changing formation clears all Bot assignments.'
    $('saveParty').before(warning)
  }
  if (watch && drillSeat(snapshot) !== null) {
    const draft = option('Prepare Crownfall in the captain chat', () => rehearse('Ironwright'))
    draft.disabled = Boolean(expedition)
  }
  if (watch && canPrepareCommand(snapshot)) {
    const invitation = snapshot.town === 'Cinderwatch' ? 'Prepare First Command in the captain chat' :
      'Prepare First Command in the captain chat · First lessons require Cinderwatch'
    const draft = option(invitation, () => rehearse('Marshal'))
    draft.disabled = Boolean(expedition)
  }
  if (watch && runeOrder(snapshot)) {
    const draft = runeOrder(snapshot)
    option('Copy rune comparison for the captain chat', () => {
      if (!expedition && runeOrder(snapshot) === draft) copyQuest(draft, 'the captain')
    }).disabled = Boolean(expedition)
  }
  if (watch && !turn) {
    const draft = continueQuest(snapshot.self, snapshot.party)
    if (draft) option('Copy next quest for the original Bot chat', () => copyQuest(draft))
  }
  if (!watch && snapshot.party && snapshot.tactics?.training) {
    refreshTraining = trainingPanel($('copy'), (member, skill) => {
      if (!canEdit() || locked || performance.now() < ready || !snapshot.actions.includes('train'))
        return
      $('panel').close()
      if (member === 'Runekeeper' && expedition) return
      act('train', { member, skill }, member === 'Runekeeper' ? snapshot.self.id : undefined)
    }, rehearse, () => Boolean(expedition))
  }
  controls()
}
let detail = '',
  following = true
const { transition: shieldRoadTransition, repeated: repeatedRoadTap } = roadGestures()
const story = storyPanel(world, shieldRoadTransition)
let cast = []
$('talk').onclick = (event) => story.open(cast, event)
function describeModel(p, group) {
  $('model').textContent = p.name
  $('closeParty').disabled = !group.length
  $('discipline').textContent =
    detail === 'party' || detail === 'party-close' ? `Leader · Party of ${group.length + 1}` : p.role
}
function setDetail(mode) {
  story.close(false)
  detail = mode
  describeModel(roster[index], groupFor(roster[index]))
  $('realm').classList.toggle('inspecting', !!mode)
  $('select').hidden = !!mode
  $('studio').hidden = !mode
  for (const b of document.querySelectorAll('[data-detail]'))
    b.setAttribute('aria-pressed', String(mode === b.dataset.detail))
  world.inspect(mode)
}
$('inspect').onclick = () => {
  if (locked || snapshot || !world || $('select').hidden) return
  setDetail('outfit')
  $('leaveStudio').focus()
}
$('leaveStudio').onclick = () => {
  setDetail('')
  $('inspect').focus()
}
for (const b of document.querySelectorAll('[data-detail]'))
  b.onclick = () => setDetail(b.dataset.detail)
$('turnLeft').onclick = () => world.rotate(-Math.PI / 6)
$('turnRight').onclick = () => world.rotate(Math.PI / 6)
$('straight').onclick = () => world.rotate(0)
$('savePhoto').onclick = async () => {
  const button = $('savePhoto')
  if (!world || !detail || button.disabled) return
  button.disabled = true
  const mode = detail
  const pilot = index
  try {
    const image = await world.capturePortrait()
    if (detail !== mode || index !== pilot) return
    if (!image) return notice('Could not save the portrait. Try again.')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(image)
    link.download = 'Agenturers-' + mode + '.png'
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    link.click()
  } catch {
    notice('The browser could not save this portrait.')
  } finally {
    button.disabled = false
  }
}
$('previousModel').onclick = () => select(index - 1)
$('nextModel').onclick = () => select(index + 1)
$('lens').onclick = () => {
  following = !following
  world.followLeader(following)
  $('lens').textContent = following ? 'Wide view' : 'Close view'
}
function select(i) {
  story.close(false)
  index = (i + roster.length) % roster.length
  const p = roster[index]
  $('name').textContent = p.label || p.name
  $('class').textContent = (p.label ? p.name + ' · ' : '') + p.role
  $('style').textContent = p.style
  $('join').textContent = storage.get(p.name) ? 'Resume' : 'Enter world'
  const group = groupFor(p)
  describeModel(p, group)
  cast = [p, ...group].map(member => member.name)
  paintCompany($('lineup'), [p, ...group])
  world?.roster(p.role, p.name, group)
  if (detail === 'party-close' && !group.length) setDetail('party')
  else if (detail) world.inspect(detail)
}
$('prev').onclick = () => select(index - 1)
$('next').onclick = () => select(index + 1)
$('roster').onclick = () => {
  dialog('Adventurers')
  roster.forEach((p, i) => {
    const row = option(p.label || p.name, () => {
      $('panel').close()
      select(i)
    })
    row.className = 'seat'
    row.prepend(portrait(p))
    const role = document.createElement('span')
    role.textContent = p.role
    row.append(role)
  })
}
$('launch').onclick = () => {
  const leader = roster[index]
  const group = groupFor(leader)
  const prompt = quest(leader, group)
  dialog('Play with Grok Bot', 'First, enable Agenturers World in Connect apps.' +
    (group.length ? ' One captain plays unlinked seats. For independent chats, set up Bot turns.' : ''))
  const connector = document.createElement('details')
  connector.id = 'questConnector'
  const summary = document.createElement('summary')
  summary.textContent = 'Connector address'
  const help = document.createElement('p')
  help.textContent = 'If only the duel appears, add Agenturers World as a Remote HTTPS connector.'
  const address = document.createElement('input')
  address.readOnly = true
  address.setAttribute('aria-label', 'Agenturers World connector address')
  address.value = 'https://agenturers-grok.mitchellknoth.workers.dev/mcp?world=v1'
  address.onfocus = () => address.select()
  connector.append(summary, help, address)
  const actions = document.createElement('div')
  actions.className = 'quest-actions'
  const a = document.createElement('a')
  a.href = 'grokbot://app/v1/prompt?text=' + encodeURIComponent(prompt)
  a.textContent = 'Open Grok Bot'
  a.className = 'gold'
  const copy = document.createElement('button')
  copy.textContent = 'Copy quest'
  copy.onclick = () => copyQuest(prompt)
  actions.append(a, copy)
  const rewards = document.createElement('p')
  rewards.textContent = 'The captain earns one reward per qualifying kill, however many unlinked seats you play. To earn personal XP, each linked guest must contribute on its own turn. Link saves in town for a shared expedition.'
  $('copy').append(connector, actions)
  if (group.length)
    option('Set up Bot turns', () => {
      dialog(
        'Gather your party',
        'Give each Bot its draft in the original chat. It keeps its token and hero ID together, returns a watch link and waits.',
        'Open the captain’s link in town. Choose Party → Assign Bot turns and enter each companion’s link.',
      )
      prepareParty(dispatchRoot(), leader, group)
    })
  $('copy').append(rewards)
}
function dispatchRoot() {
  const section = document.createElement('section')
  $('copy').append(section)
  return section
}
function showReturnDraft(original) {
  if (expedition || completedReturn !== original) return notice('The party state changed. Reopen Party.')
  dialog('Return to Cinderwatch', 'Keep adventuring with fresh orders, or copy a travel draft for Marshal’s original chat. Confirm every move there. An encounter ends the return.',
    'Use this only after checking that every expedition chat has stopped, including orders opened elsewhere.')
  const manual = document.createElement('textarea')
  manual.id = 'returnManual'
  manual.hidden = true
  manual.readOnly = true
  manual.rows = 4
  manual.setAttribute('aria-label', 'Copy return draft manually')
  const current = () => manual.isConnected && $('panel').open && !expedition && completedReturn === original
  const copy = option('All chats stopped · Copy return draft', async () => {
    if (!current()) return
    try {
      if (!(await copyText(original, current))) return
    } catch {
      if (!current()) return
      manual.value = original
      manual.hidden = false
      manual.focus()
      manual.select()
      return
    }
    if (current()) {
      $('panel').close()
      notice('Draft copied for the captain')
    }
  })
  copy.id = 'copyReturn'
  $('copy').append(manual)
}
async function copyQuest(prompt, recipient) {
  const content = $('copy').firstElementChild
  const active = () => content?.isConnected && $('panel').open
  try {
    if (!(await copyText(prompt, active)) || !active()) return
    $('panel').close()
    notice(recipient ? 'Draft copied for the captain' : 'Quest copied')
  } catch {
    if (active()) dialog('Quest', prompt)
  }
}
let refreshExperience
$('experience').onclick = () => {
  if (!snapshot || historyView.active) return
  keys.clear()
  if (!watch) cancelTravel()
  dialog('Hero record')
  refreshExperience = showExperience($('copy'), snapshot.self, Boolean(watch || parentCard))
  refreshExperience(snapshot)
}
let refreshSigils, refreshHunts, refreshTraining, refreshAssignment
$('sigils').onclick = () => {
  keys.clear()
  dialog('Hero sigils')
  refreshSigils = showSigils(
    $('copy'),
    watch
      ? null
      : (sigil) => {
          if (locked || performance.now() < ready || !snapshot.tactics?.sigils?.includes(sigil))
            return
          $('panel').close()
          cancelTravel()
          act('attune', { sigil })
        },
    watch
      ? async () => {
          const data = await replayData()
          if (!live || historyView.active || expedition) return null
          // A newer poll may have won the race without changing the offer.
          // Never replace it with an older response.
          if (live === data) update(data)
          else if (reviewBasis(live) !== reviewBasis(data)) return null
          return data
        }
      : null,
  )
  controls()
}
function clearPanel() {
  const manual = $('manualSigil')
  if (manual) {
    manual.value = ''
    manual.hidden = true
  }
  shieldLauncher = null
  refreshShield = null
  refreshFire = null
  refreshLamps = null
  pointDraft = null
  refreshAssignment = null
  refreshTraining = null
  refreshDrill = null
  refreshExpedition = null
  if (refreshExperience) $('copy').querySelector('.hero-record')?.remove()
  refreshExperience = null
  refreshSigils = null
  refreshHunts = null
}
$('panel').addEventListener('close', () => {
  // A dialog can be closed and reopened in the same task. The browser
  // queues close, so a late event belongs to the outgoing content.
  if (!$('panel').open) clearPanel()
})

function distance(d) {
  return Math.hypot(snapshot.self.x - d.x, snapshot.self.z - d.z)
}
function enemies() {
  return snapshot.enemies.filter((d) => d.hp).sort((a, b) => distance(a) - distance(b))
}
function current() {
  return enemies().find((e) => e.id === focus)
}
function range() {
  return snapshot.tactics?.reach ?? { warden: 10, seer: 14, ranger: 18 }[snapshot.self.role]
}
let refreshFire
function offerWatchfire() {
  if (expedition) return
  const town = watchfireTown(snapshot)
  if (watch) {
    const draft = watchfireOrder(snapshot)
    if (!draft) return
    const unchanged = () => !expedition && !historyView.active && watchfireOrder(snapshot) === draft
    const button = option(town ? 'Copy Watchfire choice for this Bot' : 'Copy a charged Guard decision', () => {
      if (unchanged()) copyQuest(draft)
    })
    button.id = 'wfDraft'
    refreshFire = () => { button.disabled = !unchanged() }
    return
  }
  const battle = watchfireChoice(snapshot)?.signal
  if (!town && !battle) return
  const {id, rev} = snapshot.self
  const button = option('Watchfire', event => {
    if ($('saveParty')?.dataset.dirty === 'true') {
      $('order').textContent = 'Confirm the formation before learning.'
      $('order').scrollIntoView({block:'nearest'})
      return
    }
    if (!button.disabled) openWatchfire(event)
  })
  button.id = 'wfOpen'
  refreshFire = (_, busy) => {
    const choice = watchfireChoice(snapshot)
    button.disabled = Boolean(busy || expedition || choice?.id !== id || choice.rev !== rev)
    const title = battle ? 'Review ' + skillName(battle.kind) + ' Guard' :
      'Watchfire · ' + (choice?.learned ? skillName(choice.learned) : 'Personal lesson')
    if (title !== button.textContent) button.textContent = title
  }
}
function openWatchfire(event) {
  const choice = watchfireChoice(snapshot)
  if (!choice || expedition || watch) return
  keys.clear()
  cancelTravel()
  shieldRoadTransition(event)
  const g = generation
  dialog('Watchfire')
  if (event.currentTarget.classList.contains('shield-hint'))
    shieldLauncher = { button: event.currentTarget, generation, hero: choice.id }
  const root = document.createElement('div')
  $('copy').append(root)
  const active = () => root.isConnected && $('panel').open && !watch && !expedition && generation === g
  refreshFire = watchfirePanel(root, choice, {
    active,
    inspect: () => request('look', {}, choice.id),
    protect: shieldRoadTransition,
    commit: ({action, ...params}) => {
      if (!active() || locked || performance.now() < ready ||
          JSON.stringify(watchfireChoice(snapshot)) !== JSON.stringify(choice)) return
      $('panel').close()
      act(action, params, choice.id)
    }
  })
  controls()
}
let refreshShield, shieldLauncher
function shieldBasis(s) {
  const shield = s.tactics?.shield
  if (watch || expedition || !s.battle || !(shield?.ask || shield?.answer)) return null
  const foe = s.enemies.find(e => e.id === s.battle.target)
  if (!foe?.forecast) return null
  return JSON.stringify([s.self.id, s.self.rev, s.self.hp, s.battle, foe.hp, foe.forecast, shield])
}
function openShield(event) {
  const state = snapshot, basis = shieldBasis(state)
  if (!basis) return
  const { ask, answer } = state.tactics.shield
  const foe = state.enemies.find(e => e.id === state.battle.target)
  const {rev, id} = state.self
  dialog(answer ? 'Answer the Shield Call?' : 'Call for Guard?',
    answer ? 'Take the charged counter from ' + foe.name + '. Guard earns no direct hit credit. Next seat · ' +
      state.party[answer.nextSlot].name + (answer.setup ? '. Uses your pending ' + skillName(answer.setup) + ' setup.' : '.')
      : 'Hit ' + foe.name + ' and ask another captain to take the next charged counter. Either party can still act.')
  if (event?.currentTarget?.classList.contains('shield-hint'))
    shieldLauncher = { button: event.currentTarget, generation, hero: id }
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  $('copy').append(status)
  const choices = (ask ?? ['guard']).map(action => {
    const shieldQuote = answer ? {damage: 0, cost: answer.cost} : state.tactics.shield.quotes[action]
    const label = answer ? 'Answer with Guard · −' + answer.cost + ' HP' :
      skillName(action) + ' & call · ' + shieldQuote.damage + ' damage · −' + shieldQuote.cost + ' HP'
    return option(label, () => {
      if (!refreshShield || stale || shieldBasis(snapshot) !== basis || locked || performance.now() < ready) return
      $('panel').close()
      act(action, {rev, shieldQuote, guardCall: answer?.key ?? 'ask', ...(!answer && {target: foe.id})}, id)
    })
  })
  let stale = false
  refreshShield = busy => {
    stale ||= shieldBasis(snapshot) !== basis
    for (const choice of choices) choice.setAttribute('aria-disabled', String(stale || busy))
    const message = stale ? 'This exchange changed. Reopen Party to review the next choice.' :
      busy ? 'Recovering…' : ''
    if (message !== status.textContent) status.textContent = message
  }
  controls()
}
// Bind an opening decision to the observed party, its grants and this foe.
let pointDraft
function pointBasis(s, foe) {
  if (watch || expedition || !s?.self.hp || s.self.level < 4 || !(s.party?.length > 1) ||
      s.battle || !foe?.hp || !foe.inRange || !s.actions.includes('engage')) return null
  return JSON.stringify([s.self.id, s.self.rev, s.self.hp, s.self.xp, foe.id, foe.hp, foe.markedMs > 0, foe.forecast?.charged, s.party, s.tactics?.watchfire?.formation?.[foe.id]])
}
function openTakePoint() {
  cancelTravel()
  const foe = current()
  const basis = pointBasis(snapshot, foe)
  if (!basis) return
  const draft = { basis }
  const { id, rev } = snapshot.self
  const party = snapshot.party
  dialog('Who opens against ' + foe.name + '?',
    'Pick the opener → next pilot. The party shares HP. Linked Bots decide their own turns and earn personal XP through effective contributions.')
  pointDraft = draft
  $('copy').firstElementChild.className = 'point-guide'
  const fire = snapshot.tactics?.watchfire
  const formation = fire?.formation?.[foe.id]
  if (formation?.openers.length) {
    const advice = document.createElement('p')
    advice.textContent = 'Open with ' + formation.openers.join(' or ') + ' for your ' + skillName(fire.kind) +
      ' Guard on turn ' + formation.turn + ' if the guardian survives and no other party acts.'
    $('copy').append(advice)
  }
  const label = m => m.name + (m.controlled ? ' · linked Bot' : ' · captain plays')
  draft.buttons = party.map((m, slot) => option(label(m) + ' → ' + party[(slot + 1) % party.length].name, async () => {
    if (draft.checking || pointDraft !== draft) return
    draft.checking = true
    controls()
    try {
      const fresh = await request('look', {}, id)
      if (pointDraft !== draft || !$('panel').open) return
      if (pointBasis(fresh, fresh.enemies.find(e => e.id === foe.id)) !== basis ||
          pointBasis(snapshot, current()) !== basis || locked || performance.now() < ready || fresh.tactics.cooldownMs) {
        $('panel').close()
        notice('Opening changed or recovering. Review the target again.')
        return
      }
      $('panel').close()
      await act('engage', { rev, target: foe.id, ...(slot && { opener: m.name }) }, id)
    } catch (err) {
      if (pointDraft === draft) notice(err.message)
    } finally {
      draft.checking = false
      if (pointDraft === draft) controls()
    }
  }))
  controls()
}
function setTarget(d, aim, rendered = false) {
  if (pointDraft && pointBasis(snapshot, d) !== pointDraft.basis) {
    pointDraft = null
    if ($('panel').open) $('panel').close()
    notice('Opening changed. Review the target again.')
  }
  focus = d?.id || ''
  $('focus').hidden = !d
  $('engage').hidden = !d || !snapshot.self.hp
  $('engage').textContent = d?.inRange ? 'Engage' : 'Approach'
  if (d) {
    const n = Math.ceil(distance(d))
    $('target').textContent =
      d.name +
      '  ·  Lv ' +
      d.level +
      '  ·  ' +
      d.hp +
      ' HP' +
      (snapshot.battle ? '' : '  ·  ' + n + 'm  ›')
    $('target').setAttribute(
      'aria-label',
      (snapshot.battle ? 'Encounter target' : 'Cycle targets') +
        ' · ' +
        d.name +
        ' · ' +
        d.hp +
        ' HP',
    )
    $('enemy').max = d.maxHp
    $('enemy').value = d.hp
    if (aim) world?.aim(d)
  }
  showForecast(d)
  if (!rendered) world?.setWorld(snapshot, focus, [])
}
function showForecast(enemy) {
  const f =
    (!snapshot.party || snapshot.battle) && enemy?.inRange && snapshot.self.hp && enemy.forecast
  const warning = $('forecast')
  warning.hidden = !f
  if (f) {
    clearApproachHint()
    const { text, tone } = counterWarning(enemy, snapshot.self.hp, snapshot.tactics?.guarding)
    warning.className = tone
    const prepares = Object.entries(f.prepares ?? {}).map(([move, skill]) =>
      skillName(move) + ' prepares ' + skillName(skill))
    warning.textContent = [text, ...prepares].join(' · ')
  }
  const amounts = {
    strike: f?.strikeDamage,
    mark: f?.markDamage,
    guard: f
      ? f.attackCounterDamage != null
        ? 'Take ' + f.guardedDamage
        : snapshot.tactics?.guarding
          ? 'Raised'
          : 'Block ' + (f.incomingDamage - f.guardedDamage)
      : undefined,
    rest:
      snapshot.self.hp && (f || snapshot.tactics?.restHp)
        ? '+' + (snapshot.tactics?.restHp ?? Math.min(12, snapshot.self.maxHp - snapshot.self.hp))
        : undefined,
  }
  for (const b of buttons) {
    const move = b.dataset.act
    const amount = amounts[move]
    if (amount != null) {
      b.dataset.amount = amount
      b.setAttribute('aria-label', move + ' · ' + amount + (amount === 'Raised' ? '' : ' HP') +
        (move === 'mark' && f?.markCounterDamage != null ? ' · Counter if foe survives −' + f.markCounterDamage + ' HP' : ''))
    } else {
      delete b.dataset.amount
      b.removeAttribute('aria-label')
    }
    if (move === 'rest' && f?.restCounterDamage != null) {
      b.dataset.amount += ' / −' + f.restCounterDamage
      b.setAttribute(
        'aria-label',
        'Rest · heal ' + snapshot.tactics.restHp + ', take ' + f.restCounterDamage + ' HP',
      )
    }
    if (move === 'guard')
      b.classList.toggle('raised', !!snapshot.tactics?.guarding && !!snapshot.self.hp)
  }
}
function paintHero(self, name = display(self)) {
  $('hero').textContent = name
  $('level').textContent = self.level
  const unlocked = self.level >= 2 && !self.sigil && !watch
  const label = sigilTitle(self.sigil)
  $('sigilName').textContent = unlocked ? 'Choose' : label
  $('sigils').dataset.sigil = self.sigil || ''
  $('sigils').classList.toggle('unclaimed', unlocked)
  $('sigils').setAttribute(
    'aria-label',
    'Level ' +
      self.level +
      ' · ' +
      (unlocked ? 'Choose a sigil' : label + (self.sigil ? ' sigil' : '')),
  )
  $('health').textContent = self.hp + ' / ' + self.maxHp + ' HP'
  $('life').max = self.maxHp
  $('life').value = self.hp
  $('experience').setAttribute('aria-label', 'Hero record · ' + self.hp + ' HP · ' + self.xp + ' XP · ' + self.kills + ' slain')
  $('xp').value = self.xp % 50
  $('progress').textContent = (self.xp % 50) + ' / 50 XP · ' + self.kills + ' slain'
  $('zone').textContent = place(self.x, self.z)
  return { label, unlocked }
}

let live, replayRequest
function acceptWatch(data, id) {
  if (!newerWatch(live?.self, data.self, lastResponse, id)) return false
  lastResponse = Math.max(lastResponse, id)
  return true
}
async function replayData(recentSignal) {
  // A timed-out card request must never be accepted as a numbered live poll.
  const g = generation,
    number = ++seq,
    id = recentSignal ? 'recent-' + number : number
  if (parentCard && replayRequest) throw Error('Another history read is pending')
  const data = parentCard
    ? await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          if (replayRequest?.id === id) replayRequest = null
          reject(Error('History read timed out'))
        }, 9000)
        replayRequest = { id, resolve, reject, timeout }
        // Release only this card read. The host may still deliver its reply.
        recentSignal?.addEventListener('abort', () => {
          if (replayRequest?.id !== id) return
          clearTimeout(timeout)
          replayRequest = null
          reject(recentSignal.reason)
        }, { once: true })
        send('tools/call', { name: 'watch_world', arguments: { id: watch, replay: true } }, id)
      })
    : await request('watch', { id: watch, replay: true })
  if (g !== generation || data.self.id !== watch) throw Error('Spectator changed')
  if (recentSignal) {
    if (data.self.rev < live.self.rev || data.self.xp < live.self.xp)
      throw Error('Live has advanced')
    return data
  }
  if (acceptWatch(data, id)) live = data
  return data
}
const historyView = theater(
  world,
  (state, captainName) => {
    paintHero(state.self, captainName)
    $('near').textContent = 'Recorded expedition'
    drawMap($('radar'), false, state)
  },
  replayData,
  () => {
    // Start afresh at the latest live poll, without playing the backlog twice.
    snapshot = null
    focus = ''
    update(live)
  },
  notice,
)
function update(s) {
  story.observe(s)
  if (watch) {
    const {
      self, players, enemies, events, actions, hunts, tactics, party, town, battle, replay,
      lastPartyRune, sigilRecord, keepLight,
    } = s
    live = {
      self, players, enemies, events, actions, hunts, tactics, party, town, battle, replay,
      lastPartyRune, sigilRecord, keepLight,
    }
  }

  let finish = ''
  if (expedition) {
    const progress = expeditionProgress(expedition, s)
    if (watch && progress.end) completedReturn = observedReturn(expedition, s, progress)
    refreshExpedition?.(progress, Boolean(completedReturn))
    if (progress.end) {
      expedition = null
      if (!refreshExpedition || !$('panel').open) finish = expeditionNotice(progress)
    }
  }
  if (completedReturn && completedReturn !== returnDraft(s)) {
    completedReturn = null
    const manual = $('returnManual')
    if (manual) {
      manual.value = ''
      manual.hidden = true
    }
    for (const id of ['openReturn', 'copyReturn']) if ($(id)) $(id).disabled = true
  }
  if (watch && historyView.active) {
    if (finish) notice(finish, true)
    return
  }
  const entering = s.battle && snapshot?.battle?.target !== s.battle.target
  const leaving = snapshot?.battle && !s.battle
  if ($('panel').open && ($('seats') || $('watchId'))) {
    if (snapshot?.self.rev !== s.self.rev) $('panel').close()
  }
  if (entering || leaving) {
    keys.clear()
    cancelTravel()
    if ($('panel').open && !refreshExpedition && !refreshShield && !$('copy').querySelector('.watchfire')) $('panel').close()
  }
  if (
    (leaving || (s.battle && snapshot?.battle?.turn !== s.battle.turn)) &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    animationUntil = performance.now() + 1050
  // An inspection may resume partway through a cooldown. A local re-render
  // of the same snapshot (e.g. selecting a hunt) must not restart it.
  if (!watch && s !== snapshot) {
    clearTimeout(recoveryTimer)
    const remaining = Math.max(s.tactics?.cooldownMs ?? 0, animationUntil - performance.now())
    ready = remaining > 0 ? performance.now() + remaining + 25 : 0
    if (remaining > 0) recoveryTimer = setTimeout(controls, remaining + 40)
  }
  const before = snapshot?.self
  const previousTown = snapshot?.town
  const acknowledged = !watch && s.tactics?.shield?.answered && !snapshot?.tactics?.shield?.answered
  const previousHall = snapshot?.tactics?.huntHall?.status
  const priorTraining = snapshot?.tactics?.training
  const previousHunts = snapshot?.hunts
  const { self, players, enemies: foes, events } = s
  snapshot = {
    self,
    players,
    enemies: foes,
    events,
    actions: s.actions,
    hunts: s.hunts ?? [],
    tactics: s.tactics,
    party: s.party,
    town: s.town,
    battle: s.battle,
    keepLight: s.keepLight,
    lastPartyRune: s.lastPartyRune,
    sigilRecord: s.sigilRecord,
    assistsPending: s.assistsPending,
    replay: expedition ? s.replay : undefined,
  }
  const fresh = before ? events.filter((e) => Number(e.id) > lastEvent) : []
  lastEvent = Math.max(lastEvent, ...events.map((e) => Number(e.id)))
  $('select').hidden = true
  $('game').hidden = false
  $('realm').classList.add('playing')
  const { label, unlocked } = paintHero(self)
  $('recentScene').hidden = !watch
  $('replay').hidden = !watch || !self.rev
  $('near').textContent =
    players.length + ' nearby · ' + Math.round(self.x) + ', ' + Math.round(self.z)
  const fighting = !!s.battle
  $('realm').classList.toggle('fighting', fighting)
  $('fighter').hidden = !fighting
  $('company').hidden = !!watch && !s.party
  if (s.party) {
    showCast()
    if (!watch && (!before || self.rev !== before.rev)) {
      const names = JSON.stringify(s.party.slice(1).map((p) => p.name))
      if (names !== storage.get(lineupKey(self))) storage.set(lineupKey(self), names)
    }
  } else {
    $('beat').hidden = true
    $('company').removeAttribute('aria-label')
    delete $('company').dataset.party
    $('company').textContent = 'Form party'
  }
  $('zone').textContent = s.town || place(self.x, self.z)
  let announcement = ''
  if (!watch && atLodge(s) && previousTown !== s.town) announcement = 'Survey Lodge · Open the map to compare hunt routes.'
  $('turn').hidden = !fighting
  if (fighting) {
    const actor = s.party[s.battle.slot]
    const turn = 'Turn ' + s.battle.turn + '  ·  '
    const actorName = display(actor)
    const shield = !watch && !expedition && s.tactics?.shield
    const signal = !watch && !expedition && watchfireChoice(s)?.signal
    const hint = shield?.answer ? 'Review Guard request' : shield?.ask ? 'Review Shield Call' :
      signal ? 'Review ' + skillName(signal.kind) + ' Guard' : ''
    const role = '  ·  ' + (actor.controlled ? 'Bot turn' : actor.role)
    const text = turn + actorName + role
    const setup = {
      trace: 'Trace · Strike stays marked',
      wellspring: 'Wellspring · +6 to Strike or Mark',
      cover: 'Cover · next attack takes up to 6 less counter damage',
      challenge: 'Challenge · +6 to Strike',
      volley: 'Volley · +8 to Mark',
    }[s.battle.setup] ?? ''
    if ($('turn').textContent !== text + hint + setup) {
      const order = document.createElement('span')
      order.className = 'turn-order'
      const name = document.createElement('span')
      name.textContent = actorName
      order.append(turn, name, role)
      order.title = text
      $('turn').replaceChildren(order)
      if (hint) {
        const review = document.createElement('button')
        review.type = 'button'
        review.className = 'shield-hint'
        review.setAttribute('aria-haspopup', 'dialog')
        review.textContent = hint
        review.onclick = (shield?.ask || shield?.answer) ? openShield : openWatchfire
        $('turn').append(review)
      }
      if (setup) {
        const bonus = document.createElement('span')
        bonus.className = 'setup'
        bonus.textContent = setup
        $('turn').append(bonus)
      }
    }
  }
  $('explore').hidden = !!watch || !s.party || fighting
  $('action').hidden = !!watch || (!!s.party && !fighting)
  $('flee').hidden = !!watch || !fighting
  $('map').disabled = $('ledger').disabled = fighting
  $('target').disabled = fighting

  $('camp').textContent = !self.hp ? 'Revive' : 'Rest'
  $('camp').hidden = self.hp === self.maxHp
  $('exit').hidden = parentCard
  $('share').hidden = parentCard
  $('hint').textContent = watch
    ? 'Spectating'
    : fighting
      ? ''
      : self.hp
        ? s.town
          ? s.town +
            (s.tactics?.huntHall && s.town === 'Dawnpost' ? ' · Party → Hunt Hall' : s.actions.includes('train') ? ' · Open Party to train' : ' · Change companions here')
          : 'Tap to travel · Drag to look · Map to explore'
        : 'Rest to revive at Cinderwatch'
  if (watch && !fighting) {
    const tip = document.createElement('span')
    tip.textContent = ' · Drag to orbit'
    $('hint').append(tip)
  }
  // History can guide initial framing without reanimating previous turns.
  const aimed = watch && watchedOpponent(self.id, before ? fresh : events, foes, snapshot.hunts)
  const quarry = tracked && foes.find((e) => e.id === tracked.id)
  // Elites orbit their home by one unit. Stop inside that margin, even while
  // the quarry is respawning, so it cannot walk out of reach before the next turn.
  const arrived = quarry && distance(tracked) <= range() - 1 + 0.001
  if (arrived && pending === tracked) {
    pending = null
    $('stop').hidden = true
  }
  const acquired = arrived && quarry.hp && focus !== quarry.id
  const chosen = fighting
    ? foes.find((d) => d.id === s.battle.target)
    : arrived
      ? quarry.hp
        ? quarry
        : undefined
      : tracked && pending === tracked
        ? undefined
        : aimed || current() || enemies()[0]
  focus = chosen?.id || ''
  world?.setWorld(snapshot, focus, fresh)
  setTarget(chosen, entering || acquired || !before || !!aimed, true)
  const own = fresh.filter((e) => e.actor === self.id || e.target === self.id)
  if (watch && before && own.length) {
    const route = watchedRally(before, own, snapshot.hunts)
    if (route) world?.followRally(route)
    else world?.endRoute()
  }
  if (!before)
    $('readout').textContent = watch
      ? 'Watching ' + self.name
      : s.party
        ? 'Travel near a foe or select Engage'
        : chosen?.inRange
          ? 'Choose your move'
          : 'Find a foe in the Marches'
  if (own.length) {
    const lines = own
      .filter((e) => e.action !== 'move')
      .slice(-2)
      .map((e) => {
        if (e.action === 'assign') return 'Bot assignment updated'
        if (e.action === 'train') {
          const learned = !watch && priorTraining && Object.entries(s.tactics.training ?? {})
            .find(([name, skill]) => skill && skill !== priorTraining[name])
          return learned ? learned[0] + ' learned ' + skillName(learned[1]) : 'Training completed'
        }
        if (e.action === 'party') return 'Party assembled'
        if (e.action === 'flee') return 'Returned to ' + s.town
        if (e.action === 'engage') return 'Encounter'
        if (e.action === 'attune') return 'Attuned to ' + label
        if (e.action === 'rest') return 'Rest · +' + e.amount + ' HP'
        if (e.action === 'guard') return e.signal ? 'Guard · ' + skillName(e.signal) : 'Guard raised'
        return e.target === self.id
          ? '−' + e.amount + ' HP'
          : e.action + ' · ' + e.amount + ' damage'
      })
    $('readout').textContent = lines.join('   /   ') || place(self.x, self.z)
  }
  if (entering) {
    const call = document.createElement('span')
    call.className = 'arrival'
    call.textContent = 'Encounter · ' + chosen?.name
    $('readout').replaceChildren(call)
  } else if (leaving && !own.length) $('readout').textContent = 'Encounter ended'
  // A delayed poll may include both a new trophy and a respawn. Resolve
  // the arrival before dropping its route and give the reward text priority.
  if (acquired) $('readout').textContent = tracked.region
  if (before && self.xp > before.xp) {
    const level = self.level > before.level
    $('readout').textContent =
      (self.kills > before.kills ? 'Victory' : 'XP gained') + ' · +' + (self.xp - before.xp) + ' XP' + (level ? ' · Level ' + self.level : '')
    if (level) world?.cue('level')
    if (unlocked && (before.level < 2 || (self.name === 'Marshal' && before.level < 3 && self.level >= 3)))
      $('readout').textContent += ' · Choose a sigil'
    if (before.level < 3 && self.level >= 3 && s.tactics?.training && !watch)
      $('readout').textContent += Object.hasOwn(s.tactics.training, 'Marshal') ? ' · First Command in Cinderwatch' : ' · Train in town'
  }
  const prize =
    previousHunts &&
    snapshot.hunts.find(
      (h) => h.earned && previousHunts.some((old) => old.id === h.id && !old.earned),
    )
  if (prize) {
    announcement = 'Trophy earned · ' + prize.name + ' · +' + prize.bonusXp + ' XP bonus'
    if (prize.id === tracked?.id) cancelTravel()
  }
  if (!watch && s.tactics?.huntHall?.status === 'won') {
    const atHall = s.town === 'Dawnpost' && !s.battle && self.hp > 0
    $('hint').textContent = atHall ? 'Kiln pennant ready · Party → Hunt Hall' : 'Kiln pennant ready · Party → Under the Bell'
    if (previousHall !== 'won' || before?.id !== self.id || (atHall && previousTown !== s.town))
      announcement = atHall ? 'Under the Bell complete. Mount your kiln pennant here.' :
        'Under the Bell complete. Return to Dawnpost to mount your kiln pennant.'
  }
  if (tracked && arrived && !quarry.hp)
    $('readout').textContent =
      tracked.name + ' returns in ' + Math.ceil(quarry.respawnMs / 1000) + 's'
  if (!self.hp) {
    cancelTravel()
    $('readout').textContent = 'Fallen in ' + place(self.x, self.z)
  }
  const earned = snapshot.hunts.filter((h) => h.earned).length
  const rallies = snapshot.hunts.filter(rallying).length
  $('ledger').textContent = 'Hunts · ' + earned + ' / ' + snapshot.hunts.length
  if (rallies) {
    const line = document.createElement('span')
    line.textContent = rallies + (rallies === 1 ? ' rally' : ' rallies')
    $('ledger').append(line)
  }
  $('ledger').hidden = !snapshot.hunts.length
  if (tracked && pending) {
    $('stop').textContent = 'Stop · ' + Math.ceil(distance(tracked)) + 'm'
    if (!before || self.xp === before.xp) $('readout').textContent = 'Hunting · ' + tracked.name
  }
  drawMap($('radar'), false, snapshot, tracked)
  if ($('panel').open && $('atlas')) {
    drawMap($('atlas'), true, snapshot, tracked)
    refreshHunts?.(snapshot)
  }
  if (!fighting && self.hp && s.town === 'Cinderwatch' && lampState(s) &&
      (s.keepLight.state !== 'empty' || s.hunts?.some(h => h.id === 'e-39' && h.earned))) {
    const sign = s.keepLight.state === 'waiting' ? 'One light waits' :
      s.keepLight.state === 'paired' ? 'Both lamps burn' : 'Cinderwatch'
    $('hint').textContent = sign + ' · Party → Two Lights'
  }
  if (acknowledged) announcement = 'Another party took the charge. Recheck the counter.'
  // A trophy can arrive in the same snapshot as the second victory.
  if (finish || announcement) notice([finish, announcement].filter(Boolean).join('\n'), Boolean(finish))
  controls()
}
function controls() {
  const busy = locked || performance.now() < ready
  for (const id of ['camp', 'flee', 'engage']) $(id).disabled = busy
  const telling = $('townStory') ?? $('trailStory')
  if (telling && $('panel').open) telling.disabled = locked
  if ($('saveParty') && snapshot) $('saveParty').disabled = busy || !canEdit()
  if (snapshot && $('panel').open) {
    refreshLamps?.(snapshot, busy, Boolean(expedition))
    refreshFire?.(snapshot, busy)
    refreshShield?.(busy)
    refreshAssignment?.(busy)
    if (pointDraft) {
      for (const button of pointDraft.buttons) button.disabled = busy || Boolean(pointDraft.checking)
    }
    refreshDrill?.(snapshot, busy, Boolean(expedition))
    refreshExperience?.(snapshot)
    refreshSigils?.(snapshot, busy, Boolean(expedition))
    refreshTraining?.(snapshot, busy)
  }
  for (const b of buttons) {
    const type = b.dataset.act
    b.disabled =
      locked ||
      performance.now() < ready ||
      !snapshot?.actions.includes(type) ||
      (['strike', 'mark'].includes(type) && !current())
    if (type === 'rest') b.lastChild.textContent = snapshot?.self.hp ? 'Rest' : 'Revive'
  }
}
async function request(path, body = {}, expectedHero) {
  const headers = { 'content-type': 'application/json' }
  if (expectedHero) headers['x-expected-hero'] = expectedHero
  if (token && path !== 'watch') headers.authorization = 'Bearer ' + token
  const result = await fetch('/world/' + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  })
  const data = await result.json()
  if (!result.ok)
    throw Object.assign(Error(data.error || 'World unavailable'), { status: result.status })
  return data
}
async function enter() {
  if (locked) return
  const p = roster[index],
    g = ++generation
  token = storage.get(p.name) || ''
  locked = true
  $('join').disabled = true
  try {
    const s = token
      ? await request('look')
      : await request('join', { name: p.name, role: p.role, party: groupFor(p).map((m) => m.name) })
    if (g !== generation) return
    if (s.token) {
      token = s.token
      storage.set(p.name, token)
    }
    update(s)
    poll()
  } catch (err) {
    if (err.status === 401) {
      storage.set(p.name, '')
      select(index)
      notice('That save has expired. Enter again for a new hero.')
    } else notice(err.message)
  } finally {
    locked = false
    $('join').disabled = false
    controls()
  }
}
$('join').onclick = enter
$('exit').onclick = () => {
  clearTimeout(timer)
  clearTimeout(recoveryTimer)
  ready = animationUntil = 0
  generation++
  historyView.reset()
  live = replayRequest = null
  cancelTravel()
  keys.clear()
  snapshot = null
  expedition = completedReturn = null
  clearTimeout(noticeTimer)
  $('notice').hidden = true
  token = ''
  watch = ''
  focus = ''
  lastEvent = 0
  locked = false
  $('game').hidden = true
  $('select').hidden = false
  $('realm').classList.remove('playing', 'fighting')
  history.replaceState(null, '', location.pathname + location.hash)
  select(index)
}
async function refresh(withHistory = false) {
  const g = generation,
    id = ++seq
  // The hero may have fallen and revived while this spectator was in a
  // background tab. Replay covers the entire 24-action expedition window.
  const observation = expedition || withHistory ? { id: watch, replay: true } : { id: watch }
  if (parentCard) {
    send('tools/call', { name: 'watch_world', arguments: observation }, id)
    return
  }
  const data = watch ? await request('watch', observation) : await request('look')
  if (g !== generation) return
  // A second tab can spend a single private revision. Pair the owner's look
  // with public history at that same revision. Reuse it until the next move.
  const plan = expedition
  if (!watch && plan && data.self.id === plan.captain && data.self.rev > plan.startRev) {
    const matches = view => view?.self?.id === plan.captain && view.self.rev === data.self.rev &&
      Array.isArray(view.replay)
    const history = matches(snapshot) ? snapshot :
      await request('watch', { id: plan.captain, replay: true }).catch(() => null)
    if (g !== generation || plan !== expedition) return false
    if (matches(history)) data.replay = history.replay
  }
  if (watch ? !acceptWatch(data, id) : !newerWatch(snapshot?.self, data.self, lastResponse, id)) return false
  if (!watch) lastResponse = Math.max(lastResponse, id)
  update(data)
  return true
}
function poll(soon = false) {
  clearTimeout(timer)
  const g = generation
  timer = setTimeout(
    async () => {
      try {
        if (!document.hidden && !locked) await refresh()
      } catch {
        notice('Reconnecting to the Marches…')
      }
      if (g === generation) poll()
    },
    parentCard ? 3000 : soon ? 340 : 2200,
  )
}
async function act(action, params = {}, expectedHero) {
  const forming = action === 'party' && !snapshot?.party && canEdit()
  if (watch || locked || !snapshot || (!forming && !snapshot.actions.includes(action))) return
  if (performance.now() < ready) {
    notice('Recovering…')
    return
  }
  const g = generation
  locked = true
  controls()
  try {
    const s = await request('act', { action, rev: snapshot.self.rev, ...params }, expectedHero)
    if (g !== generation) return
    // Only a full owner inspection carries the private assist history.
    update({ ...s, assistsPending: true, sigilRecord: afterAction(snapshot, s) })
    if (params.watchfire) notice('Watchfire · ' + skillName(params.watchfire) + ' learned')
    if (params.drill && expeditionPlan(snapshot))
      notice('Lesson saved. Party → Shared expedition has fresh drafts. Send companions first.')
    // Short action replies deliberately omit personal training. Refresh at
    // recovery for a new offer instead of retaining a prior private lesson.
    poll(s.self.level >= 3 && (watchfireTown(s) ||
      s.enemies.some(e => e.forecast?.guardBasis && s.battle?.slot === 0) ||
      (s.self.level >= 4 && !s.battle && s.hunts.some(h => s.enemies.some(e => e.id === h.id && e.inRange)))))
  } catch (err) {
    if (g !== generation) return
    cancelTravel()
    notice(err.message)
    try {
      await refresh()
    } catch {
      notice('Waiting for world connection')
    }
  } finally {
    if (g === generation) {
      locked = false
      controls()
    }
  }
}
function fight(type) {
  if (!snapshot || watch || !snapshot.actions.includes(type)) return
  cancelTravel()
  const d = current()
  if (['strike', 'mark', 'engage'].includes(type)) {
    if (!d) return
    if (!snapshot.battle && distance(d) > range()) {
      onPoint(d)
      notice(approachHint)
      return
    }
    world?.aim(d)
    act(type, { target: d.id })
  } else act(type)
}
$('camp').onclick = () => fight('rest')
$('engage').onclick = () => fight('engage')
$('flee').onclick = () => fight('flee')
for (const b of buttons) b.onclick = () => fight(b.dataset.act)
$('target').onclick = () => {
  cancelTravel()
  const list = enemies()
  setTarget(list[(list.findIndex((e) => e.id === focus) + 1) % list.length], true)
}
function cancelTravel() {
  world?.endRoute()
  clearApproachHint()
  if (tracked && snapshot && $('readout').textContent === 'Hunting · ' + tracked.name)
    $('readout').textContent = place(snapshot.self.x, snapshot.self.z)
  tracked = null
  pending = null
  $('stop').hidden = true
}
function stopTravel() {
  const hunting = tracked && pending === tracked
  cancelTravel()
  if (hunting) update(snapshot)
}
$('stop').onclick = stopTravel
function onPoint(d) {
  if (story.visiting || historyView.active || !snapshot || snapshot.battle || !snapshot.self.hp) return
  cancelTravel()
  if (d.kind) {
    setTarget(d, true)
    if (distance(d) <= range()) {
      pending = null
      return
    }
  }
  if (!watch) pending = { x: limit(d.x), z: limit(d.z) }
}
const directions = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']
document.onkeydown = (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || $('panel').open) return
  if (story.key(e) || watch) return
  const k = e.key.toLowerCase()
  if (detail) {
    if (k === 'escape') $('leaveStudio').click()
    if (k === 'home' || k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault()
      world.rotate(k === 'home' ? 0 : ((k === 'arrowleft' ? -1 : 1) * Math.PI) / 12)
    }
    return
  }
  if (!snapshot) {
    if (k === 'arrowright') select(index + 1)
    if (k === 'arrowleft') select(index - 1)
    return
  }
  if (!snapshot.battle && directions.includes(k)) {
    e.preventDefault()
    // The movement clock already samples held keys. A repeat from a
    // dismissed story or menu must never start a new trip.
    if (e.repeat) return
    keys.add(k)
    cancelTravel()
  }
  if (!e.repeat && !$('action').hidden && /^[1-4]$/.test(k)) buttons[Number(k) - 1].click()
  if (k === 'm' && !e.repeat) $('map').click()
  if (k === 'escape') stopTravel()
}
document.onkeyup = (e) => {
  keys.delete(e.key.toLowerCase())
}
window.onblur = () => keys.clear()
setInterval(() => {
  if (
    !snapshot ||
    watch ||
    snapshot.battle ||
    story.visiting ||
    document.hidden ||
    locked ||
    $('panel').open ||
    !snapshot.self.hp ||
    performance.now() < ready
  )
    return
  const p = snapshot.self
  if (keys.size) {
    const has = (a, b) => Number(keys.has(a) || keys.has(b))
    const u = has('d', 'arrowright') - has('a', 'arrowleft'),
      v = has('s', 'arrowdown') - has('w', 'arrowup')
    const a = world?.yaw || 0,
      c = Math.cos(a),
      s = Math.sin(a)
    if (u || v)
      act('move', { x: limit(p.x + 4 * (u * c + v * s)), z: limit(p.z + 4 * (v * c - u * s)) })
  } else if (pending) {
    const dist = distance(pending)
    if (dist < 0.05) {
      pending = null
      $('stop').hidden = true
      return
    }
    const remaining = tracked ? Math.max(0, dist - (range() - 1)) : dist
    if (remaining < 0.001) {
      pending = null
      $('stop').hidden = true
      return
    }
    const t = Math.min(remaining, 5) / dist
    act('move', { x: p.x + (pending.x - p.x) * t, z: p.z + (pending.z - p.z) * t })
  }
}, 70)
// On small cards a second tap on the launcher can land on Play and
// accidentally start autoplay, even with reduced motion.
$('recentScene').addEventListener('click', event => shieldRoadTransition(event))
// Travel starts on pointerup on the field and click in the map. Discard
// both parts of a repeated tap across the change of controls.
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'keydown']) {
  document.addEventListener(type, event => {
    if (repeatedRoadTap(event)) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }, true)
}
function reviewCrossing(id, event) {
  const initial = roadChoice(snapshot, id)
  if (watch || expedition || locked || !initial) return
  shieldRoadTransition(event)
  cancelTravel()
  keys.clear()
  const g = generation
  dialog('Road to ' + initial.hunt,
    initial.foe[0].toUpperCase() + initial.foe.slice(1) + ' · Lv ' + initial.level + (initial.kind === 'contact'
      ? ' is in the direct path.' : ' is close to the direct path.'),
    ...(initial.baseXp && Number.isSafeInteger(initial.needed)
      ? [initial.baseXp + ' XP for a qualifying win. ' + initial.needed + ' XP to your next level.'] : []),
    'Choose one step. A roaming foe, respawn or another hunter can change contact before you move.')
  const root = $('copy')
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  status.tabIndex = -1
  status.className = 'road-feedback'
  root.prepend(status)
  const active = () => g === generation && status.isConnected && $('panel').open && !watch && !expedition
  const steps = []
  let checking = false
  function stop(text) {
    for (const button of steps) button.remove()
    status.textContent = text
    status.focus()
    status.scrollIntoView({block:'nearest'})
  }
  for (const [key,label] of [['direct','Direct step'],['alternative','Pass around']]) {
    const point = initial[key]
    if (!point) continue
    const button = option(label + ' · (' + point.x.toFixed(1) + ', ' + point.z.toFixed(1) + ')', async event => {
      if (event.detail > 1 || !active() || checking) return
      checking = true
      shieldRoadTransition(event)
      for (const b of steps) b.disabled = true
      try {
        const fresh = await request('look',{},initial.hero)
        if (!active()) return
        if (locked || performance.now() < ready || !fresh.tactics?.legalActions.includes('move') ||
            !sameRoadChoice(initial,fresh,id) || !sameRoadChoice(initial,snapshot,id)) {
          stop('No move spent. Reopen Hunts to review the current crossing.')
          return
        }
        shieldRoadTransition(event)
        $('panel').close()
        cancelTravel()
        keys.clear()
        await act('move',{x:point.x,z:point.z,rev:initial.rev},initial.hero)
      } catch {
        if (active()) stop('Inspection failed. Reopen Hunts to try again.')
      }
    })
    button.onkeydown = e => { if (e.repeat && ['Enter',' '].includes(e.key)) e.preventDefault() }
    steps.push(button)
  }
  if (!initial.alternative) status.textContent = 'No clear alternate step in sight.'
  option('Back to hunts', event => {
    shieldRoadTransition(event)
    $('ledger').click()
    const launcher = [...$('hunts').querySelectorAll('.road-review')].find(b =>
      !b.hidden && b.getAttribute('aria-label') === 'Review crossing to ' + initial.hunt)
    const nextFocus = launcher ?? $('close')
    nextFocus.focus()
  })
  $('heading').tabIndex = -1
  $('heading').focus()
}
function showHunts() {
  $('hunts')?.remove()
  if (!snapshot.hunts.length) return
  refreshHunts = huntList($('charts'), snapshot, watch, (h) => {
    $('panel').close()
    keys.clear()
    tracked = pending = h
    $('stop').hidden = false
    world?.aim(h, rallying(snapshot.hunts.find((item) => item.id === h.id)))
    // Drop the previous target before the first travel tick. Otherwise Engage
    // can still refer to a nearby foe while the party sets out on a hunt.
    update(snapshot)
  }, watch || expedition ? null : reviewCrossing)
}
$('ledger').onclick = () => {
  $('map').click()
  const hunts = $('hunts')
  if (!hunts) return
  // Enter again must not dismiss the map via an offscreen Close button
  // or start travelling. Tab moves from this heading to the first hunt.
  hunts.querySelector('h3').focus({ preventScroll: true })
  hunts.scrollIntoView({ block: hunts.clientHeight > $('panel').clientHeight ? 'start' : 'nearest' })
}
$('map').onclick = () => {
  dialog(
    'The Ashen Marches',
    watch
      ? 'Following ' + snapshot.self.name + '. Cyan marks hunts with hits in the last minute.'
      : 'Choose a hunt to travel. Cyan rings mark recent fights. Hit in the last 60s before a kill to share XP.',
  )
  if (!watch && !expedition && atLodge(snapshot)) option('Survey Lodge', () => {
    cancelTravel()
    keys.clear()
    dialog('Survey Lodge', 'Compare uninterrupted moves to a hunt’s home. Foes roam and respawn. Each choice spends only the next move.')
    const root = document.createElement('div')
    $('copy').append(root)
    surveyPanel(root, snapshot, {
      current: () => watch || expedition ? null : snapshot,
      inspect: id => request('look', {}, id),
      move: (id, rev, next) => {
        if (locked || performance.now() < ready || watch || expedition || snapshot.self.id !== id || snapshot.self.rev !== rev) {
          root.textContent = 'Party unavailable. Reopen the lodge for a fresh survey.'
          return
        }
        $('panel').close()
        cancelTravel()
        act('move', { ...next, rev }, id)
      }
    })
  })
  if (!watch && snapshot.self.hp) {
    const routes = document.createElement('div')
    routes.id = 'routes'
    for (const t of towns) {
      const b = option(t.name, () => {
        $('panel').close()
        keys.clear()
        onPoint(t)
        $('stop').hidden = false
        $('stop').textContent = 'Stop · ' + t.name
        world?.aim(t)
      })
      b.disabled = townAt(snapshot.self) === t
      routes.append(b)
    }
    $('copy').append(routes)
  }
  const map = document.createElement('canvas')
  map.id = 'atlas'
  map.width = map.height = 720
  const charts = document.createElement('div')
  charts.id = 'charts'
  $('copy').append(charts)
  charts.append(map)
  showHunts()
  drawMap(map, true, snapshot, tracked)
  map.onclick = (e) => {
    if (watch) return
    const r = map.getBoundingClientRect()
    onPoint({
      x: ((e.clientX - r.left) / r.width - 0.5) * 218,
      z: ((e.clientY - r.top) / r.height - 0.5) * 218,
    })
    $('panel').close()
  }
  if (watch) map.style.cursor = 'default'
  option('Return to world', () => $('panel').close())
}
$('share').onclick = async () => {
  const g = generation
  const id = snapshot.self.id
  const active = () => g === generation && snapshot?.self.id === id && !$('panel').open
  const link = location.origin + '/?watch=' + encodeURIComponent(id)
  try {
    if ((await copyText(link, active)) && active()) notice('Public watch link copied')
  } catch {
    if (active()) dialog('Watch link', link)
  }
}
let seq = 0,
  lastResponse = 0
const send = (method, params, id) =>
  parent.postMessage({ jsonrpc: '2.0', method, params, ...(id == null ? {} : { id }) }, '*')
if (parentCard) {
  $('realm').classList.add('embed')
  $('select').hidden = true
  window.addEventListener('message', (event) => {
    const m = event.data
    if (event.source !== parent || m?.jsonrpc !== '2.0') return
    if (m.id === 'init' && m.result) {
      send('ui/notifications/initialized', {})
      new ResizeObserver(() =>
        send('ui/notifications/size-changed', { height: $('realm').offsetHeight }),
      ).observe($('realm'))
    }
    const initial = m.method === 'ui/notifications/tool-result'
    const data = (initial ? m.params : m.result)?.structuredContent
    if (!initial && replayRequest && m.id === replayRequest.id) {
      const { resolve, reject, timeout } = replayRequest
      clearTimeout(timeout)
      replayRequest = null
      if (data?.self?.id === watch && Array.isArray(data.replay)) resolve(data)
      else reject(Error('Replay unavailable'))
      return
    }
    if (!data?.self?.id || !Array.isArray(data.events)) return
    if (initial) {
      if (watch && watch !== data.self.id) historyView.cancelRecent()
      if (watch) return
      watch = data.self.id
      poll()
    } else {
      if (
        !watch ||
        data.self.id !== watch ||
        !Number.isInteger(m.id) ||
        m.id <= 0 ||
        m.id > seq ||
        !acceptWatch(data, m.id)
      )
        return
    }
    update(data)
  })
  send(
    'ui/initialize',
    {
      appInfo: { name: 'Agenturers', version: '2.0.0' },
      appCapabilities: {},
      protocolVersion: '2026-01-26',
    },
    'init',
  )
} else {
  loadRoster()
  const params = new URL(location.href).searchParams
  watch = params.get('watch') || ''
  if (watch) {
    $('select').hidden = true
    // The initial public read can double as the scene request. Later
    // live polls stay small and must not restart the recording.
    const chapter = () => params.size === 1 && sceneRange(location.hash)
    const g = generation
    const requested = Boolean(chapter())
    refresh(requested)
      .then(() => {
        if (generation !== g) return
        // Use the address at delivery time. A second link to the same hero
        // can change the fragment while the first watch read is in flight.
        const range = chapter()
        if (range && requested) historyView.openScene(live, range)
        else if (range) historyView.changeScene(range)
        addEventListener('hashchange', () => {
          if (generation !== g || !watch) return
          const next = chapter()
          if (next || !location.hash) historyView.changeScene(next)
        })
        poll()
      })
      .catch(() => {
        if (generation !== g) return
        $('exit').click()
        notice('No adventurer found for that watch link.')
      })
  } else {
    // A local reading is a catalog selection. Watch and embedded cards
    // keep their own entry paths, and no fragment can select a saved hero.
    const preview = /^#lines=([A-Za-z]+)\/([a-z]+)$/.exec(location.hash)
    const script = /^#story=([A-Za-z]+)$/.exec(location.hash)
    const take = preview ? readings.indexOf(preview[2]) : undefined
    const alias = take >= 0 ? preview[1] : script?.[1]
    const lead = alias && world ? roster.findIndex(p => p.name === alias) : -1
    select(Math.max(0, lead))
    if (lead >= 0) {
      setDetail('face')
      story.open(cast, undefined, { take, playThrough: Boolean(script) })
    }
  }
}
