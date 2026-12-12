"""Launched by node proof/road-crossings.mjs --browser after npm run build:grok."""
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

origin, route = sys.argv[1:]
assert urlsplit(origin).hostname == '127.0.0.1'
fixture = json.load(sys.stdin)
auth, point, rev = fixture['auth'], fixture['point'], fixture['rev']
capture = Path(os.getenv('ROAD_CAPTURES', 'grok/proof/road-choice'))
capture.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    phone = route in ('pass','default')
    page = browser.new_page(viewport=dict(width=320 if phone else 1120,height=568 if phone else 700),
                            has_touch=phone, reduced_motion='reduce')
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page.add_init_script("localStorage.setItem('frontier:Watchtower',"+json.dumps(auth['token'])+")")
    reads, writes = [], []
    def record(request):
        if request.url.endswith('/world/act'):
            writes.append((request.post_data_json,request.headers.get('x-expected-hero')))
        if request.url.endswith('/world/look'):
            reads.append(request.headers.get('x-expected-hero'))
    page.on('request',record)
    page.goto(origin)
    while page.locator('#name').inner_text() != 'Watchtower':
        page.locator('#next').click()
    page.locator('#join').click()
    page.locator('#ledger').click()
    launcher = page.get_by_role('button', name='Review crossing to Kiln Regent')
    def tap_position(button):
        button.scroll_into_view_if_needed()
        box = button.bounding_box()
        return (round(box['x'] + box['width']/2), round(box['y'] + box['height']/2))
    def repeated_tap(button, uncovered):
        # Observe the second physical target without a blocking, render-
        # dependent hit test between taps. Capture before the game's handler.
        xy = tap_position(button)
        page.evaluate("""() => {
          window.downs = []
          window.addEventListener('pointerdown', e => downs.push({
            stamp: e.timeStamp, handled: performance.now(),
            target: e.target.closest('.hunt') ? 'hunt' : e.target.id
          }), true)
        }""")
        page.touchscreen.tap(*xy)
        page.wait_for_timeout(145)
        page.touchscreen.tap(*xy)
        taps = page.evaluate('downs')
        assert len(taps) == 2 and taps[1]['target'] == uncovered, taps
        delta = taps[1]['stamp'] - taps[0]['stamp']
        assert 0 < delta < 450, ('Expected a double tap', taps)
        print(f"{route} duplicate over {uncovered}, {delta:.0f} ms apart, "
              f"second event dispatched after {taps[1]['handled'] - taps[1]['stamp']:.0f} ms", flush=True)

    if route == 'default':
        launcher.tap()
        back = page.get_by_role('button', name='Back to hunts')
        back.focus()
        repeated_tap(back, 'hunt')
        page.wait_for_timeout(650)
        expect(launcher).to_be_focused()
        assert not writes
        page.locator('#hunts .hunt').filter(has_text='Kiln Regent').click()
        expect(page.locator('#turn')).to_contain_text('Turn 1', timeout=15000)
        assert len(writes) >= 2
        assert all(cmd['action']=='move' for cmd,_ in writes)
        browser.close()
        sys.exit(0)
    launcher.click()
    expect(page.locator('#panel').get_by_text('Golem 25 · Lv 1',exact=False)).to_be_visible()
    expect(page.get_by_text('25 XP for a qualifying win.',exact=False)).to_be_visible()
    button = page.get_by_role('button',name='Pass around' if phone else 'Direct step')
    expect(button).to_be_in_viewport()
    page.screenshot(path=capture/(route+'-review.jpg'),quality=87)
    if phone:
        # Force a changed comparison on the next pinned reinspection; the rest
        # of the response comes from the actual local Worker.
        def changed(r):
            if not r.request.headers.get('x-expected-hero'):
                return r.continue_()
            response = r.fetch()
            state = response.json()
            state['tactics']['crossings']['e-43']['alternative'] = None
            r.fulfill(json=state)
        page.route('**/world/look',changed)
        button.tap()
        expect(page.get_by_role('status').filter(has_text='No move spent')).to_be_focused()
        assert not writes
        page.unroute('**/world/look',changed)
        page.get_by_role('button',name='Back to hunts').click()
        page.set_viewport_size(dict(width=390,height=844))
        launcher.tap()
    else:
        pending = []
        def hold(request):
            if request.request.headers.get('x-expected-hero'):
                pending.append(request)
            else:
                request.continue_()
        page.route('**/world/look', hold)
        button.focus()
        with page.expect_request(lambda r: r.url.endswith('/world/look') and r.headers.get('x-expected-hero')):
            page.keyboard.down('Enter')
        page.keyboard.down('Enter')  # Native repeat while the inspect is pending.
        page.keyboard.up('Enter')
        page.keyboard.press('Escape')
        expect(page.locator('#panel')).to_be_hidden()
        assert len(pending) == 1
        with page.expect_response('**/world/look'):
            pending[0].continue_()
        page.unroute('**/world/look', hold)
        page.locator('#ledger').click()
        launcher.click()
    assert not writes
    with page.expect_response('**/world/act') as response:
        if phone:
            repeated_tap(button, 'view')
        else:
            button.focus()
            button.press('Enter')
    assert response.value.ok
    after = response.value.json()
    assert after['self']['rev'] == rev+1
    assert reads[-1] == auth['expectedHero']
    assert writes == [({'action':'move',**point,'rev':rev},auth['expectedHero'])], (route, point, writes)
    assert (after.get('battle') or {}).get('target') == (None if phone else 'e-24')
    page.wait_for_timeout(1000)
    assert len(writes)==1
    spectator = browser.new_page(viewport=dict(width=390,height=844),reduced_motion='reduce')
    spectator.goto(origin+'/?watch='+auth['expectedHero'])
    if phone:
        spectator.locator('#ledger').click()
        assert spectator.get_by_role('button',name='Review crossing',exact=False).count()==0
        spectator.locator('#close').click()
    observed = spectator.request.post(origin+'/world/watch',data={'id':auth['expectedHero'],'replay':True}).json()
    assert 'crossings' not in observed['tactics']
    entry = observed['replay'][-1]
    if phone:
        spectator.locator('#replay').click()
        expect(spectator.locator('#seek')).to_be_visible()
        spectator.locator('#seek').focus()
        spectator.locator('#seek').press('End')
        expect(spectator.locator('#caption')).to_contain_text('Passed Golem 25 at 5.7 m')
        spectator.screenshot(path=capture/'observed-pass.jpg',quality=87)
        assert entry['pass']=={'id':'e-24','distance':5.7}
    assert 'e-43' not in json.dumps(entry)
    browser.close()
