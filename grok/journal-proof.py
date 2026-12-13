"""Real local game commands, one shared finish and a public spectator. Fresh world only."""
import os
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from recent_scene_proof import recent_scenes

base = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(base).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["JOURNAL_PROOF"]) if os.getenv("JOURNAL_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=base)
    def answer(name, /, **args):
        res = api.post("/mcp?world=v1", headers={"Accept": "application/json, text/event-stream"},
                       data={"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                             "params": {"name": name, "arguments": args}})
        assert res.ok
        data = res.json()["result"]
        assert not data.get("isError"), data["content"]
        return data

    def tool(name, /, **args):
        return answer(name, **args)["structuredContent"]

    def auth(hero):
        return {"token": hero["token"], "expectedHero": hero["self"]["id"]}

    group = {"Ironwright": "warden", "Pathfinder": "ranger", "Runekeeper": "seer"}
    captain = tool("enter_world", name="Marshal", role="warden", party=list(group))
    guests = {name: tool("enter_world", name=name, role=role) for name, role in group.items()}
    hero = captain["self"]["id"]
    state = captain
    live_url = base + "/?watch=" + hero
    assert answer("view_world", **auth(captain))["content"] == [{"type":"text","text":"Spectate "+live_url}]
    def act(action, guest=None, direct=False, **params):
        global state
        time.sleep(state["tactics"]["cooldownMs"]/1000 + .04)
        command = dict(action=action, rev=state["self"]["rev"], **params)
        if guest:
            state = tool("companion_turn", **auth(guests[guest]), captain=hero, **command)
        elif direct:
            response = api.post("/world/act?mcp=1", headers={"authorization": "Bearer " + captain["token"]}, data=command)
            assert response.ok
            state = response.json()
        else:
            state = tool("act_in_world", **auth(captain), brief=True, **command)

    for seat, guest in guests.items():
        act("assign", member=seat, controller=guest["self"]["id"])
    act("engage", target="e-0")
    act("strike", target="e-0", delivery="measured")
    act("guard", guest="Ironwright")
    act("mark", direct=True, target="e-0")
    act("strike", guest="Runekeeper", target="e-0", delivery="bold")
    assert state["self"]["xp"] == 25
    latest = answer("view_world", **auth(captain))
    view = latest["structuredContent"]
    assert not {"replay","scene","token"}.intersection(view)
    live, fight = latest["content"]
    assert live["text"] == "Spectate "+live_url
    pinned = fight["text"].split()[-1]
    assert pinned == live_url + "#scene=5-8"
    recorded = answer("watch_world", id=hero, replay=True)
    assert recorded["content"] == [live, fight]
    assert answer("watch_world", id=hero)["content"] == [live]
    assert answer("inspect_world", **auth(captain))["content"] == [live]
    act("move", x=-9, z=3)
    if not state["battle"]:
        act("engage", target="e-2")
    assert state["battle"]["target"] == "e-2"
    act("strike", target="e-2")
    # Another hunter finishes the same life after Marshal's last input.
    ally = tool("enter_world", name="Scout", role="ranger", party=[])
    tool("act_in_world", **auth(ally), rev=0, action="engage", target="e-2")
    time.sleep(.4)
    tool("act_in_world", **auth(ally), rev=1, action="strike", target="e-2")
    observed = tool("watch_world", id=hero, replay=True)
    assert (observed["self"]["level"], observed["self"]["xp"]) == (2, 50)
    assert observed["replay"][-1]["after"]["xp"] == 25
    n = len(observed["replay"])
    secrets = [captain["token"]] + [v for guest in guests.values() for v in auth(guest).values()]
    assert all(s not in str(observed["replay"]) for s in secrets)

    errors = []
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    recent_scenes(browser, live_url, api.get("/").text(), recorded["structuredContent"], observed,
                  tool("watch_world", id=guests["Ironwright"]["self"]["id"], replay=True), out)
    page = browser.new_page(viewport=dict(width=1280, height=720), has_touch=True, reduced_motion="reduce")
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda r: errors.append("Unexpected write") if r.method != "GET"
            and not r.url.endswith("/world/watch") else None)
    # Hold a single render cycle while resizing below. A ResizeObserver
    # may schedule drawing but must never clear the WebGL buffer on its own.
    page.add_init_script("""{
      // Never touch the operator's clipboard. Force late rejection as well as
      // denial, so a different selection or visit cannot inherit the fallback.
      Object.defineProperty(navigator, 'clipboard', {value: {
        writeText: async text => {
          window.linkCopies.push(text)
          if (window.holdCopy) return new Promise((yes,no) => window.denyCopy = () => no(Error('busy')))
          if (window.manualCopy) throw Error('denied')
        }
      }})
      window.linkCopies = []
      // Observe real WebGL draws, without changing their arguments or result.
      // Each cut must have a draw for its own overlay before the next frame.
      const gl = WebGL2RenderingContext.prototype
      for (const name of ['drawElements', 'drawArrays']) {
        const draw = gl[name]
        gl[name] = function(...args) {
          const result = draw.apply(this,args)
          if (this.canvas.id === 'view') window.lastPaint = document.getElementById('count').textContent
          return result
        }
      }
      const frame = requestAnimationFrame, deferred = []
      window.requestAnimationFrame = callback => frame(time => {
        if (window.holdFrame) deferred.push(callback)
        else callback(time)
      })
      window.releaseFrame = () => {
        window.holdFrame = false
        deferred.splice(0).forEach(callback=>frame(callback))
      }
    }""")
    page.goto(base + "/?watch=" + hero)
    find = page.locator
    journal, steps = find("#journal"), find("#journalSteps button")
    toggle = find("#openJournal")
    def capture(name):
        assert not errors, errors
        check = journal if journal.is_visible() else find("#cinema")
        overflow = check.evaluate("""el => [el,...el.querySelectorAll('button, p, strong, select')].filter(x=>
          x.scrollWidth>x.clientWidth+1 || (x===el && x.getBoundingClientRect().bottom>innerHeight+1))
          .map(x=>[x.id||x.tagName,x.scrollWidth,x.clientWidth,x.getBoundingClientRect().bottom])""")
        assert not overflow, (name,overflow)
        if out:
            page.screenshot(path=out/(name + ".jpg"), quality=93)

    find("#replay").press("Enter")
    expect(find("#count")).to_have_text("1 / " + str(n))
    find("#seek").press("End")
    toggle.press("Enter")
    expect(steps).to_have_count(n)
    expect(steps.last).to_be_focused()
    expect(find("#journalLevels")).to_contain_text("Lv 1 → 2 · 0 → 50 XP")
    expect(find("#journalSteps p")).to_have_text("Between turns · Captain +25 XP · Level 2")
    expect(find('[data-command="linked"]')).to_have_count(2)
    expect(steps.nth(4)).to_contain_text("Measured")
    expect(steps.nth(5)).to_contain_text("Ironwright")
    expect(steps.nth(6)).to_contain_text("Captain cover · Direct")
    expect(steps.nth(7)).to_contain_text("Captain +25 XP")
    expect(steps.nth(7)).to_contain_text("Bold")
    expect(steps.nth(6)).not_to_contain_text("Bold")
    expect(steps.nth(6)).not_to_contain_text("Measured")
    assert all(s not in journal.inner_text() for s in secrets)
    capture("shared")
    # The dramatization works on this recording. It never forwards a
    # command or changes the live captain. Reduced motion uses still poses.
    choose = find("#chooseScene")
    expect(find("#chooseScene option")).to_have_count(2)
    expect(choose.locator("option").first).to_contain_text("1–4 · Wraith")
    share, address = find("#copyScene"), find("#sceneAddress")
    expect(share).to_have_accessible_name("Copy link to this public scene")
    assert page.evaluate("linkCopies") == []
    # Revisions are stable even when a newer chapter is also available.
    newest = observed["replay"][-1]["after"]["rev"]
    recent = live_url + f"#scene={newest}-{newest}"
    choose.select_option(index=1)
    share.press("Enter")
    expect(share).to_contain_text("Copied")
    assert page.evaluate("linkCopies") == [recent]
    choose.select_option(index=0)
    expect(share).to_contain_text("Copy link")
    share.tap()
    expect(share).to_contain_text("Copied")
    expect(share).to_be_focused()
    assert page.evaluate("linkCopies") == [recent, pinned]
    capture("copied")
    # A late OS failure cannot take focus or offer the prior fight's URL.
    page.evaluate("window.holdCopy=true")
    share.tap()
    page.wait_for_function("typeof window.denyCopy==='function'")
    choose.select_option(index=1)
    choose.focus()
    page.evaluate("denyCopy()")
    expect(choose).to_be_focused()
    expect(address).to_be_hidden()
    page.evaluate("window.denyCopy=undefined")
    share.press("Enter")
    page.wait_for_function("typeof window.denyCopy==='function'")
    choose.focus()
    page.evaluate("denyCopy()")
    expect(find("#sceneLabel")).to_contain_text("Try again")
    expect(choose).to_be_focused()
    expect(address).to_be_hidden()
    page.evaluate("window.denyCopy=undefined")
    share.press("Space")
    page.wait_for_function("typeof window.denyCopy==='function'")
    find("#closeJournal").click()
    toggle.click()
    page.evaluate("denyCopy()")
    expect(address).to_be_hidden()
    expect(steps.last).to_be_focused()
    page.evaluate("window.denyCopy=undefined")
    share.press("Enter")
    page.wait_for_function("typeof window.denyCopy==='function'")
    steps.first.focus()
    page.evaluate("denyCopy()")
    expect(address).to_be_visible()
    expect(steps.first).to_be_focused()
    share.press("Enter")
    page.evaluate("window.holdCopy=false;window.manualCopy=true")
    choose.select_option(index=0)
    def link_controls():
        # Probe inside each rounded corner as well as the overall bounds.
        assert find('#journalScenes').evaluate("""el=>{
          const controls=[...el.querySelectorAll('button,input,select')].filter(e=>e.offsetWidth)
          const [play,copy]=controls.filter(e=>e.tagName==='BUTTON').map(e=>e.getBoundingClientRect())
          return Math.abs(play.top-copy.top)<1 && Math.abs(play.bottom-copy.bottom)<1 &&
            controls.length===3 && controls.every(e=>{
              const r=e.getBoundingClientRect()
              return r.height>=44 && r.width>=44 && [r.left+9,r.right-9].every(x=>
                [r.top+9,r.bottom-9].every(y=>e.contains(document.elementFromPoint(x,y))))
            })
        }"""), (w,h)
    for w,h in [(320,568),(568,280),(390,844),(450,330),(451,330),(540,320),(1280,720)]:
        page.set_viewport_size(dict(width=w,height=h))
        link_controls()
        capture("link-"+str(w))
        share.press("Enter")
        expect(address).to_be_focused()
        expect(address).to_have_value(pinned)
        assert address.evaluate("el=>el.readOnly && el.selectionStart===0 && el.selectionEnd===el.value.length")
        link_controls()
        capture("manual-link-"+str(w))
        share.press("Enter")
        expect(choose).to_be_focused()
        expect(address).to_be_hidden()
        expect(address).to_have_value("")
    assert set(page.evaluate("linkCopies")) == {recent,pinned}
    print("Two public clips, copied and manual links, selection change and reopened journal passed")
    find("#playScene").press("Enter")
    expect(find("#play")).to_be_focused()
    expect(find("#count")).to_have_text("1 / 9")
    expect(find("#replayMode")).to_have_text("Scene")
    def step():
        assert page.evaluate("""() => {
            document.getElementById('advance').click()
            return window.lastPaint === document.getElementById('count').textContent
        }"""), "new caption before the matching WebGL frame"
    def check_credit(move, gain=""):
        expect(find("#sceneMove")).to_have_text(move)
        expect(find("#sceneGain")).to_have_text(gain)
        spoken = find("#seek").get_attribute("aria-valuetext")
        assert "Scripted dialogue" in spoken and move in spoken and gain in spoken
        assert ("XP" in spoken) == bool(gain) and "Level" not in spoken
        assert find("#sceneContext").evaluate("""el => {
            const r = el.getBoundingClientRect()
            return el.closest('[role=status]') && r.height > 0 && el.scrollWidth <= el.clientWidth &&
              r.bottom <= document.getElementById('transport').getBoundingClientRect().top
        }""")
    credits = ["Captain · Measured Strike", "Linked guest · Guard",
               "Captain cover · Mark", "Linked guest · Bold Strike"]
    for i, name in enumerate(["Marshal","Ironwright","Pathfinder","Runekeeper"]):
        check_credit(credits[i])
        expect(find("#subject")).to_have_text("Scripted dialogue")
        expect(find("#decision")).to_have_text(name)
        expect(find("#view")).to_be_visible()
        expect(find("#status")).to_be_hidden()
        expect(find("#play")).to_have_text("Play")
        style = ["Measured", None, None, "Bold"][i]
        if style:
            expect(find("#sceneSlate")).to_contain_text("Scripted · " + style)
            expect(find("#caption")).to_have_text("Wait for my hand." if i == 0 else "In ink and thunder!")
            assert style in find("#seek").get_attribute("aria-valuetext")
            for w,h in [(320,568),(568,280),(390,844),(1280,720)]:
                page.set_viewport_size(dict(width=w,height=h))
                page.wait_for_function("view.width===innerWidth && view.height===innerHeight")
                assert find("#sceneSlate").evaluate("""slate=>{
                    const s=slate.getBoundingClientRect(), b=document.getElementById("leaveScene").getBoundingClientRect()
                    const short=innerHeight<=440 && innerWidth>innerHeight
                    const text=document.createRange()
                    text.selectNodeContents(slate)
                    return s.x>=0 && s.right<=b.left && s.bottom<=innerHeight &&
                      (!short || Array.from(text.getClientRects()).every(r=>r.right<=innerWidth*.22 && r.bottom<=s.bottom))
                }"""), (w,h,style)
                if w==320:
                    capture("reading-"+style)
        else:
            expect(find("#sceneSlate")).to_contain_text("Scripted dialogue")
        capture("line-" + name)
        step()
        expect(find("#sceneContext")).to_be_hidden()
        expect(find("#caption")).to_contain_text("Turn " + str(i+1) + " · " + name)
        expect(find("#hero")).to_be_visible()
        expect(find("#hero")).to_have_text("Marshal")
        step()
    expect(find("#count")).to_have_text("9 / 9")
    expect(find("#caption")).to_have_text("It’s quiet again.")
    check_credit(credits[-1], "Captain +25 XP")
    capture("line-relief")
    page.evaluate("holdFrame=true")
    before = find("#view").evaluate("el=>[el.width,el.height]")
    page.set_viewport_size(dict(width=568,height=280))
    # Let layout and its observer finish on the real browser frame queue.
    page.evaluate("""() => new Promise(resolve => {
      const observer = new ResizeObserver(() => {
        observer.disconnect()
        setTimeout(resolve,0)
      })
      observer.observe(document.getElementById('view'))
    })""")
    assert find("#view").evaluate("el=>[el.width,el.height]")==before, "cleared outside draw"
    page.evaluate("releaseFrame()")
    for w,h in [(390,844),(320,568),(559,320),(568,280)]:
        page.set_viewport_size(dict(width=w,height=h))
        expect(find("#advance")).to_be_disabled()
        page.wait_for_function("view.width===innerWidth && view.height===innerHeight")
        check_credit(credits[-1], "Captain +25 XP")
        capture("line-relief-" + str(w))
    page.keyboard.press("Escape")
    expect(find("#caption")).to_contain_text("Captain +25 XP")
    expect(find("#count")).to_have_text("8 / " + str(n))
    expect(toggle).to_be_focused()
    page.set_viewport_size(dict(width=1280, height=720))
    toggle.press("Enter")
    expect(steps.nth(7)).to_be_focused()
    # Freeze history while the underlying captain performs a new command.
    act("attune", sigil="stone")
    page.wait_for_event("response", predicate=lambda r:r.url.endswith("/world/watch"), timeout=15000)
    expect(steps).to_have_count(n)
    steps.nth(5).press("Enter")
    expect(toggle).to_be_focused()
    expect(find("#decision")).to_have_text("Linked guest · MCP")
    expect(find("#hero")).to_have_text("Marshal")
    expect(find("#caption")).to_contain_text("Ironwright")
    expect(find("#caption")).to_contain_text("Guard")
    capture("guest")
    for w, h in [(1280,720), (390,844), (320,568), (559,320), (568,280), (680,320)]:
        page.set_viewport_size(dict(width=w, height=h))
        toggle.tap()
        expect(steps.nth(5)).to_be_focused()
        assert steps.evaluate_all("""rows => rows.every(row => {
            const [n, portrait, text] = [...row.children].map(x => x.getBoundingClientRect())
            return n.right <= portrait.left && portrait.right <= text.left
        })""")
        capture(f"journal-{w}")
        page.keyboard.down("Escape")
        expect(journal).to_be_hidden()
        page.keyboard.down("Escape")  # a held key may not escape Replay too
        page.keyboard.up("Escape")
        expect(toggle).to_be_focused()
        expect(find("#count")).to_have_text("6 / " + str(n))
        find("#advance").tap()
        expect(find("#decision")).to_have_text("Captain cover · Direct")
        expect(find("#hero")).to_have_text("Marshal")
        expect(find("#caption")).to_contain_text("Pathfinder")
        assert find("#hero").evaluate("""el=>el.getBoundingClientRect().top>=0 && scrollY===0"""), (w,h)
        capture(f"cover-{w}")
        find("#back").tap()
    page.keyboard.press("Escape")
    expect(find("#sigilName")).to_have_text("Stone", timeout=12000)
    expect(find("#level")).to_have_text("2")
    page.set_viewport_size(dict(width=1280, height=720))
    page.emulate_media(reduced_motion="no-preference")
    find("#replay").tap()
    expect(find("#play")).to_have_text("Pause")
    toggle.tap()
    expect(find("#play")).to_have_text("Play")
    # Pathfinder's covered Mark must land before the counter. Observe the
    # actual rendered impact labels together with the captain's HP.
    page.evaluate("""() => {
      window.contacts = []
      function read(){
        const hit = [...document.querySelectorAll('#labels b')].at(-1)
        if (hit) contacts.push([hit.textContent, document.querySelector('#health').textContent])
        if (contacts.at(-1)?.[0] !== '−4') requestAnimationFrame(read)
      }
      requestAnimationFrame(read)
    }""")
    steps.nth(6).tap()
    page.wait_for_function("contacts.at(-1)?.[0] === '−4'", timeout=18000)
    contacts = page.evaluate("contacts")
    assert contacts[0] == ["−3", "85 / 90 HP"] and contacts[-1] == ["−4", "81 / 90 HP"], contacts
    assert all(hp == "85 / 90 HP" for hit,hp in contacts if hit == "−3")
    capture("counter")
    toggle.tap()
    steps.nth(7).tap()
    expect(find("#decision")).to_have_text("Linked guest · MCP")
    expect(find("#caption")).to_contain_text("Captain +25 XP",timeout=15000)
    expect(find("#count")).to_have_text("8 / " + str(n+1))
    expect(find("#hero")).to_have_text("Marshal")
    expect(find("#caption")).to_contain_text("Runekeeper")
    capture("finisher")
    toggle.tap()
    find("#playScene").tap()
    expect(find("#play")).to_have_text("Pause")
    find("#play").tap()
    expect(find("#play")).to_have_text("Play")
    expect(find("#decision")).to_have_text("Marshal")
    page.set_viewport_size(dict(width=390, height=844))
    page.wait_for_event("response", predicate=lambda r:r.url.endswith("/world/watch"), timeout=15000)
    expect(find("#count")).to_have_text("1 / 9")
    # One held Enter starts autoplay once. Releasing Next across the
    # first cut must leave us on the actual action, with no skipped shot.
    play = find("#play")
    play.focus()
    page.keyboard.down("Enter")
    page.keyboard.down("Enter")
    page.keyboard.up("Enter")
    expect(play).to_have_text("Pause")
    find("#advance").focus()
    page.keyboard.down("Space")
    expect(find("#caption")).to_contain_text("Turn 1 · Marshal", timeout=30000)
    page.keyboard.up("Space")
    expect(find("#count")).to_have_text("2 / 9")
    expect(play).to_have_text("Play")
    find("#seek").press("End")
    expect(find("#count")).to_have_text("9 / 9")
    expect(find("#decision")).to_have_text("Runekeeper")
    play.press("Enter")
    expect(play).to_have_text("Pause")
    page.keyboard.down("Space")
    expect(play).to_have_text("Again", timeout=24000)
    page.keyboard.up("Space")
    expect(play).to_have_text("Again")
    expect(find("#count")).to_have_text("9 / 9")
    expect(find("#caption")).to_have_text("It’s quiet again.")
    check_credit(credits[-1], "Captain +25 XP")
    capture("held-pause")
    # An intentional second activation still restarts the same chapter.
    play.tap()
    expect(find("#count")).to_have_text("1 / 9")
    expect(play).to_have_text("Pause")
    check_credit(credits[0])
    find("#seek").press("End")
    find("#leaveScene").tap()
    expect(find("#replayMode")).to_have_text("Replay")
    expect(find("#count")).to_have_text("8 / " + str(n+1))
    find("#live").tap()
    expect(find("#hero")).to_have_text("Marshal")
    # Reopen the original four turns after more play, including a different
    # foe and a level gained through a shared kill. Changing the fragment
    # keeps the live document, so a poll can arrive before the scene request.
    # Only the scene asks for history. A later poll cannot replace it.
    reads = []
    page.on("request", lambda r: reads.append((r.post_data_json, r.headers.get("authorization")))
            if r.url.endswith("/world/watch") else None)
    page.emulate_media(reduced_motion="reduce")
    page.goto(pinned)
    expect(find("#replayMode")).to_have_text("Scene")
    expect(find("#count")).to_have_text("1 / 9")
    expect(find("#caption")).to_have_text("Wait for my hand.")
    expect(find("#play")).to_have_text("Play")
    expect(find("#play")).to_be_focused()
    page.wait_for_event("response", predicate=lambda r:r.url.endswith("/world/watch"),timeout=15000)
    history_read = ({"id":hero,"replay":True},None)
    live_read = ({"id":hero},None)
    assert reads.count(history_read) == 1
    assert all(r in (history_read, live_read) for r in reads)
    assert reads[-1] == live_read
    expect(find("#count")).to_have_text("1 / 9")
    check_credit(credits[0])
    capture("linked-phone")
    find("#seek").press("End")
    expect(find("#count")).to_have_text("9 / 9")
    expect(find("#decision")).to_have_text("Runekeeper")
    find("#leaveScene").click()
    expect(find("#count")).to_have_text("8 / " + str(n+1))
    find("#live").click()
    expect(find("#level")).to_have_text("2")
    expect(find("#replay")).to_be_focused()

    page.set_viewport_size(dict(width=1280, height=720))
    page.emulate_media(reduced_motion="no-preference")
    page.goto("about:blank")
    page.goto(pinned)
    expect(find("#replayMode")).to_have_text("Scene")
    expect(find("#play")).to_have_text("Pause")
    find("#play").click()
    capture("linked-desktop")
    find("#live").click()
    page.goto("about:blank")
    page.goto(live_url+"#scene=1-4")
    expect(find("#notice")).to_contain_text("no longer")
    expect(find("#cinema")).to_be_hidden()
    expect(find("#replay")).to_be_visible()
    page.goto("about:blank")
    reads.clear()
    page.goto(live_url+"#scene=1-99")
    expect(find("#replay")).to_be_visible()
    expect(find("#cinema")).to_be_hidden()
    assert all(r==({"id":hero},None) for r in reads)
    # A different chapter arrives while the first read is still on the wire.
    # Resolve against its original public payload without a second replay read.
    page.goto("about:blank")
    page.emulate_media(reduced_motion="reduce")
    pending = []
    def hold(route):
        pending.append(route)
    page.route("**/world/watch", hold, times=1)
    with page.expect_request(lambda r:r.url.endswith("/world/watch")):
        page.goto(pinned)
    for _ in range(100):
        if pending:
            break
        page.wait_for_timeout(20)
    assert len(pending)==1
    page.goto(live_url+"#scene=6-8")
    pending[0].continue_()
    expect(find("#replayMode")).to_have_text("Scene")
    expect(find("#count")).to_have_text("1 / 7")
    expect(find("#decision")).to_have_text("Ironwright")
    # Browser Back changes only the fragment and reopens Marshal's first
    # revision. An empty fragment goes live in the same document. Navigating
    # to a URL with no fragment instead creates a new page in Chromium.
    page.go_back()
    expect(find("#count")).to_have_text("1 / 9")
    expect(find("#caption")).to_have_text("Wait for my hand.")
    page.goto(live_url+"#")
    expect(find("#cinema")).to_be_hidden()
    expect(find("#replay")).to_be_focused()
    with page.expect_request(lambda r:r.is_navigation_request() and r.url==live_url):
        page.goto(live_url)
    expect(find("#replay")).to_be_visible()
    expect(find("#cinema")).to_be_hidden()
    assert not errors, errors
    browser.close()
    print("Two linked guest turns, one direct cover, one shared finish, frozen history and live return passed.")
