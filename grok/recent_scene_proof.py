"""Public snapshots from journal-proof's local Worker, including an ally finish."""
from playwright.sync_api import expect
from card_host import mount_card


def recent_scenes(browser, live_url, html, first, observed, guest, out):
    errors = []

    def new_page():
        page = browser.new_page(viewport=dict(width=320, height=568), reduced_motion="reduce", has_touch=True)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("request", lambda r: errors.append(r.url) if r.method != "GET"
                and not r.url.endswith("/world/watch") else None)
        return page

    page = new_page()
    find = page.locator
    recent = find("#recentScene")
    calls = []
    page.on("request", lambda r: calls.append(r.post_data_json) if r.url.endswith("/world/watch")
            and r.post_data_json.get("replay") else None)
    page.goto(live_url)
    expect(recent).to_be_visible(timeout=15000)
    for w, h, name in [(320,568,"phone"), (568,280,"landscape"), (1280,720,"desktop")]:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_function("view.width===innerWidth && view.height===innerHeight")
        for button in (recent, find("#replay")):
            expect(button).to_be_in_viewport(ratio=1)
            button.click(trial=True)
        assert find("#spectate").evaluate("el => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 48")
        if out:
            page.screenshot(path=out / (name+"-live.jpg"), quality=85)
    assert not calls
    recent.press("Enter")
    expect(find("#play")).to_be_focused()
    expect(find("#play")).to_have_text("Play")
    expect(find("#count")).to_have_text("1 / 2")
    find("#advance").tap()
    expect(find("#caption")).not_to_contain_text("XP")
    find("#live").click()
    expect(recent).to_be_focused()
    assert calls == [dict(id=observed["self"]["id"], replay=True)]

    held = []
    page.route("**/world/watch", lambda r: held.append(r) if r.request.post_data_json.get("replay")
               else r.continue_())
    expired = {**observed, "self":{**observed["self"], "rev":observed["self"]["rev"]+24}}
    malformed = {**observed, "replay":[dict(action="engage", before=observed["replay"][0]["before"],
                                              after=observed["replay"][0]["after"]), observed["replay"][-1]]}
    cases = [(None, None)]
    cases += [(bad, "Replay unavailable") for bad in
              ({**observed, "replay":[None]}, guest, first, expired, malformed)]
    cases += [({**observed, "replay":rows}, "No recent scene") for rows in ([], observed["replay"][:3])]
    for bad, message in cases:
        with page.expect_request(lambda r:r.url.endswith("/world/watch") and r.post_data_json.get("replay")):
            recent.evaluate("el=>{el.click();el.click()}")
        expect(recent).to_have_attribute("aria-busy","true")
        if bad is None:
            page.keyboard.press("Escape")
        held.pop().fulfill(json=bad or observed)
        expect(recent).not_to_have_attribute("aria-busy","true")
        if message:
            expect(find("#notice")).to_contain_text(message)
        expect(find("#cinema")).to_be_hidden()
    assert len(calls) == 1 + len(cases) and not held
    page.unroute("**/world/watch")
    page.goto(live_url.split("?")[0] + "?watch=" + guest["self"]["id"])
    recent.tap()
    expect(find("#notice")).to_contain_text("watch the captain")
    expect(find("#cinema")).to_be_hidden()
    page.close()

    # Use the actual linked fight as the latest chapter in an isolated MCP card.
    page = new_page()
    host = """<style>body{margin:0}iframe{width:100%;height:560px;border:0}</style>
    <iframe sandbox="allow-scripts"></iframe><script>
    const post = payload => document.querySelector('iframe').contentWindow.postMessage({jsonrpc:'2.0',...payload},'*')
    window.calls=[];window.polled=0
    window.onmessage=({data})=>{
      if(data.method==='ui/initialize')post({id:data.id,result:{protocolVersion:data.params.protocolVersion}})
      if(data.method==='ui/notifications/initialized')post({method:'ui/notifications/tool-result',
        params:{structuredContent:window.first}})
      if(data.method==='tools/call'){
        calls.push(data.params)
        if(!data.params.arguments.replay)window.polled++
        else if(window.held){window.held.push(data.id);return}
        post({id:data.id,result:{structuredContent:data.params.arguments.replay?window.historyRead:window.first}})
      }
    }</script>"""
    card = mount_card(page, host, html, {k:v for k,v in first.items() if k!="replay"})
    page.evaluate("snapshot=>window.historyRead=snapshot",first)
    launch = card.locator("#recentScene")
    expect(launch).to_be_visible(timeout=15000)
    # Replay the second tap at the original screen point, 150ms later.
    # Keep its event time independent of WebGL startup on slower machines.
    launch.evaluate("""button => button.addEventListener('click', e => {
        window.press = {clientX:e.clientX, clientY:e.clientY, time:e.timeStamp}
    }, {once:true})""")
    launch.tap()
    expect(card.locator("#play")).to_be_focused()
    card.locator("#play").evaluate("""button => {
        const {clientX,clientY,time} = window.press
        const target = document.elementFromPoint(clientX,clientY)
        for (const type of ['pointerdown','pointerup','click']) {
            const e = new PointerEvent(type,{clientX,clientY,pointerId:3,detail:1,isPrimary:true,
                pointerType:'touch',bubbles:true,cancelable:true})
            Object.defineProperty(e,'timeStamp',{value:time+150})
            target.dispatchEvent(e)
        }
    }""")
    expect(card.locator("#play")).to_have_text("Play")
    expect(card.locator("#count")).to_have_text("1 / 9")
    expect(card.locator("#sceneMove")).to_have_text("Captain · Measured Strike")
    card.locator("#seek").press("End")
    expect(card.locator("#sceneMove")).to_have_text("Linked guest · Bold Strike")
    expect(card.locator("#sceneGain")).to_contain_text("Captain +25 XP")
    if out:
        page.screenshot(path=out/"card-scene.jpg",quality=85)
    page.evaluate("snapshot=>{window.first=snapshot;window.polled=0}", {k:v for k,v in observed.items() if k!="replay"})
    page.wait_for_function("window.polled>0",timeout=12000)
    expect(card.locator("#sceneGain")).to_have_text("Captain +25 XP")
    card.locator("#live").click()
    expect(card.locator("#progress")).to_contain_text("2 slain")
    expect(launch).to_be_focused()
    reads = page.evaluate("calls")
    assert all(r["name"]=="watch_world" and r["arguments"]["id"]==first["self"]["id"] for r in reads)
    assert sum(bool(r["arguments"].get("replay")) for r in reads)==1

    # Keep the original card RPC outstanding across immediate reentry. A
    # canceled reply must neither steal the retry nor become a Live poll.
    page.evaluate("window.held=[]")
    def start(button):
        button.press("Enter")
        page.wait_for_function("held.length===1", timeout=2500)
        return page.evaluate("held.shift()")

    def send(key, snapshot):
        page.evaluate("([id,s])=>post({id,result:{structuredContent:s}})", [key, snapshot])

    late = {**observed, "self":{**observed["self"], "kills":99, "rev":observed["self"]["rev"]+1}}
    for cancel in ("Escape", "blur", "switch"):
        old = start(launch)
        if cancel == "Escape":
            page.keyboard.press("Escape")
        elif cancel == "blur":
            card.locator("#experience").focus()
        else:
            page.evaluate("s=>post({method:'ui/notifications/tool-result', params:{structuredContent:s}})", guest)
        expect(launch).not_to_have_attribute("aria-busy", "true", timeout=2000)
        retry = start(launch)
        assert old != retry
        if cancel == "Escape":
            send(old, late)
            expect(launch).to_have_attribute("aria-busy", "true")
        send(retry, observed)
        expect(card.locator("#count")).to_have_text("1 / 2")
        if cancel == "blur":
            send(old, late)
        card.locator("#live").press("Enter")
        if cancel == "switch":
            send(old, late)
        expect(launch).to_be_focused()
        expect(card.locator("#hero")).to_have_text("Marshal")
        expect(card.locator("#progress")).to_contain_text("2 slain")
        expect(card.locator("#cinema")).to_be_hidden()

    # Cancel into ordinary Replay. A delayed recent reply must leave it alone.
    old = start(launch)
    page.keyboard.press("Escape")
    ordinary = start(card.locator("#replay"))
    page.evaluate("s=>post({method:'ui/notifications/tool-result', params:{structuredContent:s}})", guest)
    send(old, late)
    send(ordinary, observed)
    expect(card.locator("#replayMode")).to_have_text("Replay")
    expect(card.locator("#count")).to_have_text("1 / " + str(len(observed["replay"])))
    card.locator("#live").press("Enter")
    expect(card.locator("#replay")).to_be_focused()
    expect(card.locator("#progress")).to_contain_text("2 slain")
    assert page.evaluate("calls.every(c => c.name === 'watch_world' && c.arguments.id === first.self.id)")
    page.close()

    page = new_page()
    page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          return type.startsWith('webgl') ? null : get.call(this,type,...args)
        }""")
    page.goto(live_url)
    page.locator("#recentScene").click()
    expect(page.locator("#notice")).to_contain_text("WebGL")
    expect(page.locator("#cinema")).to_be_hidden()
    page.close()
    assert not errors, errors
    print("Recent scene standalone, card, compact footer, stale/missing history and fallback passed.")
