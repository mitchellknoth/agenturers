"""A fresh local world, one MCP participant, one touch player and a spectator."""
import os
import json
import time
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

url = os.environ.get('WORLD_URL', 'http://127.0.0.1:4173')
assert urlsplit(url).hostname in ('127.0.0.1', 'localhost')
out = Path(os.environ.get('RALLY_PROOF') or tempfile.mkdtemp(prefix='rallies-'))
out.mkdir(parents=True, exist_ok=True)
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])
    api = pw.request.new_context(base_url=url)

    def legacy_join(route):
        # Exercise backwards compatibility with heroes created before parties.
        body = route.request.post_data_json
        body.pop('party', None)
        route.continue_(post_data=json.dumps(body))


    def tool(tool_name, **args):
        result = api.post('/mcp', headers={'Accept': 'application/json, text/event-stream'},
                          data={'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call',
                                'params': {'name': tool_name, 'arguments': args}})
        assert result.ok, result.status
        reply = result.json()['result']
        assert not reply.get('isError'), reply['content']
        return reply['structuredContent']

    def page(width, height):
        p = browser.new_page(viewport={'width': width, 'height': height}, has_touch=True,
                             reduced_motion='reduce')
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda c: errors.append(c.text) if c.type == 'error' else None)
        return p

    def capture(p, name):
        assert p.locator('#panel').evaluate('(el) => el.scrollWidth <= el.clientWidth')
        assert p.locator('.hunt').evaluate_all("""items => items.length === 8 && items.every(
            el => el.clientHeight >= 44 && el.scrollHeight <= el.clientHeight + 1 &&
            el.scrollWidth <= el.clientWidth + 1)""")
        p.screenshot(path=out / (name + '.jpg'), quality=91)

    player = page(1280, 720)
    player.route('**/world/join', legacy_join)
    player.goto(url)
    with player.expect_response('**/world/join') as reply:
        player.locator('#join').tap()
    joined = reply.value.json()
    hero = joined['self']['id']
    hunt = next(h for h in joined['hunts'] if h['region'] == 'Blackfen')
    target = hunt['id']
    assert hunt['hp'] == hunt['maxHp'] and not hunt['contributors']
    assert not any(e['id'] == target for e in joined['enemies'])

    def open_hunts(p):
        p.locator('#ledger').focus()
        p.keyboard.press('Enter')
        title = p.locator('#hunts h3')
        expect(title).to_be_focused()
        expect(title).to_be_in_viewport(ratio=1)
        p.keyboard.press('Enter')
        expect(p.locator('#panel')).to_be_visible()
        expect(title).to_be_focused()

    for w, h in [(568, 280), (1366, 768), (1280, 720)]:
        player.set_viewport_size(dict(width=w, height=h))
        open_hunts(player)
        player.keyboard.press('Tab')
        expect(player.locator('#hunts .hunt').first).to_be_focused()
        if w != 1280:
            player.keyboard.press('Escape')
            expect(player.locator('#ledger')).to_be_focused()
    row = player.locator('#hunts').get_by_role('button', name='Mire Lantern')
    expect(row.locator('em')).to_have_text('+140 XP')
    expect(row.locator('.prize')).to_contain_text('75 base + 65 first clear')
    expect(row.locator('.prize b')).to_have_text('→ Lv 3')
    expect(player.locator('#hunts .hunt').first.locator('em')).to_have_text('+100 XP')
    expect(player.locator('#hunts .hunt').last.locator('em')).to_have_text('+270 XP')
    row.focus()
    origin = row.bounding_box()
    state = tool('enter_world', name='Ironwright', role='warden')
    token = state.pop('token')

    def act(action, **args):
        global state
        time.sleep(state['tactics']['cooldownMs'] / 1000 + 0.03)
        state = tool('act_in_world', action=action, token=token, rev=state['self']['rev'],
                     brief=True, **args)
        assert token not in str(state)

    for _ in range(4):
        act('move', x=hunt['x'], z=hunt['z'])
    for _ in range(2):
        act('strike', target=target)
    assert state['rallies'][0]['creditMs'] == 60000
    expect(row).to_contain_text('1 hunter', timeout=12000)
    expect(row).to_contain_text('96 / 120 HP')
    expect(row.locator('.report b')).to_be_visible()
    expect(row.locator('.report b')).to_have_text('Charged')
    expect(row).to_be_focused()
    assert row.bounding_box() == origin
    row.blur()
    capture(player, 'atlas')
    for width, height in [(768, 1024), (731, 420), (568, 280), (320, 568), (390, 844)]:
        player.keyboard.press('Escape')
        player.set_viewport_size({'width': width, 'height': height})
        open_hunts(player)
        expect(row).to_be_in_viewport(ratio=1)
        capture(player, 'atlas-' + str(width))

    # Travel must never initiate an attack, even if another player is already fighting.
    row.tap()
    expect(player.locator('#target')).to_contain_text('Mire Lantern', timeout=30000)
    expect(player.locator('#forecast')).to_contain_text('Charged')
    expect(player.locator('#stop')).to_be_hidden()

    def tap(action):
        with player.expect_response('**/world/act') as event:
            player.locator('[data-act=' + action + ']').tap()
        assert event.value.ok
        return event.value.json()

    tap('guard')
    helped = tap('strike')
    assert helped['self']['hp'] == 84 and helped['self']['xp'] == 0
    player.locator('#ledger').tap()
    expect(row).to_contain_text('2 hunters')
    expect(row).to_contain_text('Credit')
    expect(row).to_contain_text('84 / 120 HP')
    capture(player, 'shared')
    observer = page(1280, 720)
    observer.goto(url + '/?watch=' + hero)
    open_hunts(observer)
    expect(observer.locator('button.hunt')).to_have_count(0)
    expect(observer.locator('.rally')).to_contain_text('2 hunters')
    expect(observer.locator('.rally em')).to_have_text('+140 XP')
    for _ in range(7):
        act('guard')
        assert state['rallies'][0]['contributors'] == 2
        act('strike', target=target)
    assert state['rallies'] == [] and state['trophies'] == [target]
    assert state['self']['xp'] == 140
    for p in [player, observer]:
        expect(p.locator('.hunt.earned')).to_contain_text('Returns in', timeout=10000)
        expect(p.locator('.hunt.earned em')).to_have_text('+75 XP')
        expect(p.locator('.hunt.earned .prize')).to_contain_text('✓ Trophy')
        expect(p.locator('.hunt.earned .prize b')).to_have_text('→ Lv 5')
        expect(p.locator('#hunts .hunt').first.locator('.prize b')).to_have_text('→ Lv 5')
        expect(p.locator('.rally')).to_have_count(0)
        expect(p.locator('.hunt.earned .report b')).to_be_hidden()
        expect(p.locator('#ledger')).to_have_text('Hunts · 1 / 8')
        expect(p.locator('#level')).to_have_text('3')
    capture(player, 'trophy')
    final = tool('watch_world', id=hero)['self']
    assert final['rev'] == helped['self']['rev'] and final['xp'] == 140
    assert final['level'] == 3
    expect(row).to_contain_text('120 / 120 HP', timeout=26000)
    expect(row).to_contain_text('Trophy')
    expect(row.locator('em')).to_have_text('+75 XP')
    assert not errors, errors
    print('Captures', out)
    print('Blackfen rally, focus, remote discovery, touch travel, 2 credits, 140 XP each, spectator and respawn passed.')
    browser.close()
