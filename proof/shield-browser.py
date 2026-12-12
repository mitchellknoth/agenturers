"""Exercise keyboard decisions on disposable loopback saves provided by shield-call.mjs."""
import json
import os
import sys
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin, scene = sys.argv[1:]
assert urlsplit(origin).hostname == '127.0.0.1'
data = json.load(sys.stdin)
out = Path(os.environ['SHIELD_CAPTURES']) if os.getenv('SHIELD_CAPTURES') else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    api = pw.request.new_context(base_url=origin)
    def resume(name, token, width=390, height=844):
        page = browser.new_page(viewport={'width':width,'height':height}, reduced_motion='no-preference' if width>height else 'reduce',has_touch=True)
        page.add_init_script('localStorage.setItem('+json.dumps('frontier:'+name)+','+json.dumps(token)+')')
        page.goto(origin)
        for _ in range(13):
            if page.locator('#name').inner_text()==name:
                break
            page.locator('#next').click()
        expect(page.locator('#name')).to_have_text(name)
        page.get_by_role('button',name='Resume',exact=True).click()
        expect(page.locator('#company')).to_be_visible()
        return page

    def check_turn(page):
        actor = page.locator('#turn .turn-order span')
        expect(actor).to_be_visible()
        assert actor.inner_text().strip()
        assert actor.evaluate('el => el.clientWidth >= el.scrollWidth && el.clientWidth > 0')
        hint = page.locator('#turn .shield-hint')
        expect(hint).to_be_visible()
        assert hint.bounding_box()['y'] >= actor.bounding_box()['y'] + actor.bounding_box()['height'] - 1

    if scene=='legacy':
        s = api.post('/world/join',data={'name':'Marshal','role':'warden','party':[]}).json()
        page = resume('Marshal',s['token'])
        page.locator('#engage').click()
        with page.expect_response(lambda r:r.url.endswith('/world/act') and r.request.post_data_json['action']=='strike') as hit:
            page.locator('[data-act=strike]').click()
        assert hit.value.ok and hit.value.json()['self']['rev']==2
        browser.close()
        sys.exit(0)

    if scene=='ask':
        page = resume('Herald',data['token'],320,568)
        check_turn(page)
        if out: page.screenshot(path=out/'hud-320.jpg',quality=84)
        writes = []
        page.on('request',lambda r:writes.append(r.url) if r.url.endswith('/world/act') else None)
        shortcut = page.get_by_role('button',name='Review Shield Call',exact=True)
        shortcut.click()
        expect(page.locator('#heading')).to_have_text('Call for Guard?')
        expect(page.locator('#close')).to_be_focused()
        page.keyboard.press('Escape')
        expect(shortcut).to_be_focused()
        shortcut.press('Space')
        expect(page.locator('#close')).to_be_focused()
        page.keyboard.press('Enter')
        expect(shortcut).to_be_focused()
        assert not writes, 'Review or dismissal spent a turn'
        page.locator('#company').focus()
        page.keyboard.press('Enter')
        page.get_by_role('button',name='Ask another party to Guard').click()
        choice = page.get_by_role('button',name='Strike & call',exact=False)
        choice.focus()
        if out:
            page.screenshot(path=out/'ask-320.jpg',quality=84)
        reviewed = choice.inner_text()
        with page.expect_response('**/world/act') as result:
            page.keyboard.press('Enter')
        sent = result.value.request.post_data_json
        assert result.value.ok and sent['action']=='strike' and sent['guardCall']=='ask'
        assert f"{sent['shieldQuote']['damage']} damage · −{sent['shieldQuote']['cost']} HP" in reviewed
        assert result.value.request.headers['x-expected-hero']==data['expectedHero']
        assert result.value.json()['self']['rev']==7
        browser.close()
        sys.exit(0)

    helper = data['helper']
    pages = []
    writes = []
    watcher = browser.new_page(viewport={'width':390,'height':844})
    watcher.goto(origin+'/?watch='+helper['expectedHero'])
    expect(watcher.locator('#turn')).to_be_visible()
    expect(watcher.locator('.shield-hint')).to_have_count(0)
    watcher.locator('#replay').click()
    expect(watcher.locator('#live')).to_be_visible()
    expect(watcher.locator('.shield-hint')).to_have_count(0)
    watcher.locator('#live').click()
    expect(watcher.locator('#turn')).to_be_visible()
    expect(watcher.locator('.shield-hint')).to_have_count(0)
    watcher.close()
    for width,height in [(320,568),(390,844),(568,320)]:
        page = resume('Aegis',helper['token'],width,height)
        check_turn(page)
        if out: page.screenshot(path=out/f'answer-hud-{width}.jpg',quality=84)
        page.on('request',lambda r:writes.append(r.url) if r.url.endswith('/world/act') else None)
        shortcut = page.get_by_role('button',name='Review Guard request',exact=True)
        for control in [shortcut,page.locator('#flee'),*page.locator('#action button:visible').all()]:
            rect = control.bounding_box()
            assert 0 <= rect['x'] and rect['x']+rect['width'] <= width+1
            assert 0 <= rect['y'] and rect['y']+rect['height'] <= height+1
            assert control.evaluate('b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}')
        shortcut.tap()
        expect(page.locator('#heading')).to_have_text('Answer the Shield Call?')
        expect(page.locator('#close')).to_be_focused()
        assert not writes
        button = page.get_by_role('button',name='Answer with Guard · −6 HP')
        expect(page.locator('#copy')).to_contain_text('Guard earns no direct hit credit')
        expect(page.locator('#copy')).to_contain_text('Next seat · Ironwright')
        button.focus()
        expect(button).to_be_focused()
        rect = button.bounding_box()
        assert 0 <= rect['x'] and rect['x']+rect['width']<=width and 0<=rect['y'] and rect['y']+rect['height']<=height
        assert page.locator('#panel').evaluate('p=>p.scrollWidth<=p.clientWidth')
        if out:
            page.screenshot(path=out/f'guard-{width}.jpg',quality=84)
        pages.append((page,button))

    # A third independent captain answers. The original two keypad choices are now stale.
    third = api.post('/world/join',data={'name':'Other captain','role':'warden','party':[]}).json()
    auth = {'authorization':'Bearer '+third['token'],'x-expected-hero':third['self']['id']}
    def act(action,**extra):
        global third
        sleep(third['tactics']['cooldownMs']/1000+.02)
        r = api.post('/world/act',headers=auth,data={'action':action,'rev':third['self']['rev'],**extra})
        assert r.ok, r.status
        third = r.json()
    for x,z in [(-11,-4),(-22,-5),(-34,-5),(-45.6,-2)]:
        act('move',x=x,z=z)
    hunt = next(h for h in third['hunts'] if h.get('guardCallMs',0)>0)
    act('engage',target=hunt['id'])
    act('guard',guardCall=third['tactics']['shield']['answer']['key'],shieldQuote={'damage':0,'cost':third['tactics']['shield']['answer']['cost']})
    for page,button in pages:
        expect(button).to_have_attribute('aria-disabled','true',timeout=10000)
        expect(button).to_be_focused()
        expect(page.locator('#copy')).to_contain_text('exchange changed')
        page.keyboard.press('Enter')
        page.keyboard.press('Escape')
        expect(page.locator('#panel')).not_to_be_visible()
        expect(page.locator('#company')).to_be_focused(timeout=1500)
        page.keyboard.press('Enter')
        expect(page.locator('#panel')).to_be_visible()
    assert not writes, 'Expired choice attempted to spend a turn'
    browser.close()
    print('320×568, 390×844 and 568×320: focused Guard stayed in view and disabled after competing answer; zero stale writes.')
