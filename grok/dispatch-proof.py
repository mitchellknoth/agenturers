"""Run with WORLD_URL pointing at a fresh local Worker. Never opens Grok."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
out = Path(os.environ["DISPATCH_PROOF"]) if os.getenv("DISPATCH_PROOF") else None
if out:
    out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    errors = []

    def open_page(path="", w=1280, h=720):
        page = browser.new_page(viewport=dict(width=w, height=h), reduced_motion="reduce")
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.draft=t}}})")
        page.goto(url+path)
        return page

    def capture(page, name):
        assert not errors, errors
        assert page.locator("#panel").evaluate("el=>el.scrollWidth<=el.clientWidth")
        if out:
            page.screenshot(path=out/(name+".jpg"),quality=92)

    def click(page, name):
        page.get_by_role("button",name=name,exact=True).click()

    owner = open_page()
    find = owner.locator
    find("#launch").click()
    click(owner, "Set up Bot turns")
    rows = find(".messenger")
    expect(rows).to_have_count(4)
    setup_writes = []
    def note_write(req):
        if req.url.endswith(("/act", "/join")):
            setup_writes.append(req.url)
    owner.on("request", note_write)
    for i, name in enumerate(("Marshal", "Ironwright", "Pathfinder", "Runekeeper")):
        control = rows.nth(i).get_by_role("button", name="Copy draft for " + name, exact=True)
        control.click()
        expect(control).to_have_text("Copied")
        expect(find("#draftStatus")).to_contain_text(name)
        draft = owner.evaluate("window.draft")
        assert len(draft) <= 1000 and draft.count("enter_world") == 1
        assert f'enter_world once name="{name}"' in draft
        assert ('party=[]' if i else 'party=["Ironwright","Pathfinder","Runekeeper"]') in draft
        assert draft.index("Save token + public self.id") < draft.index("expectedHero=saved ID") < draft.index("inspect_world")
        assert "Check ID/name/role" in draft and "Stop without moving or fighting" in draft
    owner.remove_listener("request", note_write)
    assert not setup_writes, setup_writes
    capture(owner, "gather")
    owner.set_viewport_size({"width": 390, "height": 844})
    capture(owner, "gather-phone")
    owner.set_viewport_size({"width": 1280, "height": 720})
    owner.keyboard.press("Escape")
    with owner.expect_response("**/world/join") as response:
        find("#join").click()
    captain = response.value.json()
    hero = captain["self"]["id"]
    guest = owner.request.post(url+"/world/join", data=dict(name="Ironwright", role="warden")).json()
    link = url + "/?watch=" + guest["self"]["id"]
    viewer = open_page("/?watch="+hero,390,844)
    mutations = []
    viewer.on("request",lambda req: mutations.append(req.url) if req.url.endswith(("/act","/join")) else None)
    view = viewer.locator
    view("#company").click()
    click(viewer,"Assign Bot turns")
    view("#watchId").fill("a"*64)
    expect(view("#dispatch .gold")).to_be_disabled()
    view("#watchId").fill(link+"#fleet=private")
    expect(view("#dispatch .gold")).to_be_disabled()
    view("#watchId").fill(link)
    click(viewer,"Copy assignment for captain")
    draft = viewer.evaluate("window.draft")
    assert hero in draft and guest["self"]["id"] in draft and 'member="Ironwright"' in draft
    assert guest["token"] not in draft and captain["token"] not in draft
    print("Four separate drafts and spectator-safe assignment passed")

    def recovery_after_assignment(saved):
        """The frozen owner sees a real post-write cooldown before the next inspection."""
        remaining = saved["tactics"]["cooldownMs"]
        assert 0 < remaining < 1000
        for opening in [False, True]:
            context = browser.new_context(storage_state=owner.context.storage_state(),
                                          viewport=dict(width=390, height=844), reduced_motion="reduce")
            try:
                page = context.new_page()
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.clock.install(time="2025-01-01T00:00:00Z")
                page.clock.pause_at("2025-01-01T00:01:00Z")
                looks, writes = [], []
                # Also exercise the level-four controls with the same recovering party.
                frame = dict(saved, self={**saved["self"], "level": 4, "xp": 150}) if opening else saved

                def inspect(route):
                    looks.append(route.request)
                    if len(looks) == 1:
                        route.fulfill(json=frame)
                    else:
                        route.fulfill(json={**frame, "tactics": {**frame["tactics"], "cooldownMs": 0}})

                def commit(route):
                    writes.append(route.request)
                    body = route.request.post_data_json
                    route.fulfill(json={**frame, "self": {**frame["self"], "rev": body["rev"] + 1},
                                        "battle": {"slot": 2, "target": body["target"], "turn": 1}})

                page.route("**/world/look", inspect)
                page.route("**/world/act", commit)
                page.goto(url)
                loc = page.locator
                tap = "b => b.click()"
                assert loc("#join").inner_text() == "Resume"
                loc("#join").evaluate(tap)
                expect(loc("#hero")).to_have_text(saved["self"]["name"])
                loc("#company").evaluate(tap)
                loc('#copy button:has-text("Assign Bot turns")').evaluate(tap)
                if opening:
                    # A queued close from the first dialog must not clear the next one.
                    page.evaluate("""() => {
                      const panel=document.querySelector('#panel')
                      panel.addEventListener('close', () => {
                        window.replaced = panel.open && !!panel.querySelector('.point-guide')
                      }, {once:true})
                      document.querySelector('#close').click()
                      document.querySelector('#company').click()
                      Array.from(document.querySelectorAll('#copy button'))
                        .find(b => b.textContent.includes('Who opens?')).click()
                    }""")
                    actions = loc("#copy button")
                    assert actions.count() == 4
                else:
                    loc("#watchId").fill(link)
                    actions = loc("#dispatch section button")
                    assert actions.count() == 2
                assert all(b.is_disabled() for b in actions.all()), "early party action"
                if out:
                    page.screenshot(path=out/("open-lock.jpg" if opening else "assign-lock.jpg"), quality=90)
                page.clock.fast_forward(remaining - 1)
                for b in actions.all():
                    assert b.is_disabled()
                    b.evaluate(tap)
                page.clock.fast_forward(1000)
                assert len(looks) == 1 and not writes and not errors
                assert all(b.is_enabled() for b in actions.all()), "a stale close locked the new dialog"
                if opening:
                    assert page.evaluate("window.replaced")
                    actions.nth(2).evaluate("b => { b.click(); b.click() }")
                    expect(loc("#turn")).to_contain_text("Pathfinder")
                    assert len(looks) == 2 and len(writes) == 1 and not errors
                    for req in [looks[-1], writes[0]]:
                        assert req.headers["x-expected-hero"] == saved["self"]["id"]
                    assert writes[0].post_data_json == dict(action="engage", rev=saved["self"]["rev"],
                                                            target="e-0", opener="Pathfinder")
                else:
                    assert loc("#watchId").input_value() == link
                    loc("#watchId").fill("")
                    assert actions.first.is_disabled() and actions.last.is_enabled()
            finally:
                context.close()
        print("Grant, revoke and first-turn choices recover before the next poll")

    def act(selector):
        with owner.expect_response("**/world/act") as reply:
            find(selector).click()
        assert reply.value.ok, reply.value.status
        return reply.value.json()

    find("#company").click()
    click(owner,"Assign Bot turns")
    find("#watchId").fill(link)
    saved = act("#dispatch .gold")
    assert saved["tactics"]["controllers"]["Ironwright"] == guest["self"]["id"]
    recovery_after_assignment(saved)
    expect(view("#company .assigned")).to_have_count(1,timeout=10000)
    view("#company").click()
    click(viewer,"Assign Bot turns")
    capture(viewer,"assign")
    click(viewer,"Copy removal for captain")
    assert "controller=null" in viewer.evaluate("window.draft")
    act("#engage")
    active=act('[data-act="guard"]')
    expect(view("#turn")).to_contain_text("Bot turn",timeout=10000)
    view("#company").click()
    expect(view("#copy")).not_to_contain_text("Copy next quest")
    capture(viewer,"handoff")
    click(viewer,"Copy turn for Ironwright")
    order=viewer.evaluate("window.draft")
    assert hero in order and "rev="+str(active["self"]["rev"]) in order
    assert "companion_turn" in order and guest["self"]["id"] not in order
    view("#company").click()
    assert act('[data-act="guard"]')["battle"]["turn"] == 3
    expect(view("#panel")).not_to_be_visible(timeout=10000)
    act("#flee")
    find("#company").click()
    click(owner,"Assign Bot turns")
    assert act("#dispatch button:has-text('Return to captain')")["tactics"]["controllers"] == {}
    expect(find("#company .assigned")).to_have_count(0)
    assert not mutations and not errors,(mutations,errors)
    print("Assignment, watch-only draft, captain override, stale handoff dismissal and removal passed")
    browser.close()
