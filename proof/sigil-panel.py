"""Run against a fresh local WorldRoom and the packaged game. Never use a real save."""

import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = os.getenv("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
captures = os.getenv("SIGIL_PROOF")
errors, writes = [], []

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=url)
    state = api.post(
        "/world/join",
        data={"name": "Marshal", "role": "warden", "party": ["Glasswing", "Pathfinder", "Ironwright"]},
    ).json()
    secret = state.pop("token")
    hero = state["self"]["id"]
    headers = {"authorization": "Bearer " + secret, "x-expected-hero": hero}

    def act(action, **extra):
        global state
        sleep(state["tactics"]["cooldownMs"] / 1000 + 0.02)
        response = api.post(
            "/world/act", headers=headers, data={"action": action, "rev": state["self"]["rev"], **extra}
        )
        assert response.ok, (action, response.text()[:180])
        state = response.json()
        assert "sigilRecord" not in state

    def win(target):
        if not state.get("battle"):
            act("engage", target=target)
        assert state["battle"]["target"] == target
        for _ in range(14):
            act("strike", target=target)
            if not state.get("battle"):
                assert state["self"]["hp"] > 0
                return
        raise AssertionError("Battle incomplete")

    def rest():
        for _ in range(8):
            if state["self"]["hp"] == state["self"]["maxHp"]:
                return
            act("rest")
        raise AssertionError("Still wounded")

    for _ in range(3):
        act("move", x=0, z=-45)
    win("e-39")
    assert state["self"]["xp"] == 100
    act("attune", sigil="bloom")
    rest()
    for _ in range(3):
        act("move", x=0, z=0)
    act("attune", sigil="stone")
    win("e-0")
    rest()
    act("attune", sigil="ember")
    choice = state["self"]["rev"]
    act("move", x=11, z=-11)
    win("e-1")
    rest()
    assert state["self"]["xp"] == 150
    # Let the former attunements and their combat examples leave the replay window.
    for i in range(26):
        act("move", x=i % 2, z=0)
    sleep(state["tactics"]["cooldownMs"] / 1000 + 0.02)
    public = api.post("/world/watch", data={"id": hero, "replay": True}).json()
    record = public["sigilRecord"]
    assert record == api.post("/world/look", headers=headers, data={}).json()["sigilRecord"]
    assert record["choice"]["rev"] == choice
    assert [r["sigil"] for r in record["moments"]] == ["bloom", "stone", "ember"], record
    assert record["moments"][-1]["rev"] < public["replay"][0]["after"]["rev"]
    print("At", state["self"]["rev"], "after 3 wins", record)

    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_BIN"), args=["--enable-unsafe-swiftshader"]
    )

    def scene(width, height, motion="reduce"):
        page = browser.new_page(
            viewport={"width": width, "height": height}, has_touch=True, reduced_motion=motion
        )
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on(
            "request", lambda req: writes.append(req.url) if req.url.endswith("/world/act") else None
        )
        page.add_init_script("""window.copied=[];
            Object.defineProperty(navigator, 'clipboard', { value: {
              writeText: async t => {if (window.deny) throw Error('Denied');window.copied.push(t)}
            }})""")
        return page

    def capture(page, name):
        assert not errors, errors
        assert page.locator("#panel").evaluate("p=>p.scrollWidth<=p.clientWidth")
        assert page.locator("#copy").evaluate("p=>p.scrollWidth<=p.clientWidth")
        expect(page.locator("#close")).to_be_in_viewport(ratio=1)
        if captures:
            page.screenshot(path=Path(captures) / (name + ".jpg"), quality=94)

    def show(page):
        page.locator("#sigils").press("Enter")
        expect(page.locator("#sigilHistory li")).to_have_count(3)
        expect(page.locator(".sigilDate")).to_contain_text("level 3 · #" + str(choice))
        rows = page.locator("#sigilHistory li").all_inner_texts()
        for row, moment in zip(rows, reversed(record["moments"])):
            assert "#" + str(moment["rev"]) in row and moment["seat"] in row
            assert str(moment["hp"]) + " HP left" in row
        assert "18 damage" in rows[0] and "Counter −1 HP" in rows[1] and "22 HP restored" in rows[2]

    def watch(width, height, motion="reduce"):
        page = scene(width, height, motion)
        page.goto(url + "/?watch=" + hero)
        show(page)
        expect(page.locator("#seals button:enabled")).to_have_count(0)
        expect(page.locator("#attune")).to_be_hidden()
        expect(page.locator("#copySigil")).to_be_visible()
        return page

    viewer = watch(1280, 800, "no-preference")
    capture(viewer, "viewer")
    copy = viewer.locator("#copySigil")
    with viewer.expect_response("**/world/watch") as inspected:
        copy.press("Enter")
        viewer.keyboard.press("Enter")
    assert inspected.value.ok
    status = viewer.locator(".sigilReview [role=status]")
    expect(status).to_contain_text("Copied")
    (draft,) = viewer.evaluate("copied")
    assert hero in draft and secret not in draft and "Marshal" not in draft
    assert "rev=" + str(state["self"]["rev"]) in draft and len(draft) <= 1000
    assert not writes, writes
    viewer.keyboard.press("Escape")
    expect(viewer.locator("#sigils")).to_be_focused()
    viewer.close()

    mobile = watch(390, 844)
    capture(mobile, "phone")
    for width, height in [(568, 320), (320, 568)]:
        mobile.set_viewport_size({"width": width, "height": height})
        mobile.locator("#copySigil").focus()
        capture(mobile, "compact-" + str(width))
    mobile.evaluate("window.deny=true")
    mobile.locator("#copySigil").tap()
    manual = mobile.get_by_role("textbox", name="Copy sigil review manually")
    expect(manual).to_have_value(draft)
    expect(manual).to_be_focused()
    assert not writes and not mobile.evaluate("copied")
    capture(mobile, "manual")
    print("Keyboard, touch, copy and manual fallback passed. Draft length", len(draft))

    # Isolate passive XP. It changes the decision context without moving the captain's revision.
    race = watch(320, 568)
    gained = {**public, "self": {**public["self"], "xp": state["self"]["xp"] + 25}}

    def passive(route):
        if route.request.post_data_json.get("replay"):
            route.fulfill(json=gained)
        else:
            route.continue_()

    race.route("**/world/watch", passive)
    race.locator("#copySigil").focus()
    race.keyboard.press("Enter")
    raced = race.locator(".sigilReview [role=status]")
    expect(raced).to_contain_text("party changed")
    expect(raced).to_be_in_viewport(ratio=1)
    expect(race.locator("#copySigil")).to_be_disabled()
    assert not race.evaluate("copied") and not writes
    capture(race, "passive")
    race.close()

    # Hold the click's fresh read. A second tab attunes before it reaches the Worker.
    rival = watch(390, 844)
    held = []
    rival.route(
        "**/world/watch",
        lambda route: (
            held.append(route) if route.request.post_data_json.get("replay") else route.continue_()
        ),
    )
    owner = scene(1280, 800)
    owner.clock.install(time="2026-01-01T00:00:00Z")
    owner.clock.pause_at("2026-01-01T00:01:00Z")
    owner.goto(url)
    owner.evaluate("secret=> localStorage.setItem('frontier:Marshal', secret)", secret)
    owner.reload()

    def press(selector):
        owner.locator(selector).evaluate("b=>b.click()")

    expect(owner.locator("#join")).to_have_text("Resume")
    press("#join")
    expect(owner.locator("#hero")).to_have_text("Marshal")
    press("#sigils")
    expect(owner.locator("#sigilHistory li")).to_have_count(3)
    expect(owner.locator("#copySigil")).to_have_count(0)
    press('#seals [data-sigil="stone"]')
    expect(owner.locator("#attune")).to_be_enabled()
    capture(owner, "owner")
    with rival.expect_request(
        lambda r: r.url.endswith("/world/watch") and r.post_data_json.get("replay")
    ):
        rival.locator("#copySigil").tap()
    expect(rival.locator(".sigilReview [role=status]")).to_contain_text("Checking")
    assert len(held) == 1 and not writes
    with owner.expect_response("**/world/act") as action:
        press("#attune")
    assert action.value.ok and len(writes) == 1
    brief = action.value.json()
    assert "sigilRecord" not in brief
    assert brief["self"]["rev"] == state["self"]["rev"] + 1 and brief["self"]["sigil"] == "stone"
    press("#sigils")
    expect(owner.locator("#sigilHistory li")).to_have_count(3)
    expect(owner.locator(".sigilDate")).to_have_text("Attunement date unknown")
    held[0].continue_()
    changed = rival.locator(".sigilReview [role=status]")
    expect(changed).to_contain_text("party changed")
    expect(changed).to_be_in_viewport(ratio=1)
    expect(rival.locator("#copySigil")).to_be_disabled()
    capture(rival, "changed")
    rival.keyboard.press("Enter")
    rival.keyboard.press("Escape")
    expect(rival.locator("#sigils")).to_be_focused()
    assert not rival.evaluate("copied") and len(writes) == 1
    expect(manual).to_be_hidden(timeout=9000)
    expect(mobile.locator(".sigilReview textarea")).to_have_value("")
    assert not mobile.evaluate("copied")
    owner.bring_to_front()
    with owner.expect_response("**/world/look"):
        owner.clock.fast_forward(2300)
    expect(owner.locator(".sigilDate")).to_have_text(
        "Attuned at level 4 · #" + str(brief["self"]["rev"])
    )
    press("#close")
    press("#exit")
    press("#next")
    press("#join")
    expect(owner.locator("#hero")).to_have_text("Ironwright")
    press("#sigils")
    expect(owner.locator("#sigilHistory")).to_be_hidden()
    assert not errors and len(writes) == 1, errors
    print(
        "Same-revision XP, competing switch, one owner write, manual retirement, action carry, save change passed."
    )
    browser.close()
