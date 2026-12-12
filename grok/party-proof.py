"""Exercise a fresh local world, never a deployed save. Optional output includes a silent run."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = os.environ.get('WORLD_URL', 'http://127.0.0.1:4173')
assert urlsplit(url).hostname in ('127.0.0.1', 'localhost')
out = Path(os.environ['PARTY_PROOF']) if os.getenv('PARTY_PROOF') else None
video = {}
if out:
    out.mkdir(exist_ok=True, parents=True)
    video = dict(record_video_dir=out, record_video_size=dict(width=1280, height=720))
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])

    def new_page(width=1280, height=720, **options):
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True, **options)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda c: errors.append(c.text) if c.type == 'error'
                or '3D unavailable' in c.text else None)
        return page

    player = new_page(**video)
    find = player.locator
    def capture(name, page=player, wait=650):
        page.wait_for_timeout(wait)
        assert not errors, errors
        if out:
            page.screenshot(path=out/(name+'.jpg'), quality=92)

    def check_encounter(page):
        # A viewport resize must neither cover the forecast nor block a tap.
        issues = page.evaluate("""() => {
          const bounds = id => document.getElementById(id).getBoundingClientRect()
          const hits = [], controls = ['status','focus','company','nav','action','flee','turn']
          for (const id of controls) {
            const box = bounds(id)
            if (box.width <= 0 || box.height <= 0 || box.left < 0 ||
                box.top < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1)
              hits.push(id + ' clipped')
            for (const other of hitsOf(box,id)) hits.push(id + ' overlaps ' + other)
          }
          function hitsOf(box,id) {
            return controls.filter(other=>{
              if (other >= id) return false
              const b = bounds(other)
              return Math.min(box.bottom,b.bottom) - Math.max(box.top,b.top) > 1 &&
                Math.min(box.right,b.right) - Math.max(box.left,b.left) > 1
            })
          }
          for (const key of document.querySelectorAll('#action button,#company,#flee,#share,#exit')) {
            const r = key.getBoundingClientRect()
            if (!key.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)))
              hits.push(key.id || key.dataset.act)
          }
          return hits
        }""")
        assert not issues, issues

    def action(selector):
        with player.expect_response('**/world/act') as response:
            if selector.isdigit():
                expect(find('[data-act]').nth(int(selector)-1)).to_be_enabled()
                player.keyboard.press(selector)
            else:
                find(selector).tap()
        assert response.value.ok, response.value.status
        return response.value.json()

    player.goto(url)
    expect(find('#lineup .face')).to_have_count(4)
    capture('lineup', wait=1300)
    find('#lineup').click()
    expect(find('[data-pilot=Glasswing]')).to_be_disabled()
    find('[data-pilot=Ironwright]').click()
    find('[data-pilot=Glasswing]').click()
    find('#saveParty').click()
    find('#launch').click()
    assert 'party=%5B%22Pathfinder%22%2C%22Runekeeper%22%2C%22Glasswing%22%5D' in find('a.gold').get_attribute('href').replace('%3D', '=')
    player.keyboard.press('Escape')
    with player.expect_response('**/world/join') as reply:
        find('#join').tap()
    joined = reply.value.json()
    hero = joined['self']['id']
    assert len(joined['party']) == 4 and joined['town'] == 'Cinderwatch'
    expect(find('#action')).to_be_hidden()
    capture('town', wait=1400)
    find('#company').tap()
    find('[data-pilot=Glasswing]').tap()
    find('[data-pilot=Watchtower]').tap()
    capture('exchange')
    edited = action('#saveParty')
    assert edited['party'][-1]['name'] == 'Watchtower'
    expect(find('#engage')).to_be_enabled()
    find('#map').click()
    box = find('#atlas').bounding_box()
    find('#atlas').tap(position={'x':box['width']*(0.5+16/218), 'y':box['height']*(0.5-12/218)})
    expect(find('#turn')).to_contain_text('Turn 1', timeout=15000)
    expect(find('#map')).to_be_hidden()
    capture('battle', wait=1450)
    check_encounter(player)
    find('#company').tap()
    expect(find('#saveParty')).to_have_count(0)
    player.keyboard.press('Escape')
    player.keyboard.down('w')
    player.wait_for_timeout(410)
    player.keyboard.up('w')
    state=action('3')
    assert state['battle']==dict(target='e-0', slot=1, turn=2) and state['self']['rev']==4
    expect(find('#turn')).to_contain_text('Pathfinder')
    capture('guard')
    assert action('4')['battle']['turn']==3
    capture('rest')
    assert action('#flee')['town']=='Cinderwatch'
    expect(find('#action')).to_be_hidden()
    capture('return')
    assert action('#engage')['battle']['turn']==1
    capture('engaged', wait=1200)
    assert action('2')['battle']['slot']==1
    capture('mark', wait=480)
    won=action('1')
    assert not won['battle'] and won['self']['xp']>0
    expect(find('#readout')).to_contain_text('Victory')
    capture('victory',wait=1600)
    print('Town swap, swept contact, Guard, Rest, Flee, Engage, Mark and Strike passed')
    player.reload()
    find('#join').click()
    expect(find('#company .face')).to_have_count(4)
    expect(find('#progress')).to_contain_text('1 slain')
    recording=player.video
    player.close()
    if recording:
        recording.save_as(out/'run.webm')
        recording.delete()
    viewer=new_page(390,844,reduced_motion='reduce')
    viewer.goto(url+'/?watch='+hero)
    expect(viewer.locator('#replay')).to_be_visible()
    viewer.locator('#company').tap()
    expect(viewer.locator('#saveParty')).to_have_count(0)
    viewer.keyboard.press('Escape')
    viewer.locator('#replay').tap()
    expect(viewer.locator('#seek')).to_be_visible()
    viewer.locator('#seek').press('End')
    expect(viewer.locator('#caption')).to_contain_text('Pathfinder')
    for control in ['#target', '#bearing', '#company', '#lens']:
        expect(viewer.locator(control)).to_be_hidden()
    capture('replay',viewer)
    viewer.keyboard.press('Escape')
    viewer.goto(url+'/#fleet=%5B%5B0,%22LocalOnly%22%5D,%5B1,%22SecondOnly%22%5D%5D')
    expect(viewer.locator('#lineup .face')).to_have_count(2)
    viewer.locator('#launch').tap()
    prompt=viewer.locator('a.gold').get_attribute('href')
    assert 'Only%22' not in prompt and 'LocalOnly' not in prompt and 'SecondOnly' not in prompt
    viewer.keyboard.press('Escape')
    viewer.goto(url+'/')
    viewer.reload()
    capture('phone',viewer,1100)
    viewer.locator('#lineup').tap()
    assert viewer.locator('#panel').evaluate('el=>el.scrollWidth<=el.clientWidth')
    capture('mobile-party',viewer)
    viewer.keyboard.press('Escape')
    viewer.locator('#join').tap()
    expect(viewer.locator('#company')).to_be_visible()
    capture('mobile-town',viewer)
    viewer.locator('#ledger').tap()
    viewer.locator('.hunt').first.tap()
    # The starter foe can still be in reach on departure. The first Engage
    # offered after selecting a hunt must belong to the selected guardian.
    expect(viewer.locator('#engage')).to_have_text('Engage',timeout=15000)
    expect(viewer.locator('#stop')).to_be_hidden()
    expect(viewer.locator('#target')).to_contain_text('Ivory Castellan')
    with viewer.expect_response('**/world/act') as engagement:
        viewer.locator('#engage').tap()
    assert engagement.value.json()['battle']['target'] == 'e-39'
    expect(viewer.locator('#turn')).to_be_visible(timeout=15000)
    capture('mobile-battle',viewer)
    check_encounter(viewer)
    expect(viewer.locator('#target')).to_contain_text('Ivory Castellan')
    viewer.set_viewport_size(dict(width=320,height=568))
    capture('compact',viewer)
    check_encounter(viewer)
    for w,h in [(560,320), (844,390), (1280,720)]:
        viewer.set_viewport_size(dict(width=w,height=h))
        capture('castellan-'+str(w),viewer)
        check_encounter(viewer)
        expect(viewer.locator('#turn')).to_contain_text('Turn 1')
        expect(viewer.locator('#target')).to_contain_text('Ivory Castellan')
    assert not errors,errors
    print('Resume, spectator replay, local labels and touch with reduced motion passed')
    browser.close()
