"""Exercise a second-tab rune change on the rollout script's disposable trained party."""
import json
import os
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin = sys.argv[1]
assert urlsplit(origin).hostname == '127.0.0.1'
hero, token = json.load(sys.stdin)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    watch = browser.new_page(reduced_motion='reduce', viewport={'width': 390, 'height': 844})
    owner = browser.new_page(reduced_motion='reduce')
    watch.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if (!window.allowCopy) throw Error('Unavailable')
      window.copied = text
    }}})""")
    owner.add_init_script('localStorage.setItem("frontier:Marshal",' + json.dumps(token) + ')')
    owner.goto(origin)
    owner.get_by_role('button', name='Resume', exact=True).click()
    owner.locator('#company').click()
    owner.locator('[aria-controls=training]').click()
    owner.locator('.students').get_by_role('button', name='Runekeeper').click()
    owner.locator('[data-skill=dusk]').click()

    def sample():
        r = watch.request.post(origin + '/world/watch', data={'id': hero, 'replay': True})
        assert r.ok
        return r.json()

    before = sample()
    watch.goto(origin + '/?watch=' + hero)
    def start():
        watch.locator('#company').click()
        watch.get_by_role('button',name='Shared expedition').click()

    start()
    copy = watch.get_by_role('button', name='Copy expedition for Marshal')
    manual = watch.locator('#dispatch textarea')
    copy.click()
    expect(manual).to_be_visible()
    assert f'startRev={before["self"]["rev"]} ' in manual.input_value()
    # Delay the regular polls. A copy must validate even while those polls
    # still describe the old formation and completely identical public lesson history.
    watch.route('**/world/watch', lambda route: route.fulfill(json=before))
    with owner.expect_response('**/world/act') as response:
        owner.get_by_role('button',name='Learn Dusk').click()
    assert response.value.ok
    after = sample()
    train = after['replay'][-1]
    assert train['action']=='train' and set(train)=={'action','before','after'}
    assert 'training' not in after['tactics'] and 'lastRune' not in after['tactics']
    assert after['lastPartyRune']==before['lastPartyRune']
    # Remove the live event to exercise history-only detection on the late read.
    after['events']=[]
    watch.unroute('**/world/watch')
    watch.route('**/world/watch', lambda route: route.fulfill(json=after))
    watch.evaluate('window.allowCopy=true')
    copy.evaluate('el => { if (!el.disabled) el.click() }')
    expect(watch.locator('#expeditionProgress')).to_contain_text('Training changed', timeout=9000)
    expect(copy).to_be_disabled()
    expect(manual).to_be_hidden()
    assert manual.input_value()=='' and not watch.evaluate('window.copied')
    watch.keyboard.press('Escape')
    watch.locator('#company').click()
    expect(watch.get_by_role('button',name='Copy rune comparison for the captain chat')).to_be_enabled()
    watch.get_by_role('button',name='Shared expedition').click()
    expect(copy).to_be_enabled()
    # A delayed pre-training response cannot reset or expire this fresh plan.
    watch.unroute('**/world/watch')
    watch.route('**/world/watch', lambda route: route.fulfill(json=before))
    with watch.expect_response('**/world/watch',timeout=10000):
        pass
    expect(watch.locator('#expeditionProgress')).to_contain_text('0 / 24')
    watch.unroute('**/world/watch')
    copy.click()
    watch.wait_for_function('window.copied')
    assert f'startRev={after["self"]["rev"]} ' in watch.evaluate('window.copied')
    browser.close()
    print('Public training retired old drafts and manual copy. Fresh pinned run survived late poll.')
