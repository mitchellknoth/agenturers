"""Replay a clipped Rook response from the built page without contacting any game service."""
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

app = Path(__file__).resolve().parents[1] / 'dist' / 'index.html'
party = [dict(name=name, role=role) for name, role in [
    ('Marshal', 'warden'), ('Ironwright', 'warden'), ('Pathfinder', 'ranger'), ('Runekeeper', 'seer'),
]]
rook = dict(id='e-45', name='Rook Sovereign', kind='king', x=2, z=-1, hp=80, maxHp=80,
            level=2, inRange=True, forecast=dict(strikeDamage=12, markDamage=3, incomingDamage=7,
                                               guardedDamage=4, moveName='Royal Riposte'))


def counter(browser, case):
    page = browser.new_page(viewport=dict(width=390, height=844), reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script('Math.random = () => .37')
    hero = dict(id='p-study', name='Marshal', role='warden', hp=90, maxHp=90,
                level=1, x=0, z=0, xp=0, kills=0, rev=1)
    scene = dict(self=hero, party=party, players=[], enemies=[rook], events=[], town=None,
                 actions=[], hunts=[], tactics={}, battle=dict(turn=3, slot=2, target=rook['id']))

    def local(route):
        path = urlsplit(route.request.url).path
        if path == '/':
            route.fulfill(path=app, content_type='text/html')
        elif path == '/world/watch':
            route.fulfill(json=scene)
        else:
            route.abort()

    page.route('**/*', local)
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    page.clock.install(time=start)
    page.clock.pause_at(start + timedelta(seconds=1))
    page.goto('http://127.0.0.1:4173/?watch=p-study')
    expect(page.locator('#turn')).to_contain_text('Turn 3')
    page.clock.run_for(700)
    next_turn = 5 if case == 'ambiguous' else 4
    scene['battle'].update(turn=next_turn, slot=(next_turn-1) % len(party))
    hero.update(rev=next_turn-2, hp=83)
    if case == 'paired':
        scene['events'].append(dict(id=1, actor=hero['id'], target=rook['id'],
                                    action='strike', amount=12, x=2, z=-1))
    scene['events'].append(dict(id=2, actor=rook['id'], target=hero['id'],
                                action='strike', amount=7, x=0, z=0))
    with page.expect_response('**/world/watch'):
        page.clock.fast_forward(3000)
    expect(page.locator('#turn')).to_contain_text('Turn ' + str(next_turn))
    page.clock.run_for(1424 if case == 'paired' else 544)
    incoming = page.locator('#labels b', has_text='−7')
    if case == 'ambiguous':
        expect(incoming).to_have_count(0)
        expect(page.locator('#readout')).to_contain_text('−7 HP')
    else:
        # The 3D point projects onto the far ranger. The captain is below
        # y=520 in this formation. Exclude the CSS rise from the measurement.
        expect(incoming).to_have_count(1)
        x, y = incoming.evaluate("""el => {
            const m = new DOMMatrix(getComputedStyle(el).transform);
            return [m.e, m.f];
        }""")
        assert 65 < x < 142 and 425 < y < 504, (case, x, y)
        print(case, 'hit at', x, y)
    if directory := os.getenv('COUNTER_PROOF'):
        page.screenshot(path=Path(directory) / (case + '.jpg'), quality=93)
    assert not errors, errors
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])
    for case in ['isolated', 'paired', 'ambiguous']:
        counter(browser, case)
    browser.close()
