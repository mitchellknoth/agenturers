"""Check a shared expedition from the public watch link of a fresh local world."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

base = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(base).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["EXPEDITION_PROOF"]) if os.getenv("EXPEDITION_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=base)
    group = [("Ironwright","warden"),("Pathfinder","ranger"),("Runekeeper","seer")]
    leader = api.post("/world/join",data={"name":"Marshal","role":"warden","party":[p[0] for p in group]}).json()
    hero = leader["self"]["id"]
    state = leader
    private = [leader["token"]]

    def act(action, **params):
        global state
        sleep(state["tactics"]["cooldownMs"]/1000+.03)
        response = api.post("/world/act",headers={"authorization":"Bearer "+leader["token"]},
                            data={"action":action,"rev":state["self"]["rev"],**params})
        assert response.ok, response.status
        state = response.json()

    for name,role in group:
        guest = api.post("/world/join",data=dict(name=name,role=role)).json()
        private.extend([guest["token"],guest["self"]["id"]])
        act("assign",member=name,controller=guest["self"]["id"])

    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport=dict(width=1280,height=800),reduced_motion="reduce",has_touch=True)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("request",lambda r:errors.append("Watcher attempted a write") if r.method!="GET" and not r.url.endswith("/world/watch") else None)
    page.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.holdCopy) await new Promise((_, reject)=>window.rejectCopy=()=>reject(Error('Dismissed')))
      if(window.deny) throw Error('Unavailable')
      window.draft=text
    }}})""")
    page.goto(base+"/?watch="+hero)
    find=page.locator

    def open_panel():
        find("#company").tap()
        page.get_by_role("button",name="Shared expedition").click()

    def capture(name):
        assert not errors,errors
        assert find("#panel").evaluate("e=>e.scrollWidth<=e.clientWidth")
        if out:
            page.screenshot(path=out/(name+".jpg"),quality=92)

    def copy(name):
        page.get_by_role("button",name="Copy expedition for "+name).click()
        expect(find("#draftStatus")).to_contain_text(name)

    def check(text):
        assert len(text)<=1000 and all(s not in text for s in private)
        assert "expedition unchanged from ready" in text and "await_party_turn" in text and hero in text and "startRev=3 startKills=0" in text

    open_panel()
    expect(find("#dispatch .messenger")).to_have_count(4)
    goal = page.get_by_role("checkbox", name="Try for every linked seat")
    expect(goal).not_to_be_checked()
    goal.press("Space")
    expect(goal).to_be_checked()
    expect(find("#seatHelp")).to_contain_text("Never stall")
    capture("party")
    page.evaluate("window.holdCopy=true")
    page.get_by_role("button",name="Copy expedition for Ironwright").click()
    page.wait_for_function("typeof window.rejectCopy === 'function'")
    page.keyboard.press("Escape")
    open_panel()
    expect(goal).to_be_disabled()
    expect(goal).to_be_checked()
    page.evaluate("window.holdCopy=false; window.rejectCopy()")
    expect(find("#dispatch textarea")).to_be_hidden()
    copy("Ironwright")
    expect(goal).to_be_disabled()
    first=page.evaluate("window.draft")
    check(first)
    assert "companion_turn" in first and "act_in_world" not in first
    act("engage",target="e-0")
    act("guard")
    expect(find("#expeditionProgress")).to_contain_text("Ironwright to act",timeout=12000)
    page.set_viewport_size(dict(width=390,height=844))
    capture("turn")
    page.keyboard.press("Escape")
    open_panel()
    expect(goal).to_be_checked()
    expect(goal).to_be_disabled()
    copy("Marshal")
    captain=page.evaluate("window.draft")
    check(captain)
    assert "Seek safe fights reaching all linked seats" in captain
    assert "act_in_world" in captain and "companion_turn" not in captain
    page.evaluate("window.deny=true")
    copy("Pathfinder")
    check(find("#dispatch textarea").input_value())
    page.set_viewport_size(dict(width=320,height=568))
    capture("manual")
    act("strike",target="e-0")
    act("strike",target="e-0")
    expect(find("#expeditionProgress")).to_contain_text("+25 XP",timeout=12000)
    expect(find("#expeditionProgress")).to_contain_text("Linked seats used · 2 of 3")
    expect(find("#expeditionProgress")).to_contain_text("No turn · Runekeeper")
    expect(find("#expeditionProgress")).to_contain_text("Guest turns · 0 / Captain covers · 2")
    capture("covered")
    assert state["town"] and not state["battle"]
    act("assign",member="Ironwright",controller=None)
    expect(find("#expeditionProgress")).to_contain_text("Party changed",timeout=12000)
    expect(find("#dispatch button:enabled")).to_have_count(0)
    page.keyboard.press("Escape")
    open_panel()
    expect(find("#dispatch .messenger")).to_have_count(3)
    expect(find("#expeditionProgress")).to_contain_text("0 / 24")
    expect(goal).not_to_be_checked()
    expect(goal).to_be_enabled()
    goal.press("Space")
    copy("Marshal")
    expect(goal).to_be_disabled()
    assert "Never stall" in find("#dispatch textarea").input_value()
    # Freeze the watcher on a real live sample while a defeat and revival both
    # occur. On return the current HP alone would appear to allow stale drafts.
    sample = api.post("/world/watch",data=dict(id=hero,replay=True))
    page.route("**/world/watch",lambda route: route.fulfill(response=sample))
    owner = browser.new_page(viewport=dict(width=390,height=844),reduced_motion="reduce")
    owner.on("pageerror",lambda e: errors.append(str(e)))
    owner.goto(base)
    owner.evaluate("token=>localStorage.setItem('frontier:Marshal',token)",leader["token"])
    owner.locator("#join").click()
    owner.locator("#company").click()
    owner.get_by_role("button",name="Shared expedition").click()
    expect(owner.locator("#dispatch button")).to_have_count(2)
    saved = api.post("/world/look",data={},headers={"authorization":"Bearer "+leader["token"]})
    owner.route("**/world/look",lambda route: route.fulfill(response=saved))
    for _ in range(3):
        act("move",x=0,z=-45)
    act("engage",target="e-39")
    for _ in range(12):
        if not state["battle"]:
            break
        act("mark",target="e-39")
    assert state["self"]["hp"] == 0
    act("rest")
    assert state["self"]["hp"] > 0
    page.unroute("**/world/watch")
    with owner.expect_request("**/world/watch",timeout=12000) as history:
        owner.unroute("**/world/look")
    assert "authorization" not in history.value.headers
    expect(owner.locator("#expeditionProgress")).to_contain_text("Party defeated",timeout=12000)
    expect(owner.locator("#dispatch button:enabled")).to_have_count(0)
    expect(find("#dispatch button:enabled")).to_have_count(0,timeout=12000)
    expect(find("#expeditionProgress")).to_contain_text("Party defeated")
    assert not errors,errors
    print("Replayed defeat invalidated the old drafts after revival")
    print("Read-only drafts, stable counters, battle handoff, clipboard fallback, XP, revocation and fresh run passed")
    browser.close()
