"""Run against a fresh loopback workerd. Optional SURVEY_PROOF directory stores screenshots."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin = os.getenv("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(origin).hostname in ("localhost", "127.0.0.1")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"), args=["--enable-unsafe-swiftshader"])
    api = pw.request.new_context(base_url=origin)
    hero = api.post("/world/join", data={"name": "Marshal", "role": "warden"}).json()
    token = hero["token"]
    headers = {"authorization": "Bearer " + token}
    def act(action, **fields):
        global hero
        sleep(hero["tactics"]["cooldownMs"] / 1000)
        result = api.post("/world/act", headers=headers, data=dict(action=action, rev=hero["self"]["rev"], **fields))
        assert result.ok, result.status
        hero = result.json()
    for _ in range(5):
        act("move", x=-40, z=-32)
    act("party", party=["Glasswing"])
    context = browser.new_context(storage_state={"cookies": [], "origins": [{"origin": origin,
        "localStorage": [{"name":"frontier:Marshal", "value": token}]}]}, reduced_motion="reduce")
    page = context.new_page()
    errors, moves = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: moves.append(r.post_data_json) if r.url.endswith("/world/act") else None)
    page.goto(origin)
    page.locator("#join").click()
    def enter():
        expect(page.locator("#zone")).to_have_text("Wayfarer's Rest")
        page.locator("#map").press("Enter")
        page.get_by_role("button", name="Survey Lodge").press("Enter")
        expect(page.get_by_label("Hunt destination")).to_be_visible()
    enter()
    dest = page.get_by_label("Hunt destination")
    dest.focus()
    dest.press("f")
    expect(dest).to_have_value("e-44")
    expect(page.get_by_role("heading", name="Direct · 4 moves")).to_be_visible()
    for label, w, h in [("desktop", 1280, 800), ("phone", 360, 740)]:
        page.set_viewport_size({"width":w, "height":h})
        assert page.locator("#panel").evaluate("e=>e.scrollWidth<=e.clientWidth")
        if out := os.getenv("SURVEY_PROOF"):
            Path(out).mkdir(parents=True, exist_ok=True)
            page.screenshot(path=Path(out) / (label+".jpg"), quality=86)
    # Only the next explicit verification read reports changed contacts. The
    # snapshot still comes from workerd; the clock regression covers real respawn.
    def change(route):
        if "x-expected-hero" not in route.request.headers:
            route.continue_()
            return
        response = route.fetch()
        data = response.json()
        direct = next(h["direct"] for h in data["tactics"]["survey"] if h["id"] == "e-44")
        direct["contact"] = None if direct["contact"] else {"id":data["enemies"][0]["id"], "move":1}
        route.fulfill(response=response, json=data)
    page.route("**/world/look", change)
    page.get_by_role("button", name="Take one direct step").press("Enter")
    expect(page.get_by_role("status").filter(has_text="Conditions changed")).to_be_visible()
    assert not moves
    page.unroute("**/world/look", change)
    act("party", party=[])
    page.get_by_role("button", name="Take one detour step").press("Enter")
    expect(page.locator(".survey-lodge")).to_contain_text("party or location changed")
    assert not moves
    page.keyboard.press("Escape")
    page.reload()
    page.locator("#join").click()
    enter()
    with page.expect_response("**/world/act") as result:
        page.get_by_role("button", name="Take one direct step").press("Enter")
    snapshot = result.value.json()
    assert result.value.ok and snapshot["self"]["rev"] == hero["self"]["rev"] + 1
    assert len(moves) == 1 and moves[0]["action"] == "move" and not errors
    print("Desktop, phone, keyboard, changed contact, stale party and one accepted move passed.")
    browser.close()
