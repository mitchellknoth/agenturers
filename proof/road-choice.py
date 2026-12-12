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
    phone = route == 'pass'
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
    if route == 'default':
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
        launcher.tap()
    assert not writes
    with page.expect_response('**/world/act') as response:
        if phone:
            button.tap()
        else:
            button.focus()
            button.press('Enter')
    assert response.value.ok
    after = response.value.json()
    assert after['self']['rev'] == rev+1
    assert reads[-1] == auth['expectedHero']
    assert writes == [({'action':'move',**point,'rev':rev},auth['expectedHero'])]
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
