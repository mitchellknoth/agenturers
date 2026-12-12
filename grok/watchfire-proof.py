"""Watchfire decisions using the packaged game and a fresh loopback world."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(origin).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["WATCHFIRE_PROOF"]) if os.getenv("WATCHFIRE_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    api = pw.request.new_context(base_url=origin)

    def call(path, body, auth=None):
        r = api.post("/world/" + path, data=body, headers=auth or {})
        assert r.ok, (path, r.status)
        return r.json()

    def create(name):
        s = call("join", {"name": name, "role": "warden", "party": []})
        return {"authorization": "Bearer " + s["token"], "x-expected-hero": s["self"]["id"]}

    def act(auth, action, **params):
        s = call("look", {}, auth)
        sleep(s["tactics"]["cooldownMs"] / 1000 + .012)
        return call("act", {"rev": s["self"]["rev"], "action": action, **params}, auth)

    # Earn level 3 through a hunt, then restore the actual captain in the browser.
    cap, rival = create("Marshal"), create("Ironwright")
    for _ in range(3):
        act(cap, "move", x=0, z=-36)
    act(cap, "engage", target="e-39")
    for _ in range(7):
        s = act(cap, "strike", target="e-39")
    assert s["self"]["xp"] == 100 and s["battle"] is None
    for _ in range(3):
        act(cap, "move", x=0, z=0)
    for _ in range(6):
        act(cap, "rest")
    # Give the signal a named next seat.
    start = act(cap, "party", party=["Pathfinder"])
    assert start["town"] == "Cinderwatch"
    page = browser.new_page(viewport={"width": 1280, "height": 720}, has_touch=True)
    page.add_init_script("localStorage.setItem('frontier:Marshal','" + cap["authorization"].split()[1] + "')")
    errors, writes = [], []

    def listen(tab):
        tab.on("pageerror", lambda e: errors.append(str(e)))
        tab.on("request", lambda r: writes.append(r.post_data_json) if r.url.endswith("/world/act") else None)

    listen(page)
    find = page.locator
    page.goto(origin)
    find("#join").click()
    expect(find("#zone")).to_have_text("Cinderwatch")
    confirm = find("#wfConfirm")

    def shot(name, tab=page):
        tab.evaluate("document.fonts.ready")
        if tab.locator("#panel[open]").count():
            box = tab.locator("#panel")
            size = box.evaluate("el=>[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]")
            print(name, "overflow", size, flush=True)
            assert max(size) <= 1
            assert box.evaluate("""panel => {
                const b=panel.querySelector('#close').getBoundingClientRect()
                return Array.from(panel.querySelectorAll('.wf-pilot, .watchfire p, .wf-pair')).every(el=>{
                    const r=el.getBoundingClientRect()
                    return r.top >= b.bottom || r.right <= b.left
                })
            }"""), name + ' crosses the close control'
        if out:
            tab.screenshot(path=out / (name + ".jpg"), quality=92)

    def resize(w, h, motion="reduce"):
        page.emulate_media(reduced_motion=motion)
        page.set_viewport_size({"width": w, "height": h})
        page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")

    def open_fire():
        find("#company").press("Enter")
        find("#wfOpen").click()
        expect(confirm).to_be_visible()
        expect(find("#close")).to_be_focused()

    def commit(expected, tap=False):
        count = len(writes)
        expect(confirm).to_have_attribute("aria-disabled", "false")
        with page.expect_response("**/world/act") as result:
            if tap:
                confirm.tap()
            else:
                confirm.press("Enter")
        r = result.value
        assert r.ok and r.request.headers["x-expected-hero"] == cap["x-expected-hero"]
        assert len(writes) == count + 1 and writes[-1] == expected
        expect(find("#panel")).to_be_hidden()
        return r.json()

    open_fire()
    expect(confirm).to_have_attribute("aria-disabled", "true")
    confirm.press("Enter")
    find("[data-lesson=shelter]").press("Space")
    expect(confirm).to_have_text("Learn Shelter")
    shot("town")
    for w, h in [(320, 568), (390, 844), (568, 320)]:
        resize(w, h)
        shot(f"town-{w}")
    page.keyboard.press("Escape")
    assert not writes
    resize(390, 844)
    open_fire()
    find("[data-lesson=shelter]").tap()
    saved = commit({"watchfire": "shelter", "action": "train", "rev": start["self"]["rev"]}, True)
    expect(find("#notice")).to_contain_text("Shelter learned")
    open_fire()
    expect(find("[data-lesson=shelter]")).to_have_attribute("aria-disabled", "true")
    find("[data-lesson=flare]").press("Enter")
    resize(568, 320)
    shot("switch-568")
    resize(390, 844)
    shot("switch")
    changed = commit({"action": "train", "watchfire": "flare", "rev": saved["self"]["rev"]})
    assert changed["self"]["xp"] == 100 and changed["self"]["rev"] == start["self"]["rev"] + 2
    assert len(writes) == 2
    # A spectator can copy an unsent decision, with no read of the owner's lesson.
    watch = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    watch.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.draft=text}}})")
    listen(watch)
    watch.goto(origin + "/?watch=" + cap["x-expected-hero"])
    watch.locator("#company").click()
    expect(watch.locator("#wfOpen")).to_have_count(0)
    watch.locator("#wfDraft").click()
    watch.wait_for_function("window.draft")
    draft = watch.evaluate("window.draft")
    assert cap["x-expected-hero"] in draft and "untrained" in draft and "train" in draft
    assert cap["authorization"].split()[1] not in draft and len(draft) <= 1000
    watch.close()
    for auth in (cap, rival):
        for _ in range(4):
            act(auth, "move", x=-48, z=-4)
        act(auth, "engage", target="e-40")
    # The captain plays its own seat and one unlinked companion turn.
    act(cap, "strike", target="e-40")
    ready = act(cap, "strike", target="e-40")
    assert ready["battle"]["slot"] == 0 and ready["battle"]["turn"] == 3
    hint = find("#turn .shield-hint")
    expect(hint).to_have_text("Review Flare Guard", timeout=9000)
    shot("charge-390")
    hint.press("Enter")
    expect(confirm).to_have_text("Guard with Flare · −6 HP")
    shot("guard-390")
    # A rival takes the charge and brings it back without advancing the
    # reviewing hero's revision, changing the cost or damaging the target.
    for _ in range(3):
        act(rival, "guard")
    confirm.press("Enter")
    expect(find(".wf-status")).to_contain_text("changed")
    expect(confirm).to_have_attribute("aria-disabled", "true")
    confirm.press("Enter")
    assert len(writes) == 2
    assert call("look", {}, cap)["self"]["rev"] == ready["self"]["rev"]
    shot("changed")
    page.keyboard.press("Escape")
    page.reload()
    find("#join").click()
    expect(hint).to_have_text("Review Flare Guard")
    hint.click()
    for w, h in [(568, 320), (320, 568), (1280, 720)]:
        resize(w, h, "no-preference")
        shot(f"guard-{w}")
    seen = call("look", {}, cap)
    quote = next(e for e in seen["enemies"] if e["id"] == "e-40")["forecast"]["guardBasis"]
    signal = {**quote, "kind": "flare", "learnedRev": changed["self"]["rev"]}
    result = commit({"action": "guard", "rev": seen["self"]["rev"], "signal": signal})
    assert result["self"]["hp"] == seen["self"]["hp"] - 6
    assert result["battle"]["slot"] == 1
    expect(find("#readout")).to_contain_text("Flare")
    public = call("watch", {"id": cap["x-expected-hero"], "replay": True})
    assert public["replay"][-1]["signal"] == "flare" and "watchfire" not in public["tactics"]
    assert len(writes) == 3 and not errors, errors
    print("Learned, switched, copied a public draft, discarded stale Guard, confirmed Flare", flush=True)
    browser.close()
