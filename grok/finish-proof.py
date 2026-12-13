"""Run against a fresh loopback Worker after building the world card."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

base = os.environ.get('WORLD_URL', 'http://127.0.0.1:4173')
assert urlsplit(base).hostname == '127.0.0.1'
out = os.getenv('FINISH_PROOF')
expect.set_options(timeout=30000)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=base)

    def post(path, data, token=None):
        response = api.post('/world/' + path, data=data, max_redirects=0,
                            headers={'Authorization': 'Bearer ' + token} if token else {})
        assert response.ok, response.status
        return response.json()

    party = [('Ironwright', 'warden'), ('Pathfinder', 'ranger'), ('Runekeeper', 'seer')]
    leader = post('join', dict(name='Marshal', role='warden', party=[name for name, role in party]))
    token, hero = leader['token'], leader['self']['id']
    state = leader

    def act(action, **args):
        global state
        sleep(state['tactics']['cooldownMs']/1000 + .03)
        state = post('act', dict(action=action, rev=state['self']['rev'], **args), token)

    def sample():
        return dict(look=post('look', {}, token), watch=post('watch', dict(id=hero, replay=True)))

    for name, role in party:
        guest = post('join', dict(name=name, role=role))
        act('assign', member=name, controller=guest['self']['id'])
    start = sample()
    for foe in ['e-0', 'e-2']:
        if foe == 'e-2':
            middle = sample()
            act('move', x=-6, z=1)
        act('engage', target=foe)
        if foe == 'e-0':
            one = sample()
        act('strike', target=foe)
        act('strike', target=foe)
    end = sample()
    assert state['self']['kills'] == 2
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    errors = []

    # Replay native responses with controlled poll boundaries. The browser
    # itself may only inspect, including the owner's skipped-revision read.
    for case in ['owner-gap', 'watch-gap', 'owner-lag', 'owner-failure', 'copy', 'manual', 'open', 'gap', 'watch', 'owner']:
        active = start
        owner = case.startswith("owner")
        matched = False
        reads = []
        page = browser.new_page(viewport=dict(width=320, height=568), reduced_motion='reduce')
        page.on('pageerror', lambda error: errors.append(str(error)))

        def intercept(route):
            req = route.request
            if req.method == 'GET' and req.url.split('?')[0] == base + '/':
                return route.continue_()
            if req.method == 'POST' and req.url in (base + '/world/watch', base + '/world/look'):
                op = req.url.split('/')[-1]
                data = active[op].copy()
                if op == 'look':
                    assert owner
                elif 'authorization' in req.headers:
                    raise AssertionError("Public replay received a bearer")
                elif not req.post_data_json.get('replay'):
                    data.pop('replay')
                elif active is one:
                    reads.append(req.post_data_json)
                    if case.endswith('-gap'):
                        data['replay'] = data['replay'][:-1]
                    if case == 'owner-lag' and not matched:
                        data = start['watch']
                    if case == 'owner-failure' and not matched:
                        return route.fulfill(status=503, json={'error':'Unavailable'})
                elif case == 'gap' and active is end:
                    data['replay'] = data['replay'][:-2] + data['replay'][-1:]
                return route.fulfill(json=data)
            errors.append(req.method + ' ' + urlsplit(req.url).path)
            route.abort()

        page.route('**/*', intercept)
        page.goto(base + ('/' if owner else '/?watch=' + hero))
        if owner:
            page.evaluate("t=>localStorage.setItem('frontier:Marshal',t)", token)
            page.locator('#join').click()
        page.locator('#company').click()
        page.get_by_role('button', name='Shared expedition').click()
        progress = page.locator('#expeditionProgress')
        expect(progress).to_contain_text('0 / 2 wins')
        if '-' in case:
            # A private transaction increments rev without a replay row. Exercise
            # the same public projection with an otherwise real one-step sample.
            page.evaluate("""Object.defineProperty(navigator, 'clipboard', {value: {
                writeText: async () => {throw Error('Unavailable')}
            }})""")
            copy = page.get_by_role('button', name='Copy expedition for Ironwright')
            copy.press('Enter')
            manual = page.locator('#dispatch textarea')
            expect(manual).to_be_focused()
            active = one
            gap = case.endswith('-gap')
            expect(progress).to_contain_text('History incomplete' if gap else 'Checking history', timeout=11000)
            expect(page.locator('#dispatch button:enabled')).to_have_count(0)
            expect(page.locator('#dispatch .due')).to_have_count(0)
            expect(manual).to_be_hidden()
            expect(manual).to_have_value('')
            expect(page.locator('#close')).to_be_focused()
            assert reads and all(q == dict(id=hero,replay=True) for q in reads), reads
            assert 'light' not in progress.inner_text().lower()
            expect(progress).to_contain_text('Drafts closed' if gap else 'Drafts paused')
            expect(progress).to_be_in_viewport(ratio=1)
            expect(page.locator('#dispatch .seat-goal')).to_be_hidden()
            if out:
                Path(out).mkdir(parents=True, exist_ok=True)
                page.screenshot(path=Path(out)/(case+'.jpg'), quality=90)
            if not gap:
                matched = True
                expect(progress).to_contain_text('1 / 24 actions')
                expect(progress).to_contain_text('Marshal to act')
                expect(copy).to_be_enabled()
                count = len(reads)
                copy.press('Enter')
                expect(manual).to_be_focused()
                assert len(reads) == count, 'Re-read already verified revision'
            print(case, len(reads), 'public reads', flush=True)
            page.close()
            continue
        panel_open = case in ('open', 'copy', 'manual')
        if panel_open:
            focused = page.locator('#close')
            if case != 'open':
                focused = page.get_by_role('button', name='Copy expedition for Marshal')
            focused.focus()
            if case == 'manual':
                page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => {throw Error('Unavailable')}}})")
                focused.press('Enter')
                focused = page.get_by_role('textbox', name='Copy draft manually')
                expect(focused).to_be_focused()
            page.locator('#panel').evaluate('e=>e.scrollTop=e.scrollHeight')
            active = middle
            expect(progress).to_contain_text('1 / 2 wins')
            expect(focused).to_be_focused()
            assert page.locator('#panel').evaluate('e=>e.scrollTop>0')
        else:
            page.keyboard.press('Escape')
            expect(page.locator('#panel')).to_be_hidden()
            page.locator('#company').focus()
        active = end
        # The notice expires. Read focus and the entire rectangle in the same
        # frame as the result, even when software rendering is slow.
        selector = '#expeditionProgress' if panel_open else '#notice'
        sample_result = page.wait_for_function("""selector => {
            const node = document.querySelector(selector)
            if (!node?.innerText.includes('Two victories') || !node.getClientRects().length) return
            const {top, left, bottom, right} = node.getBoundingClientRect()
            return {
                text: node.innerText, focus: document.activeElement.id, height: node.clientHeight,
                fits: top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth &&
                      node.scrollWidth <= node.clientWidth
            }
        }""", arg=selector).json_value()
        text = sample_result['text']
        assert 'Captain +50 XP' in text and sample_result['fits'], sample_result
        if case == 'gap':
            assert 'Linked seats' not in text
        else:
            assert 'Linked seats used · 1 of 3' in text
        if panel_open:
            expect(progress).to_be_in_viewport(ratio=1)
            expect(page.locator('#close')).to_be_focused()
            assert 'No turn · Pathfinder, Runekeeper' in text
            expect(progress).to_have_attribute('aria-atomic', 'true')
        else:
            assert sample_result['focus'] == 'company' and sample_result['height'] < 90, sample_result
        print(case, sample_result, flush=True)
        if out:
            Path(out).mkdir(parents=True, exist_ok=True)
            page.screenshot(path=Path(out)/(case+'.jpg'), quality=90)
        page.close()
    assert not errors, errors
    browser.close()
