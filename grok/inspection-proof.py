"""Check the playable roster cameras with synthetic names on local workerd."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = os.getenv('WORLD_URL', 'http://127.0.0.1:4173')
if urlsplit(url).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('Use the local world')
out = Path(os.environ['STUDIO_PROOF']) if os.getenv('STUDIO_PROOF') else None
if out:
    out.mkdir(exist_ok=True, parents=True)
errors, posts = [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=1280, height=720),
                            reduced_motion='reduce', has_touch=True)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda e: errors.append(e.text[:300]) if e.type == 'error' else None)
    page.on('request', lambda r: posts.append(r.url) if r.method == 'POST' else None)
    find = page.locator

    def capture(name, wait=260):
        page.wait_for_timeout(wait)
        assert not errors, errors
        if out:
            page.screenshot(path=out / (name + '.jpg'), quality=93)
        print(name)

    def resize(w, h):
        page.set_viewport_size(dict(width=w, height=h))

    def angle(key):
        page.keyboard.press(key)
        page.wait_for_timeout(150)

    page.goto(url)
    expect(find('#lineup .face')).to_have_count(4)
    capture('roster', 1200)
    find('#inspect').click()
    expect(find('#leaveStudio')).to_be_focused()
    expect(find('#join')).to_be_hidden()
    expect(find('#model')).to_have_text('Marshal')
    capture('outfit')
    find('[data-detail=party]').tap()
    expect(find('[data-detail=party]')).to_have_attribute('aria-pressed', 'true')
    expect(find('#discipline')).to_have_text('Leader · Party of 4')
    expect(find('#closeParty')).to_have_accessible_name('Party zoom')
    capture('party')
    with page.expect_download() as download:
        find('#savePhoto').tap()
    picture = download.value
    assert picture.suggested_filename == 'Agenturers-party.png'
    content = picture.path().read_bytes()
    assert content[:8] == b'\x89PNG\r\n\x1a\n' and len(content) > 100_000
    assert int.from_bytes(content[16:20], 'big') == 1280
    assert int.from_bytes(content[20:24], 'big') == 720
    if out:
        picture.save_as(out / 'portrait.png')
    angle('ArrowRight')
    capture('party-turn')
    angle('Home')
    for w,h in [(320, 568), (390, 844), (560, 320), (640, 320), (844, 390)]:
        resize(w,h)
        for selector in ['#leaveStudio', '#closeParty', '[data-detail=party]', '[data-detail=face]',
                         '#previousModel', '#nextModel', '#turnLeft', '#turnRight', '#savePhoto']:
            control = find(selector)
            expect(control).to_be_in_viewport(ratio=1)
            assert control.evaluate("""b=>{
                const r=b.getBoundingClientRect(), y=r.top+r.height/2
                return [r.left+2,r.right-2].every(x=>document.elementFromPoint(x,y)?.closest('button')===b)
            }"""), (w, selector)
        capture('party-'+str(w))
    resize(1280,720)
    find('[data-detail=outfit]').tap()
    expect(find('#model')).to_have_text('Marshal')
    assert not posts, posts
    find('#nextModel').tap()
    find('#nextModel').tap()
    expect(find('#model')).to_have_text('Pathfinder')
    find('[data-detail=face]').tap()
    capture('face')
    angle('ArrowRight')
    angle('ArrowRight')
    capture('angle')
    find('[data-detail=full]').tap()
    capture('full')
    angle('Home')
    page.mouse.move(470, 352)
    page.mouse.down()
    page.mouse.move(727, 352, steps=4)
    page.mouse.up()
    capture('back')
    find('#straight').tap()
    resize(390, 844)
    capture('phone-full')
    find('#nextModel').tap()
    expect(find('#model')).to_have_text('Runekeeper')
    find('[data-detail=face]').tap()
    find('#turnLeft').tap()
    capture('phone-face')
    find('#turnRight').tap()
    find('[data-detail=outfit]').tap()
    capture('phone-outfit')
    resize(320, 568)
    capture('compact')
    angle('Escape')
    expect(find('#inspect')).to_be_focused()
    expect(find('#name')).to_have_text('Runekeeper')
    capture('compact-roster')
    # Only this leader's local bench changes before the first world request.
    for count, name in [(3, 'Ironwright'), (2, 'Marshal'), (1, 'Pathfinder')]:
        find('#lineup').click()
        find('[data-pilot="' + name + '"]').click()
        find('#saveParty').click()
        expect(find('#lineup .face')).to_have_count(count)
        find('#inspect').click()
        find('[data-detail=party]').tap()
        expect(find('#discipline')).to_have_text('Leader · Party of ' + str(count))
        capture('seats-' + str(count))
        if count > 1:
            find('#closeParty').tap()
            expect(find('#closeParty')).to_have_attribute('aria-pressed', 'true')
            capture('close-seats-' + str(count))
        else:
            expect(find('#closeParty')).to_be_disabled()
        find('#leaveStudio').tap()
    resize(844, 390)
    capture('landscape')
    find('#inspect').tap()
    find('[data-detail=full]').tap()
    capture('landscape-full')
    find('#leaveStudio').tap()
    assert not posts, posts
    resize(1280, 720)
    find('#roster').click()
    expect(find('#copy .face')).to_have_count(13)
    capture('portraits')
    find('#copy .seat').first.click()
    with page.expect_response('**/world/join') as reply:
        find('#join').click()
    assert reply.value.ok and reply.value.json()['self']['name'] == 'Marshal'
    hero = reply.value.json()['self']['id']
    expect(find('#lens')).to_be_visible(timeout=15000)
    capture('leader', 700)
    for i in range(4):
        page.mouse.move(620, 338)
        page.mouse.down()
        page.mouse.move(620 + 196.35, 338, steps=3)
        page.mouse.up()
        capture('quarter-' + str(i + 1))
    find('#lens').click()
    expect(find('#lens')).to_have_text('Close view')
    capture('wide')
    find('#lens').tap()
    resize(390, 844)
    page.mouse.move(270, 352)
    page.mouse.down()
    page.mouse.move(82, 352, steps=3)
    page.mouse.up()
    capture('phone-orbit')
    find('#bearing').tap()
    capture('phone-leader', 600)
    assert find('#bearing').get_attribute('aria-label').endswith('ahead')
    find('#lens').tap()
    capture('phone-wide')
    resize(320, 568)
    find('#lens').tap()
    capture('small-leader')
    resize(844, 390)
    capture('road-landscape')
    expect(find('#engage')).to_be_in_viewport(ratio=1)
    assert all(not u.endswith('/world/act') for u in posts)
    find('#engage').tap()
    expect(find('#flee')).to_be_visible(timeout=20000)
    expect(find('#flee')).to_be_in_viewport(ratio=1)
    expect(find('#lens')).to_be_hidden()
    expect(find('#bearing')).to_be_hidden()
    expect(find('[data-act=strike]')).to_be_in_viewport(ratio=1)
    capture('encounter-landscape')
    for width in [560, 568, 640]:
        resize(width, 320)
        expect(find('#flee')).to_be_in_viewport(ratio=1)
        # Rest and Flee sit next to one another. Verify the actual hit targets
        # near each edge, including text, keyboard tips and amount labels.
        for button in find('[data-act], #flee').all():
            expect(button).to_be_in_viewport(ratio=1)
            assert button.evaluate("""b => {
                const r = b.getBoundingClientRect(), y = r.top + r.height/2
                return [r.left + 2, r.right - 2].every(x =>
                  document.elementFromPoint(x, y)?.closest('button') === b)
              }"""), (width, button.inner_text())
        if width == 568:
            capture('small-encounter')
    resize(1280, 720)
    find('#exit').click()
    expect(find('#inspect')).to_be_visible()
    expect(find('#lineup .face')).to_have_count(4)
    # The live encounter remains active while a watcher replays the entry.
    # Even on a short screen the live formation and camera stay inaccessible.
    page.goto(url + '/?watch=' + hero)
    expect(find('#turn')).to_be_visible()
    find('#replay').tap()
    expect(find('#seek')).to_be_visible()
    for w, h in [(844, 390), (320, 568)]:
        resize(w, h)
        for control in ['#focus', '#bearing', '#company', '#lens']:
            expect(find(control)).to_be_hidden()
        expect(find('#live')).to_be_in_viewport(ratio=1)
    find('#live').tap()
    expect(find('#company')).to_be_visible()
    assert not errors, errors
    browser.close()
    print('Local inspection, turn, selection, responsive framing and gameplay cameras passed')
