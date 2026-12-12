"""Earn training in a fresh local world and check it from both sides of the watch link."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
out = Path(os.environ["TRAINING_PROOF"]) if os.getenv("TRAINING_PROOF") else None
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    def new_page(width, height):
        page = browser.new_page(viewport=dict(width=width, height=height),
                                has_touch=True, reduced_motion="reduce")
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if
                m.type == "error" or "3D unavailable" in m.text else None)
        return page

    hero = new_page(1280, 800)
    find = hero.locator

    def capture(name, page=hero):
        assert not errors, errors
        if page.locator("#panel").is_visible():
            assert page.locator("#panel").evaluate("el => el.scrollWidth <= el.clientWidth")
        if out:
            out.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=out / (name + ".jpg"), quality=92)

    def accept(selector):
        with hero.expect_response(lambda r: r.url.endswith("/world/act") and
                                  r.request.post_data_json["action"] != "move") as response:
            find(selector).tap()
        assert response.value.ok, response.value.status
        return response.value.json()

    def training():
        find("#company").tap()
        find('[aria-controls=training]').tap()

    hero.goto(url)
    with hero.expect_response("**/world/join") as joined:
        find("#join").tap()
    entry = joined.value.json()
    training()
    expect(find("#training")).to_contain_text("100 XP to go")
    expect(find("[data-skill=trace]")).to_be_disabled()
    hero.keyboard.press("Escape")
    find("#ledger").tap()
    find(".hunt").first.tap()
    expect(find("#target")).to_contain_text("Ivory Castellan", timeout=18000)
    expect(find("#engage")).to_have_text("Engage", timeout=15000)
    current = accept("#engage")
    assert current["battle"]["target"] == "e-39"
    for _ in range(10):
        current = accept("[data-act=strike]")
        if not current["battle"]:
            break
    assert current["self"]["xp"] == 100 and current["self"]["hp"] > 0
    print("First clear earned level 3")
    find("#map").tap()
    find("#routes button").first.tap()
    expect(find("#zone")).to_have_text("Cinderwatch", timeout=16000)
    expect(find("#stop")).to_be_hidden(timeout=6000)
    training()
    for member, choice in [("Ironwright", "cover"), ("Pathfinder", "volley")]:
        find(".students").get_by_role("button", name=member).tap()
        expect(find(".apprentice h3")).to_have_text(member)
        find("[data-skill=" + choice + "]").focus()
        hero.keyboard.press("Enter")
        expect(find("#train")).to_have_text("Learn " + choice.capitalize())
        if member == "Pathfinder":
            hero.set_viewport_size(dict(width=390, height=844))
        expect(find("#train")).to_be_enabled()
        capture(member.lower() + "-training")
        totals = accept("#train")["tactics"]["training"]
        assert totals[member] == choice and totals["Glasswing"] is None
        if member == "Pathfinder":
            assert totals["Ironwright"] == "cover"
        training()
    hero.set_viewport_size(dict(width=1280, height=800))
    hero.keyboard.press("Escape")
    assert accept("#engage")["battle"]["target"] == "e-0"
    accept("[data-act=guard]")
    expect(find("#forecast")).to_contain_text("Guard prepares Cover")
    prepared = accept("[data-act=guard]")
    assert prepared["battle"]["setup"] == "cover"
    expect(find("#turn")).to_contain_text("Cover")
    foe = next(e for e in prepared["enemies"] if e["id"] == "e-0")
    assert foe["forecast"]["attackCounterDamage"] == 1
    expect(find("[data-act=guard]")).to_have_attribute("data-amount", "Take " + str(foe["forecast"]["guardedDamage"]))
    capture("cover-handoff")
    hit = accept("[data-act=strike]")
    assert hit["self"]["hp"] == prepared["self"]["hp"] - 1
    assert accept("[data-act=strike]")["self"]["xp"] == 125
    training()
    expect(find(".apprentice h3 + span")).to_have_text("In reserve")
    find("[data-skill=wellspring]").focus()
    hero.keyboard.press("Enter")
    capture("reserve")
    trained = accept("#train")
    assert trained["tactics"]["training"]["Glasswing"] == "wellspring"
    find("#company").tap()
    for name in ["Ironwright", "Pathfinder", "Runekeeper", "Glasswing", "Pathfinder"]:
        find("[data-pilot=" + name + "]").tap()
    find('[aria-controls=training]').tap()
    expect(find("#training")).to_contain_text("Confirm your formation")
    find('[aria-controls=formation]').tap()
    assert accept("#saveParty")["tactics"]["training"]["Glasswing"] == "wellspring"
    hero.reload()
    find("#join").tap()
    training()
    expect(find(".apprentice h3 + span")).to_have_text("Next turn · Pathfinder")
    expect(find("[data-skill=wellspring]")).to_be_disabled()
    find("[data-skill=trace]").tap()
    capture("training")
    hero.set_viewport_size(dict(width=390, height=844))
    capture("training-mobile")
    assert accept("#train")["tactics"]["training"]["Glasswing"] == "trace"
    print("Reserve training, lineup, resume and respec passed")

    def travel(x, z):
        find("#map").tap()
        box = find("#atlas").bounding_box()
        find("#atlas").tap(position=dict(x=box["width"] * (.5 + x/218),
                                          y=box["height"] * (.5 + z/218)))

    # The direct path goes through the wraith at (6, -5). Its 20 s respawn
    # can expire during the lineup, reload and respec, especially in software
    # WebGL. Approach the golem from the south regardless of the spawn clock.
    with hero.expect_response(lambda r: r.url.endswith("/world/act") and
                              r.request.post_data_json["action"] == "move" and
                              r.request.post_data_json["x"] > 11) as waypoint:
        travel(13, 2)
    assert waypoint.value.ok and not waypoint.value.json()["battle"]
    # Touch rounding can steer a tap on (15, -14) into the Wraith at
    # (16, -16) first. Cut across the west edge of the Golem's orbit.
    approach = []
    def track_move(r):
        if r.url.endswith("/world/act") and r.request.post_data_json["action"] == "move":
            approach.append(r)

    hero.on("response", track_move)
    travel(12.75, -14)
    expect(find("#turn")).to_contain_text("Turn 1", timeout=16000)
    hero.remove_listener("response", track_move)
    assert approach and all(r.ok for r in approach)
    contact = approach[-1].json()["battle"]
    assert contact and contact["target"] == "e-1", contact
    assert accept("[data-act=guard]")["battle"]["target"] == contact["target"]
    marked = accept("[data-act=mark]")
    assert marked["battle"]["setup"] == "trace"
    expect(find("#turn")).to_contain_text("Trace")
    capture("trace")
    # Let the public 8-second timer expire, including a real browser reconnection.
    hero.wait_for_timeout(8100)
    hero.reload()
    find("#join").tap()
    expect(find("#turn")).to_contain_text("Trace")
    result = accept("[data-act=strike]")
    assert result["self"]["xp"] == 150 and not result["battle"]
    hero.close()
    viewer = new_page(390, 844)
    requests = []
    viewer.on("request", lambda req: requests.append(req.url))
    viewer.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})")
    viewer.goto(url + "/?watch=" + entry["self"]["id"])
    view = viewer.locator
    view("#company").tap()
    expect(view("#saveParty")).to_have_count(0)
    expect(view('[aria-controls=training]')).to_have_count(0)
    expect(view("#train")).to_have_count(0)
    expect(view("#copy")).to_contain_text("Copy next quest")
    capture("watch", viewer)
    viewer.get_by_text("Copy next quest", exact=False).click()
    draft = viewer.evaluate("window.copied")
    assert entry["self"]["id"] in draft and entry["token"] not in draft and "enter_world" not in draft
    view("#replay").tap()
    expect(view("#seek")).to_be_visible(timeout=15000)
    view("#seek").press("End")
    expect(view("#caption")).to_contain_text("Pathfinder")
    expect(view("#caption")).to_contain_text("Trace")
    capture("finisher", viewer)
    view("#back").tap()
    expect(view("#caption")).to_contain_text("Trace ready")
    capture("replay", viewer)
    assert all("/world/act" not in r and "/world/join" not in r for r in requests)
    assert not errors, errors
    print("Expired Mark, reconnection, watched training and replay passed")
    browser.close()
