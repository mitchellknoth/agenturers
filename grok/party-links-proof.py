"""Run against a disposable local Worker with WORLD_URL. No Bot or clipboard access."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin = os.getenv("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(origin).hostname in ("127.0.0.1", "localhost")
out = os.getenv("LINK_CAPTURES")
with sync_playwright() as pw:
    api = pw.request.new_context(base_url=origin)
    members = [("Glasswing", "seer"), ("Pathfinder", "ranger"), ("Ironwright", "warden")]
    guests = [api.post("/world/join", data=dict(name=n, role=r, party=[])).json() for n,r in members]
    captain = api.post("/world/join", data=dict(name="Marshal", role="warden",
                       party=[n for n,r in members])).json()
    leader = captain["self"]["id"]
    links = [origin + "/?watch=" + g["self"]["id"] for g in guests]
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport=dict(width=320, height=568), reduced_motion="reduce")
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {value:{
        writeText:async text=>{
            if(window.delay) await new Promise((_,reject)=>{window.deny=()=>reject(Error())})
            if(window.block) throw Error()
            window.draft=text
        }
    }})""")
    unexpected = []
    page.on("pageerror", lambda e: unexpected.append(str(e)))
    page.on("request", lambda r: unexpected.append("unexpected request")
            if r.method != "GET" and not r.url.endswith("/world/watch") else None)
    page.goto(origin + "/?watch=" + leader)
    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def open_links(count):
        page.locator("#company").click()
        button("Assign Bot turns").click()
        button("Set up remaining Bot turns together").press("Enter")
        expect(fields).to_have_count(count)

    def capture(name):
        assert page.locator("#panel").evaluate("el=>el.scrollWidth<=el.clientWidth")
        if out:
            Path(out).mkdir(exist_ok=True, parents=True)
            page.screenshot(path=Path(out)/(name+".jpg"), quality=91)

    fields = page.locator(".party-link")
    review = button("Review party links")
    copy = button("Copy party setup for captain")
    open_links(3)
    for i, link in enumerate(links):
        fields.nth(i).fill(link)
    for invalid in [links[1], links[0]+"#fleet=PRIVATE", links[0]+"&token=PRIVATE"]:
        fields.first.fill(invalid)
        expect(review).to_be_disabled()
    fields.first.fill(links[1])
    fields.nth(1).fill(links[0])
    review.press("Enter")
    expect(page.locator("#draftStatus")).to_contain_text("alias and role")
    for i in range(2):
        fields.nth(i).fill(links[i])
    review.press("Enter")
    expect(page.locator(".link-review")).to_be_focused()
    assert not page.evaluate("!!window.draft")
    for item in [page.locator("#heading"), copy]:
        assert item.evaluate("""el => {
            const p=el.closest('dialog').getBoundingClientRect(), r=el.getBoundingClientRect()
            return r.top>=Math.max(p.top,0) && r.bottom<=Math.min(p.bottom,innerHeight)
        }""")
    capture("review-phone")
    page.keyboard.press("Tab")
    expect(button("Edit links")).to_be_focused()
    page.keyboard.press("Tab")
    expect(copy).to_be_focused()
    page.keyboard.press("Enter")
    page.wait_for_function("!!window.draft")
    draft = page.evaluate("window.draft")
    assert len(draft) <= 1000 and leader in draft and "Start rev=0." in draft
    assert all(g["self"]["id"] in draft for g in guests)
    assert all(g["token"] not in draft for g in [captain, *guests])
    page.evaluate("window.block=true")
    copy.click()
    manual = page.get_by_role("textbox", name="Copy draft manually")
    expect(manual).to_have_value(draft)
    # Lose connectivity on the watcher only. The independent captain can still act.
    page.context.set_offline(True)
    # Independently authorize just the first link, interrupting the original plan.
    result = api.post("/world/act", headers={"Authorization":"Bearer "+captain["token"]},
                      data=dict(action="assign", member=members[0][0], rev=0,
                                controller=guests[0]["self"]["id"]))
    assert result.ok and result.json()["self"]["rev"] == 1
    copy.click()
    expect(page.locator("#draftStatus")).to_contain_text("Could not check the captain")
    expect(page.locator("#dispatch textarea")).to_have_value("")
    expect(manual).to_be_hidden()
    page.context.set_offline(False)
    expect(page.locator("#draftStatus")).to_contain_text("Party changed", timeout=15000)
    expect(manual).to_be_hidden()
    expect(page.locator("#dispatch textarea")).to_have_value("")
    expect(copy).to_have_count(0)
    page.keyboard.press("Escape")
    page.set_viewport_size(dict(width=1280,height=800))
    open_links(2)
    for i in range(2):
        fields.nth(i).fill(links[i+1])
    review.click()
    expect(copy).to_be_visible()
    capture("resume")
    copy.click()
    expect(manual).to_be_focused()
    resumed = manual.input_value()
    assert "Start rev=1." in resumed and "linked seats are Glasswing." in resumed
    assert guests[0]["self"]["id"] not in resumed
    assert all(g["self"]["id"] in resumed for g in guests[1:])
    # The clipboard can fail after a competing Rest, before the next public
    # poll. Even with the identical lineup the reviewed revision is spent.
    page.evaluate("window.delay=true")
    copy.click()
    page.wait_for_function("!!window.deny")
    expect(page.locator("#dispatch textarea")).to_have_value("")
    expect(manual).to_be_hidden()
    page.context.set_offline(True)
    auth = {"Authorization": "Bearer " + captain["token"]}
    rested = api.post("/world/act", headers=auth, data=dict(action="rest", rev=1))
    assert rested.ok and rested.json()["self"]["rev"] == 2
    stale = api.post("/world/act", headers=auth,
                     data=dict(action="assign", member=members[1][0], rev=1,
                               controller=guests[1]["self"]["id"]))
    assert stale.status == 409
    page.evaluate("window.deny()")
    expect(page.locator("#draftStatus")).to_contain_text("Could not check the captain")
    expect(page.locator("#dispatch textarea")).to_have_value("")
    page.context.set_offline(False)
    expect(page.locator("#draftStatus")).to_contain_text("Party changed", timeout=15000)
    page.keyboard.press("Escape")
    open_links(2)
    for i in range(2):
        fields.nth(i).fill(links[i+1])
    review.click()
    page.evaluate("window.delay=false")
    copy.click()
    expect(manual).to_be_focused()
    assert "Start rev=2." in manual.input_value()
    assert guests[0]["self"]["id"] not in manual.input_value()
    # A later lineup change revokes the previous links and invalidates review.
    changed = api.post("/world/act", headers={"Authorization":"Bearer "+captain["token"]},
                       data=dict(action="party", rev=2, party=[n for n,r in reversed(members)]))
    assert changed.ok and changed.json()["self"]["rev"] == 3
    expect(page.locator("#draftStatus")).to_contain_text("Party changed", timeout=15000)
    expect(page.locator("#dispatch textarea")).to_have_value("")
    expect(page.locator("#close")).to_be_focused()
    assert not unexpected, unexpected
    print("Reviewed three links, interrupted after one, recovered two. No watcher writes.")
    browser.close()
