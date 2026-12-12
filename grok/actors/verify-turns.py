"""Exercise a rapid sequence against a fresh local Worker with a paused browser clock."""
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = os.environ.get('WORLD_URL', 'http://127.0.0.1:4173')
assert urlsplit(url).hostname in ('127.0.0.1', 'localhost')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=1120, height=720), reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.locator('#join').click()
    page.locator('#ledger').click()
    page.locator('.hunt').first.click()
    expect(page.locator('#engage')).to_have_text('Engage', timeout=20000)
    with page.expect_response('**/world/act') as engagement:
        page.locator('#engage').click()
    state = engagement.value.json()
    expect(page.locator('#turn')).to_contain_text('Turn 1')
    recording = os.getenv('TURN_FRAMES')
    viewer = browser.new_page(viewport=dict(width=1280 if recording else 1120, height=720),
                              reduced_motion='no-preference')
    viewer.on('pageerror', lambda error: errors.append(str(error)))
    viewer.clock.install()
    viewer.goto(url + '/?watch=' + state['self']['id'])
    expect(viewer.locator('#turn')).to_contain_text('Turn 1')
    now_ms = viewer.evaluate('Date.now()')
    viewer.clock.pause_at(datetime.fromtimestamp((now_ms + 1200) / 1000, timezone.utc))
    viewer.evaluate("""() => {
      window.contacts = [];
      window.cues = [];
      const beat = document.querySelector('#beat');
      new MutationObserver(() => {
        const active = document.querySelector('#company .acting');
        cues.push([beat.textContent, active?.title, document.querySelector('#fighter').dataset.performer]);
      }).observe(beat, {childList:true});
      new MutationObserver(records => {
        for (const {addedNodes} of records) for (const node of addedNodes) {
          if (node.tagName === 'B') contacts.push([performance.now(), node.textContent]);
        }
      }).observe(document.querySelector('#labels'), {childList:true});
    }""")
    expected = []
    labels = []
    for turn, index in enumerate([2, 3, 1, 0], start=2):
        # The browser clock is paused while the native Worker observes real time.
        time.sleep(state['tactics']['cooldownMs'] / 1000 + .03)
        pilot = state['party'][state['battle']['slot']]['name']
        button = page.locator('[data-act]').nth(index)
        expect(button).to_be_enabled()
        with page.expect_response('**/world/act') as reply:
            button.dispatch_event('click')
        assert reply.value.ok, reply.value.text()
        state = reply.value.json()
        assert state['battle']['turn'] == turn
        # Each accepted turn has exactly one support/attack and one retaliation.
        events = state['events'][-2:]
        assert events[-1]['action'] == 'strike' and events[-1]['target'] == state['self']['id']
        labels.append([pilot + ' · ' + events[0]['action'].title(), pilot, pilot])
        labels.append(['Counter → ' + pilot, pilot, pilot])
        expected.extend('−' + str(e['amount']) for e in events if e['actor'] != e['target'])
    # One delayed spectator poll now delivers all four accepted turns.
    with viewer.expect_response('**/world/watch'):
        viewer.clock.fast_forward(3000)
    expect(viewer.locator('#turn')).to_contain_text('Turn 5')
    start = viewer.evaluate('performance.now()')
    duration = 6800
    if recording:
        frames = Path(recording)
        frames.mkdir(exist_ok=True, parents=True)
        # Two browser animation frames per sample, including the final partial interval.
        for f, elapsed in enumerate(range(0, duration, 32)):
            viewer.screenshot(path=frames / f'frame-{f:04d}.jpg', quality=96)
            viewer.clock.run_for(min(32, duration - elapsed))
    else:
        viewer.clock.run_for(duration)
    cues = viewer.evaluate('cues')
    assert cues == labels, (cues, labels)
    expect(page.locator('#beat')).to_be_hidden()
    expect(viewer.locator('#beat')).to_be_hidden()
    expect(viewer.locator('#turn')).to_contain_text('Turn 5')
    next_pilot = state['party'][state['battle']['slot']]['name']
    expect(viewer.locator('#company .acting')).to_have_attribute('title', next_pilot)
    expect(viewer.locator('#fighter')).to_have_attribute('data-performer', next_pilot)
    print('Watched cues in order', [label[0] for label in cues])
    contacts = viewer.evaluate('contacts')
    assert [text for _, text in contacts] == expected, (contacts, expected)
    # Guard braces before the first counter, Rest completes its rising beat
    # before the second. Both failed when defensive turns shared a frame.
    assert contacts[0][0] - start >= 700, contacts
    assert contacts[1][0] - contacts[0][0] >= 1300, contacts
    assert all(b[0] - a[0] >= 500 for a, b in zip(contacts, contacts[1:])), contacts
    assert not errors, errors
    print('Accepted contacts in playback order (ms, damage)', [(t - start, n) for t, n in contacts])
    browser.close()
