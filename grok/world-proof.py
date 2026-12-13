"""Run against a fresh local Worker. Two real clients, one simulated MCP Apps host."""
import os
import json
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from card_host import mount_card
from world_timing import check_sigil_resume, finish_on_arrival

url = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    api = pw.request.new_context(base_url=url)

    def legacy_join(route):
        # Exercise backwards compatibility with heroes created before parties.
        body = route.request.post_data_json
        body.pop('party', None)
        route.continue_(post_data=json.dumps(body))

    def tool(tool_name, **args):
        result = api.post("/mcp", headers={"Accept": "application/json, text/event-stream"},
                          data={"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                "params": {"name": tool_name, "arguments": args}})
        assert result.ok
        data = result.json()["result"]
        assert not data.get("isError"), data["content"]
        return data["structuredContent"]

    state = tool("enter_world", name="Pathfinder", role="ranger")
    token = state.pop("token")
    pid = state["self"]["id"]
    card = browser.new_page(viewport={"width": 520, "height": 560}, reduced_motion="reduce")
    card.on("pageerror", lambda err: errors.append(str(err)))
    # This fixture answers only read-only requests from the sandbox.
    host = """
        <style>body{margin:0}iframe{width:100%;height:560px;border:0}</style>
        <iframe sandbox="allow-scripts"></iframe>
        <script>
        const child = document.querySelector('iframe')
        const post = payload => child.contentWindow.postMessage({jsonrpc:'2.0',...payload},'*')
        window.onmessage=({data})=>{
          if(data.method==='ui/initialize')post({id:data.id,result:{protocolVersion:data.params.protocolVersion}})
          if(data.method==='ui/notifications/initialized')post({method:'ui/notifications/tool-result',
              params:{structuredContent:window.first}})
          if(data.method==='tools/call')window.watchRequest=data
        }
        </script>"""
    frame = mount_card(card, host, api.get("/").text(), state)
    expect(frame.locator('#hero')).to_have_text("Pathfinder", timeout=20000)
    expect(frame.locator('#action')).to_be_hidden()
    frame.locator('#experience').click()
    expect(frame.locator('.xp-rank')).to_contain_text('Level 1')
    expect(frame.locator('.xp-awards')).to_have_count(0)
    expect(frame.locator('.xp-history')).to_contain_text('Assist history is private')
    frame.locator('#close').click()
    def act(action, **args):
        global state
        time.sleep(.38)
        state = tool('act_in_world', token=token, action=action, rev=state['self']['rev'], **args)
    act('strike', target='e-0')
    act('strike', target='e-0')
    assert state['self']['xp'] == 25
    act('move', x=-10, z=3)
    act('strike', target='e-2')
    act('strike', target='e-2')
    assert state['self']['level'] == 2 and state['self']['kills'] == 2
    assert state['tactics']['sigils'] == ['ember', 'stone', 'bloom']
    act('attune', sigil='stone')
    assert state['self']['sigil'] == 'stone' and state['tactics']['sigils'] == []
    card.wait_for_function("window.watchRequest")
    req = card.evaluate("window.watchRequest")
    assert req["params"] == {"name":"watch_world","arguments":{"id":pid}}
    public = tool("watch_world", id=pid)
    assert token not in str(public)
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [req["id"], public])
    expect(frame.locator('#level')).to_have_text('2', timeout=15000)
    expect(frame.locator('#sigilName')).to_have_text('Stone')
    frame.locator('#sigils').click()
    expect(frame.locator('#seals .active')).to_contain_text('Stone')
    expect(frame.locator('#seals button:enabled')).to_have_count(0)
    expect(frame.locator('#attune')).to_be_hidden()
    card.keyboard.press("Escape")
    # A late spectator can recover both fights, even after enemies respawn.
    frame.locator('#replay').click()
    card.wait_for_function("window.watchRequest.params.arguments.replay === true")
    history = card.evaluate("window.watchRequest")
    assert history['params'] == {"name":"watch_world","arguments":{"id":pid,"replay":True}}
    recording = tool("watch_world", id=pid, replay=True)
    assert token not in str(recording) and len(recording['replay']) == 6
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [history["id"], recording])
    expect(frame.locator('#count')).to_have_text('1 / 6')
    expect(frame.locator('#experience')).to_be_disabled()
    expect(frame.locator('#play')).to_have_text('Play')
    expect(frame.locator('#level')).to_have_text('1')
    frame.locator('#seek').press('End')
    expect(frame.locator('#caption')).to_have_text('Attune · Stone')
    frame.locator('#openJournal').press("Enter")
    expect(frame.locator('#journalSteps button[aria-current]')).to_contain_text('Attune · Stone')
    expect(frame.locator('#journalSteps button')).to_have_count(6)
    expect(frame.locator('#journalSteps button[data-command=captain]')).to_have_count(6)
    frame.locator('#journalSteps button').nth(4).press("Enter")
    expect(frame.locator('#journal')).to_be_hidden()
    expect(frame.locator('#openJournal')).to_be_focused()
    expect(frame.locator('#caption')).to_contain_text('+25 XP · Level 2')
    expect(frame.locator('#sigilName')).not_to_have_text('Stone')
    act("move", x=-22, z=3)
    progressed = tool("watch_world", id=pid)
    card.wait_for_function("seq=>window.watchRequest.id>seq", arg=history['id'])
    poll = card.evaluate("window.watchRequest")
    assert poll['params'] == {"name":"watch_world","arguments":{"id":pid}}
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [poll["id"], progressed])
    # A delayed older poll must not replace either the recording or the current hero.
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [req["id"], public])
    expect(frame.locator('#count')).to_have_text('5 / 6')
    frame.locator('#live').click()
    expect(frame.locator('#experience')).to_be_enabled()
    expect(frame.locator('#near')).to_contain_text('-22, 3')
    expect(frame.locator('#sigilName')).to_have_text('Stone')
    expect(frame.locator('#action')).to_be_hidden()
    assert tool("watch_world", id=pid)['self'] == progressed['self']
    # Another hero finishes a shared fight. The reward changes XP but not
    # the watched player's revision or the combat step that earned credit.
    ally = tool("enter_world", name="Scout", role="ranger")
    tool("act_in_world", token=ally['token'], rev=0, action="move", x=-16, z=-16)
    act('move', x=-16, z=-10)
    act('strike', target='e-17')
    before_assist = tool('watch_world', id=pid)
    card.wait_for_function("seq=>window.watchRequest.id>seq", arg=poll['id'])
    earlier = card.evaluate("window.watchRequest")
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [earlier["id"], before_assist])
    expect(frame.locator('#progress')).to_have_text('0 / 50 XP · 2 slain')
    tool("act_in_world", token=ally['token'], rev=1, action="strike", target="e-17")
    credit = tool("watch_world", id=pid, replay=True)
    assert credit['self']['rev'] == before_assist['self']['rev']
    assert credit['self']['xp'] == 75 and credit['replay'][-1]['after']['xp'] == 50
    frame.locator('#replay').click()
    card.wait_for_function("window.watchRequest.params.arguments.replay === true")
    shared = card.evaluate("window.watchRequest")
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [shared["id"], credit])
    expect(frame.locator('#count')).to_have_text('1 / 9')
    frame.locator('#seek').press('End')
    expect(frame.locator('#progress')).to_have_text('0 / 50 XP · 2 slain')
    frame.locator('#openJournal').click()
    expect(frame.locator('#journalSteps p')).to_have_text('Between turns · Captain +25 XP')
    card.keyboard.press('Escape')
    expect(frame.locator('#journal')).to_be_hidden()
    expect(frame.locator('#cinema')).to_be_visible()
    card.keyboard.press('Escape')
    expect(frame.locator('#progress')).to_have_text('25 / 50 XP · 3 slain')
    card.close()
    # Sample real WebGL hit labels together with the HUD every frame. The
    # hero must still have full health when their outgoing attack lands.
    film = browser.new_page(viewport={"width":1280, "height":720}, reduced_motion="no-preference")
    film.on("pageerror", lambda err: errors.append(str(err)))
    film.goto(url + '/?watch=' + pid)
    expect(film.locator('#replay')).to_be_visible()
    film.evaluate("""() => {
      window.contacts = []
      function observe() {
        const hits = [...document.querySelectorAll('#labels b')].map(b => b.textContent)
        if (hits.length) contacts.push([hits.at(-1),document.getElementById('health').textContent])
        if (contacts.at(-1)?.[0] !== '−4') requestAnimationFrame(observe)
      }
      requestAnimationFrame(observe)
    }""")
    film.locator('#replay').click()
    film.wait_for_function("contacts.at(-1)?.[0] === '−4'", timeout=15000)
    contacts = film.evaluate("contacts")
    assert contacts[0] == ['−9','75 / 75 HP'] and contacts[-1] == ['−4','71 / 75 HP'], contacts
    assert all(hp == '75 / 75 HP' for hit,hp in contacts if hit == '−9')
    film.close()
    print("Two encounters, XP, replay and spectator bridge with shared credit passed", flush=True)

    player = browser.new_page(viewport={"width":390,"height":844},has_touch=True)
    player.on("pageerror", lambda err: errors.append(str(err)))
    player.route('**/world/join', legacy_join)
    player.goto(url)
    player.locator('#roster').tap()
    expect(player.locator('.seat')).to_have_count(13)
    player.locator('.seat').nth(1).tap()
    expect(player.locator('#name')).to_have_text('Ironwright')
    player.locator('#join').tap()
    expect(player.locator('#hero')).to_have_text('Ironwright', timeout=20000)
    with player.expect_response('**/world/act') as event:
        player.locator('[data-act=guard]').tap()
    assert event.value.json()['self']['rev'] == 1
    player.locator('#map').tap()
    with player.expect_response('**/world/act') as event:
        player.locator('#atlas').tap(position={'x':40,'y':120})
    progress = event.value.json()['self']
    assert progress['x'] < 0
    player.keyboard.press('Escape')
    player.reload()
    with player.expect_response('**/world/look') as event:
        player.locator('#next').tap()
        player.locator('#join').tap()
    assert event.value.json()['self']['id'] == progress['id']
    print("Touch, roster, map, combat, resume passed")
    player.locator('#ledger').tap()
    expect(player.locator('.hunt')).to_have_count(8)
    player.locator('.hunt').first.tap()
    expect(player.locator('#target')).to_contain_text("Ivory Castellan", timeout=30000)
    expect(player.locator('#stop')).to_be_hidden()
    # The Warden entered with Guard raised. The first counter consumes it.
    forecast = player.locator('#forecast')
    expect(forecast).to_contain_text('Guarded')
    expect(player.locator('[data-act=strike]')).to_have_attribute('data-amount', '12')
    def tap_move(action):
        with player.expect_response('**/world/act') as event:
            player.locator(f'[data-act={action}]').tap()
        assert event.value.ok
        state = event.value.json()
        assert state['self']['id'] == progress['id']
        return state
    tap_move('strike')
    second = tap_move('strike')
    expect(forecast).to_have_text('Charged · Crownfall · −16 HP')
    expect(player.locator('[data-act=guard]')).to_have_attribute('data-amount', 'Block 12')
    tap_move('guard')
    expect(forecast).to_have_text('Charged · Crownfall · −4 HP · Guarded')
    third = tap_move('strike')
    assert second['self']['hp'] - third['self']['hp'] == 4
    expect(forecast).not_to_contain_text('Charged')
    state = third
    for _ in range(7):
        foe = next(e for e in state['enemies'] if e['id'] == state['hunts'][0]['id'])
        finishing = foe['forecast']['strikeDamage'] == foe['hp']
        if finishing:
            expect(forecast).to_have_text('Strike finishes · Mark risks −8 HP')
            break
        state = tap_move('strike')
    assert finishing
    # The next visitor arrives during the same elite's 20-second recovery.
    visitor = browser.new_page(viewport={"width": 520, "height": 640}, reduced_motion="reduce")
    visitor.on('pageerror', lambda err: errors.append(str(err)))
    visitor.route('**/world/join', legacy_join)
    visitor.goto(url)
    with visitor.expect_response('**/world/join') as joined:
        visitor.locator('#join').click()
    visitor.locator('#ledger').click()
    def finish_guardian():
        global state
        before = state['self']['hp']
        state = tap_move('strike')
        assert state['self']['hp'] == before and state['hunts'][0]['earned']
    finish_on_arrival(visitor, state['hunts'][0], joined.value.json()['tactics']['reach'], finish_guardian)
    assert state["self"]["xp"] == 100 and state["hunts"][0]["earned"]
    expect(player.locator('#ledger')).to_have_text('Hunts · 1 / 8')
    expect(player.locator('#level')).to_have_text('3')
    # Reproduce an observer missing the entire interval between a co-op
    # award and respawn. Overlay only the late award on the real return poll.
    def late_award(route):
        response = route.fetch()
        data = response.json()
        if any(e['id'] == data['hunts'][0]['id'] and e['hp'] for e in data['enemies']):
            data['hunts'][0]['earned'] = True
            data['self'].update(xp=100, level=3, kills=1)
        route.fulfill(response=response, json=data)
    visitor.route('**/world/look', late_award)
    expect(visitor.locator('#target')).to_contain_text('Ivory Castellan', timeout=25000)
    # These must be updated by this response, not the next 2.2-second poll.
    expect(visitor.locator('#notice')).to_contain_text('Trophy earned', timeout=900)
    expect(visitor.locator('[data-act=strike]')).to_be_enabled(timeout=900)
    expect(visitor.locator('#ledger')).to_have_text('Hunts · 1 / 8', timeout=900)
    expect(visitor.locator('#readout')).to_contain_text('Victory · +100 XP')
    # Release the completed visitor's WebGL context before opening the spectator.
    visitor.close()
    spectator = browser.new_page(viewport={"width":1280,"height":720})
    spectator.on('pageerror', lambda err: errors.append(str(err)))
    spectator.goto(url + '/?watch=' + progress['id'])
    spectator.locator('#ledger').click()
    expect(spectator.locator('.hunt.earned')).to_have_count(1)
    expect(spectator.locator('button.hunt')).to_have_count(0)
    expect(spectator.locator('#action')).to_be_hidden()
    # A wounded hero may choose once. Switching requires full health.
    player.locator('#sigils').tap()
    player.locator('#seals [data-sigil="bloom"]').tap()
    with player.expect_response('**/world/act') as event:
        player.locator('#attune').tap()
    state = event.value.json()
    assert state['self']['sigil'] == 'bloom'
    expect(player.locator('#sigilName')).to_have_text('Bloom')
    player.locator('#sigils').tap()
    expect(player.locator('#attune')).to_be_hidden()
    player.keyboard.press('Escape')
    assert state['tactics']['restHp'] == 22
    expect(player.locator('[data-act="rest"]')).to_have_attribute('data-amount', '+22')
    hp = state['self']['hp']
    state = tap_move('rest')
    assert state['self']['hp'] == hp + 22
    for _ in range(4):
        if state['self']['hp'] == state['self']['maxHp']:
            break
        state = tap_move('rest')
    player.locator('#sigils').tap()
    player.locator('#seals [data-sigil="ember"]').press('Enter')
    with player.expect_response('**/world/act') as event:
        expect(player.locator('#attune')).to_be_enabled()
        player.locator('#attune').press('Enter')
    assert event.value.json()['self']['sigil'] == 'ember'
    spectator.keyboard.press('Escape')
    expect(spectator.locator('#sigilName')).to_have_text('Ember', timeout=9000)
    spectator.locator('#sigils').click()
    expect(spectator.locator('#seals button:enabled')).to_have_count(0)
    expect(spectator.locator('#attune')).to_be_hidden()
    spectator.close()
    check_sigil_resume(browser, url, player.context.storage_state(), event.value.json())
    player.reload()
    player.locator('#next').tap()
    player.locator('#join').tap()
    expect(player.locator('#sigilName')).to_have_text('Ember')
    print("Attunement, healing, switch, resume and read-only spectators passed")
    assert not errors, errors
    print("Touch pursuit, first trophy, XP and read-only hunt list passed")
    browser.close()
