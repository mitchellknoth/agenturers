"""Open the three stories with an owner, then interrupt a spectator on a real poll."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.getenv("WORLD_URL", "http://127.0.0.1:4173")
if urlsplit(origin).hostname not in ("localhost", "127.0.0.1"):
    raise ValueError("Use a new loopback world")
out = Path(os.environ["TOWN_STORY_PROOF"]) if os.getenv("TOWN_STORY_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

towns = [
    ("Cinderwatch", "On Three", "Ironwright", "Marshal", 0, 0),
    ("Wayfarer's Rest", "The Long Way", "Goldveil", "Pathfinder", -40, -32),
    ("Dawnpost", "The First Verse", "Herald", "Watchtower", 40, 32),
]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    api = pw.request.new_context(base_url=origin)
    errors, writes = [], []

    def screen(*, token=None, width=1280, height=720, motion="no-preference"):
        state = None
        if token:
            state = {"cookies": [], "origins": [{"origin": origin, "localStorage": [
                {"name": "frontier:Marshal", "value": token}
            ]}]}
        p = browser.new_page(storage_state=state, has_touch=True, is_mobile=True, reduced_motion=motion,
                             viewport={"width": width, "height": height})
        p.set_default_timeout(10000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda c: errors.append(c.text[:500]) if c.type == "error"
             or "3D unavailable" in c.text else None)
        p.on("request", lambda r: writes.append(urlsplit(r.url).path) if
             r.method != "GET" and urlsplit(r.url).path not in ("/world/look", "/world/watch") else None)
        return p

    def capture(p, name):
        p.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        assert not errors and not writes, (errors, writes)
        if out:
            p.screenshot(path=out / (name + ".jpg"), quality=94)

    def command(s, headers, action, **params):
        sleep(s["tactics"]["cooldownMs"]/1000 + .02)
        response = api.post("/world/act", headers=headers,
                            data=dict(rev=s["self"]["rev"], action=action, **params))
        assert response.ok, response.status
        return response.json()

    def dismiss_twice(p, button, interrupt=None):
        # A second tap on the same spot would hit the road or the map.
        # Observe both physical events so a long render stall can't mask a failure.
        p.evaluate("""() => {
            window.taps = []
            function record(e) {
              window.taps.push(e.timeStamp)
              if (window.taps.length === 2) window.removeEventListener('pointerdown', record, true)
            }
            window.addEventListener('pointerdown', record, true)
        }""")
        b = p.locator(button).bounding_box()
        center = (int(b["x"] + b["width"]/2), int(b["y"] + b["height"]/2))
        p.touchscreen.tap(*center)
        if interrupt:
            expect(p.locator("#lineNumber")).to_have_text("2 / 4")
            interrupt()
            expect(p.locator("#story")).not_to_be_visible()
        else:
            p.wait_for_timeout(80)
        p.touchscreen.tap(*center)
        a, b = p.evaluate("window.taps")
        assert 0 <= b - a < 450, (button, b - a)
        p.wait_for_timeout(500)
        expect(p.locator("#story")).not_to_be_visible()
        expect(p.locator("#panel")).not_to_be_visible()
        assert not writes, (button, writes)
        expect(p.locator("#company")).to_be_focused()

    # Hold one ordinary poll behind the first tap. Change the captain
    # from a second client, or truncate the poll response during a line.
    state = api.post("/world/join", data=dict(name="Marshal", role="warden", party=["Glasswing"])).json()
    token = state.pop("token")
    auth = {"authorization": "Bearer " + token}
    page = screen(token=token, width=390, height=844, motion="reduce")
    page.goto(origin)
    page.locator("#join").tap()
    for changed in (True, False):
        page.locator("#company").tap()
        page.locator("#townStory").tap()
        held = []
        with page.expect_request("**/world/look"):
            page.route("**/world/look", lambda r: held.append(r), times=1)
        page.wait_for_timeout(30)
        assert len(held) == 1
        if changed:
            state = command(state, auth, "rest")
        interrupt = held[0].continue_ if changed else lambda: held[0].fulfill(body="{", content_type="application/json")
        dismiss_twice(page, "#nextLine", interrupt)
        if not changed:
            expect(page.locator("#notice")).to_contain_text("Reconnecting")
        live = api.post("/world/look", data={}, headers=auth).json()
        assert state["self"] == live["self"]
    page.close()
    print("Interrupted taps protected on captain change and truncated poll", flush=True)

    for row, (town, title, first, second, x, z) in enumerate(towns):
        state = api.post("/world/join", data=dict(name="Marshal", role="warden")).json()
        token = state.pop("token")
        auth = {"authorization": "Bearer " + token}
        # Move before forming a party so an intervening encounter cannot change this fixture.
        if row:
            for _ in range(5):
                state = command(state, auth, "move", x=x, z=z)
        state = command(state, auth, "party", party=["Glasswing"])
        assert state["town"] == town
        page = screen(token=token, width=[1280, 390, 568][row], height=[720, 844, 320][row])
        find, keys = page.locator, page.keyboard
        page.goto(origin)
        find("#join").tap()
        expect(find("#zone")).to_have_text(town)
        find("#company").tap()
        expect(find("#townStory")).to_contain_text(title)
        if not row:
            find("[data-pilot=Glasswing]").tap()
            find("#townStory").tap()
            expect(find("#story")).to_be_hidden()
            expect(find("#order")).to_contain_text("Confirm")
            find("[data-pilot=Glasswing]").tap()
            expect(find("#saveParty")).to_have_attribute("data-dirty", "false")
        capture(page, f"{row}-entry")
        find("#townStory").tap()
        expect(find("#nextLine")).to_be_focused()
        expect(find("#sceneName")).to_have_text(title)
        expect(find("#notice")).not_to_be_visible()
        assert find("#game").evaluate("el => el.inert")
        for i, speaker in enumerate([first, second, first, second]):
            expect(find("#speaker")).to_have_text(speaker)
            expect(find("#lineNumber")).to_have_text(f"{i+1} / 4")
            capture(page, f"{row}-{i}")
            if i == 0:
                keys.press("m")
                keys.press("1")
                keys.press("w")
                expect(find("#panel")).not_to_be_visible()
                find("#repeatLine").tap()
                expect(find("#lineNumber")).to_have_text("1 / 4")
                find("#nextLine").focus()
            keys.press("Enter")
        expect(find("#company")).to_be_focused()
        assert not find("#game").evaluate("el => el.inert")
        expect(find("#story")).not_to_be_visible()
        find("#company").tap()
        find("#townStory").tap()
        keys.down("w")
        try:
            keys.press("Escape")
            keys.down("w")
            page.wait_for_timeout(530)
        finally:
            keys.up("w")
        expect(find("#company")).to_be_focused()
        assert not writes, writes
        if row == 1:
            find("#company").tap()
            find("#townStory").tap()
            for _ in range(3):
                keys.press("Enter")
            dismiss_twice(page, "#nextLine")
            find("#company").tap()
            find("#townStory").tap()
            dismiss_twice(page, "#endScene")
            find("#company").tap()
            find("#townStory").tap()
            for w, h in [(559, 320), (540, 360), (390, 844)]:
                page.set_viewport_size(dict(width=w, height=h))
                for selector in ["#nextLine", "#endScene", "#repeatLine", "#words"]:
                    box = find(selector).bounding_box()
                    assert box["y"] >= 0 and box["y"] + box["height"] <= h, (selector, box, h)
                capture(page, f"rotate-{w}")
            keys.press("Escape")
            expect(find("#company")).to_be_focused()
        live = api.post("/world/look", data={}, headers=auth).json()
        assert (state["self"], state["party"]) == (live["self"], live["party"])
        print(town, "unchanged at", live["self"]["rev"], flush=True)
        if row == 2:
            # The suppressed repeat must not leave input latched off.
            with page.expect_response("**/world/act") as reply:
                keys.down("w")
            keys.up("w")
            response = reply.value
            assert response.ok and response.request.post_data_json["action"] == "move"
            assert response.json()["self"]["rev"] == live["self"]["rev"] + 1
            assert writes == ["/world/act"], writes
            writes.clear()
            print("Fresh movement key advanced one revision")
        page.close()
        if row:
            continue
        watcher = screen(width=320, height=568, motion="reduce")
        see = watcher.locator
        watcher.goto(origin + "/?watch=" + state["self"]["id"])
        see("#company").tap()
        see("#townStory").tap()
        expect(see("#repeatLine")).to_be_hidden()
        watcher.keyboard.press("Escape")
        expect(see("#company")).to_be_focused()
        watcher.keyboard.press("Enter")
        see("#townStory").tap()
        capture(watcher, "held")
        with watcher.expect_response("**/world/watch"):
            see("#nextLine").tap()
        expect(see("#speaker")).to_have_text(second)
        next_state = command(state, auth, "move", x=-12, z=0)
        assert not next_state.get("town")
        expect(see("#story")).not_to_be_visible(timeout=8500)
        expect(see("#company")).to_be_focused()
        capture(watcher, "returned")
        see("#company").tap()
        expect(see("#townStory")).to_have_count(0)
        watcher.close()
    assert not errors and not writes, (errors, writes)
    print("Town stories, return, live watch interruption and zero story writes passed")
    browser.close()
