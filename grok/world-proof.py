"""Run against a fresh local Worker. Two real clients, one simulated MCP Apps host."""
import os
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    api = pw.request.new_context(base_url=url)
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
    card.set_content("""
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
        </script>""")
    html = api.get("/").text()
    card.evaluate("([first,html])=>{window.first=first;child.srcdoc=html}", [state, html])
    frame = card.frame_locator('iframe')
    expect(frame.locator('#hero')).to_have_text("Pathfinder", timeout=20000)
    expect(frame.locator('#action')).to_be_hidden()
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
    card.wait_for_function("window.watchRequest")
    req = card.evaluate("window.watchRequest")
    assert req["params"] == {"name":"watch_world","arguments":{"id":pid}}
    public = tool("watch_world", id=pid)
    assert token not in str(public)
    card.evaluate("([id, data])=>post({id,result:{structuredContent:data}})", [req["id"], public])
    expect(frame.locator('#level')).to_have_text('2', timeout=15000)
    card.close()
    print("Two encounters, XP and spectator bridge passed", flush=True)

    player = browser.new_page(viewport={"width":390,"height":844},has_touch=True)
    player.on("pageerror", lambda err: errors.append(str(err)))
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
    assert not errors, errors
    print("Touch, roster, map, combat, resume passed")
    browser.close()
