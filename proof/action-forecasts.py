"""Check painted text inside compact battle cards. Build grok/dist first."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

card = Path(__file__).resolve().parents[1] / 'grok/dist/index.html'
hero = dict(id='p-study', name='Marshal', role='warden', level=1, hp=72,
            maxHp=90, sigil='bloom', x=0, z=0, xp=0, kills=0, rev=1)
forecast = dict(strikeDamage=128, markDamage=104, incomingDamage=24,
                guardedDamage=6, restCounterDamage=24, moveName='Soul Rend', charged=True)
foe = dict(id='e-45', name='Mire Lantern', kind='king', level=3, hp=180,
           maxHp=180, inRange=True, x=2, z=-1, forecast=forecast)
scene = dict(self=hero, enemies=[foe], players=[], events=[], hunts=[],
             party=[dict(name='Marshal', role='warden')], tactics=dict(restHp=22),
             actions=['strike','mark','guard','rest'], battle=dict(target='e-45', turn=1, slot=0, setup='cover'))


def painted_text(cdp):
    # DOM Ranges omit the ::after forecast. Chromium reports its actual line boxes here.
    snapshot = cdp.send('DOMSnapshot.captureSnapshot', dict(computedStyles=[]))
    doc = snapshot['documents'][0]
    nodes, layout, boxes = doc['nodes'], doc['layout'], doc['textBoxes']
    strings = snapshot['strings']
    cards = {}
    for i, layout_index in enumerate(boxes['layoutIndex']):
        node = layout['nodeIndex'][layout_index]
        while node >= 0:
            if strings[nodes['nodeName'][node]] == 'KBD':
                break
            attrs = [strings[key] for key in nodes['attributes'][node]]
            if 'data-act' in attrs[::2]:
                action = attrs[attrs.index('data-act') + 1]
                text = strings[layout['text'][layout_index]]
                start = boxes['start'][i]
                run = text[start:start + boxes['length'][i]].strip()
                if run:
                    cards.setdefault(action, []).append((run, boxes['bounds'][i]))
                break
            node = nodes['parentIndex'][node]
    return cards


def inspect(page, cdp):
    setup = page.locator('#turn .setup')
    expect(setup).to_contain_text('Cover')
    boxes = painted_text(cdp)
    for action, amount in dict(strike='128', mark='104', guard='Block 18', rest='+22 / −24').items():
        button = page.locator(f'[data-act={action}]')
        expect(button).to_have_attribute('data-amount', amount)
        rect = button.bounding_box()
        runs = boxes[action]
        label, = [box for text, box in runs if text.lower() == action]
        forecast_runs = [(text, box) for text, box in runs if text.lower() != action]
        assert ''.join(text.replace(' ', '') for text, _ in forecast_runs) == amount.replace(' ', ''), runs
        for _, (x, y, w, h) in forecast_runs:
            assert rect['x'] <= x and x+w <= rect['x']+rect['width'], runs
            assert rect['y'] <= y and y+h < label[1], runs
        assert label[1]+label[3] <= rect['y']+rect['height'], runs
        assert setup.bounding_box()['y']+setup.bounding_box()['height'] <= rect['y']


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=568, height=320))
    def local(route):
        path = urlsplit(route.request.url).path
        if path == '/':
            route.fulfill(path=card, content_type='text/html')
        elif path == '/world/look':
            route.fulfill(json=scene)
        else:
            route.abort()
    page.route('**/*', local)
    page.add_init_script("localStorage.setItem('frontier:Marshal','local-fixture')")
    page.goto('http://127.0.0.1:4173/')
    page.get_by_role('button', name='Resume', exact=True).click()
    expect(page.locator('#turn .setup')).to_be_visible()
    page.evaluate('document.fonts.ready')
    cdp = page.context.new_cdp_session(page)
    for width, height in [(680,320), (675,320), (676,320), (700,320), (701,320),
                          (559,320), (560,320), (568,320), (680,549), (680,550),
                          (320,568), (390,844)]:
        page.set_viewport_size(dict(width=width, height=height))
        for motion in ['reduce', 'no-preference']:
            page.emulate_media(reduced_motion=motion)
            inspect(page, cdp)
        if directory := os.getenv('FORECAST_PROOF'):
            page.screenshot(path=Path(directory)/f'{width}x{height}.jpg', quality=92)
        print(f'{width}×{height}: four forecasts and Cover clear, both motion preferences.')
    browser.close()
