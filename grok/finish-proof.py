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
        act('strike', target=foe)
        act('strike', target=foe)
    end = sample()
    assert state['self']['kills'] == 2
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    errors = []

    # Replay native responses with controlled poll boundaries. The browser
    # itself may only inspect, including the owner's skipped-revision read.
    for case in ['watch', 'owner', 'gap', 'open']:
        active = start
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
                    assert case == 'owner'
                elif not req.post_data_json.get('replay'):
                    data.pop('replay')
                elif case == 'gap' and active is end:
                    data['replay'] = data['replay'][:-2] + data['replay'][-1:]
                return route.fulfill(json=data)
            errors.append(req.method + ' ' + urlsplit(req.url).path)
            route.abort()

        page.route('**/*', intercept)
        page.goto(base + ('/' if case == 'owner' else '/?watch=' + hero))
        if case == 'owner':
            page.evaluate("t=>localStorage.setItem('frontier:Marshal',t)", token)
            page.locator('#join').click()
        page.locator('#company').click()
        page.get_by_role('button', name='Shared expedition').click()
        progress = page.locator('#expeditionProgress')
        expect(progress).to_contain_text('0 / 2 wins')
        if case == 'open':
            page.locator('#close').focus()
            page.locator('#panel').evaluate('e=>e.scrollTop=e.scrollHeight')
            active = middle
            expect(progress).to_contain_text('1 / 2 wins')
            assert page.locator('#panel').evaluate('e=>e.scrollTop>0')
        else:
            page.keyboard.press('Escape')
            expect(page.locator('#panel')).to_be_hidden()
        active = end
        result = progress if case == 'open' else page.locator('#notice')
        expect(result).to_contain_text('Two victories')
        expect(result).to_contain_text('Captain +50 XP')
        if case == 'gap':
            expect(result).not_to_contain_text('Linked seats')
        else:
            expect(result).to_contain_text('Linked seats used · 1 of 3')
        if case == 'open':
            expect(page.locator('#close')).to_be_focused()
            expect(result).to_contain_text('No turn · Pathfinder, Runekeeper')
            expect(result).to_have_attribute('aria-atomic', 'true')
        else:
            assert result.evaluate('e=>e.clientHeight < 90')
        expect(result).to_be_in_viewport(ratio=1)
        assert result.evaluate('e=>e.scrollWidth<=e.clientWidth')
        print(case, result.inner_text(), flush=True)
        if out:
            Path(out).mkdir(parents=True, exist_ok=True)
            page.screenshot(path=Path(out)/(case+'.jpg'), quality=90)
        page.close()
    assert not errors, errors
    browser.close()
