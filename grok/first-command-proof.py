"""Exercise Marshal’s two practice scenes and an unsent preparation draft on fresh, loopback workerd."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(origin).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["COMMAND_PROOF"]) if os.getenv("COMMAND_PROOF") else None

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
    errors, writes = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: writes.append(req.post_data_json) if req.url.endswith("/world/act") else None)
    find = page.locator

    def shot(name, view=page):
        assert view.locator("#panel").evaluate("el => el.scrollWidth <= el.clientWidth")
        if out:
            out.mkdir(exist_ok=True, parents=True)
            view.screenshot(path=out / (name + ".jpg"), quality=89)

    def act(selector):
        with page.expect_response(lambda r: r.url.endswith("/world/act") and
                                  r.request.post_data_json["action"] != "move") as result:
            find(selector).click()
        assert result.value.ok, result.value.status
        return result.value.json()

    def lessons(member):
        find("#company").click()
        find('[aria-controls=training]').click()
        find(".students").get_by_role("button", name=member).click()

    def practice():
        lessons("Marshal")
        with page.expect_response(lambda r: r.url.endswith("/world/look") and r.ok) as seen:
            find("#rehearse").click()
        expect(find(".command table")).to_be_visible()
        return seen.value.json()["tactics"]["firstCommand"]

    page.goto(origin)
    with page.expect_response("**/world/join") as joined:
        find("#join").click()
    captain = joined.value.json()
    lessons("Marshal")
    expect(find("#rehearse")).to_be_disabled()
    page.keyboard.press("Escape")
    find("#ledger").click()
    find(".hunt").first.click()
    expect(find("#target")).to_contain_text("Ivory Castellan", timeout=18000)
    expect(find("#engage")).to_have_text("Engage", timeout=15000)
    act("#engage")
    for _ in range(10):
        s = act("[data-act=strike]")
        if not s["battle"]:
            break
    assert s["self"]["xp"] == 100
    expect(find("#readout")).to_contain_text("Choose a sigil · First Command")
    find("#map").click()
    find("#routes button").first.click()
    expect(find("#zone")).to_have_text("Cinderwatch", timeout=15000)
    expect(find("#stop")).to_be_hidden(timeout=6000)
    lessons("Marshal")
    expect(find("#rehearse")).to_be_disabled()
    expect(find("#drillHint")).to_contain_text("Choose a sigil")
    page.keyboard.press("Escape")
    find("#sigils").click()
    find("[data-sigil=ember]").click()
    act("#attune")
    # Confirm the real two-seat formation from the design example.
    find("#company").click()
    for name in ["Ironwright", "Runekeeper"]:
        find("[data-pilot=" + name + "]").click()
    find('[aria-controls=training]').click()
    find(".students").get_by_role("button", name="Marshal").click()
    expect(find("#rehearse")).to_be_disabled()
    find('[aria-controls=formation]').click()
    formation = act("#saveParty")
    assert [p["name"] for p in formation["party"]] == ["Marshal", "Pathfinder"]
    count = len(writes)
    simulated = practice()
    assert simulated["chargedTurns"] == [3, 9]
    assert simulated["opening"] == {"vanguard": [[84, 102], [72, 87]], "regroup": [[78, 102], [66, 87]]}
    assert simulated["rescue"] == {"vanguard": [[1, 33], [0, 18]], "guard": [[7, 33], [0, 18]],
                                   "regroup": [[13, 33], [1, 18], [1, 0]]}
    expect(find(".charged")).to_have_text(["3", "9"])
    expect(find("tbody tr").first).to_contain_text("72 / 87")
    expect(find("[data-confirm]")).to_be_disabled()
    shot("fresh-opening")
    page.set_viewport_size({"width": 360, "height": 800})
    find("[data-scene=rescue]").focus()
    page.keyboard.press("Enter")
    expect(find("tbody tr").last).to_contain_text("1 / 0")
    expect(find(".risk")).to_contain_text("One HP")
    find("[data-path=regroup]").focus()
    page.keyboard.press("Space")
    expect(find("[data-confirm]")).to_have_text("Confirm Regroup")
    expect(find("[data-confirm]")).to_be_enabled()
    shot("rescue-mobile")
    find("[data-close]").click()
    assert len(writes) == count
    simulated = practice()
    find("[data-path=regroup]").click()
    saved = act("[data-confirm]")
    assert writes[-1] == dict(action="train", member="Marshal", skill="regroup",
                              rev=simulated["basis"]["rev"], drill=simulated["basis"])
    assert saved["tactics"]["training"]["Marshal"] == "regroup" and "firstCommand" not in saved["tactics"]
    preview = practice()
    find("[data-path=vanguard]").click()
    expect(find("[data-confirm]")).to_be_disabled()
    find(".replace input").check()
    expect(find("[data-confirm]")).to_be_enabled()
    # A second captain connection changes formation while confirmation is open.
    external = page.request.post(origin + "/world/act", headers={"authorization": "Bearer " + captain["token"]},
                                 data={"action": "party", "party": [], "rev": preview["basis"]["rev"]})
    assert external.ok, external.status
    expect(find("[data-confirm]")).to_be_disabled(timeout=10000)
    expect(find(".message")).to_contain_text("Party state changed")
    find("[data-close]").click()
    solo = practice()
    assert solo["chargedTurns"] == [3, 6, 9, 12]
    expect(find("[data-path=regroup]")).to_be_disabled()
    find("[data-path=vanguard]").click()
    expect(find("[data-confirm]")).to_be_disabled()
    find(".replace input").check()
    changed = act("[data-confirm]")
    assert changed["tactics"]["training"]["Marshal"] == "vanguard"

    watcher = browser.new_page(viewport={"width": 360, "height": 800}, reduced_motion="reduce")
    watched = []
    watcher.on("request", lambda req: watched.append(urlsplit(req.url).path))
    watcher.on("pageerror", lambda error: errors.append(str(error)))
    watcher.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.draft=t}})")
    watcher.goto(origin + "/?watch=" + captain["self"]["id"])
    watcher.locator("#company").click()
    watcher.get_by_text("Prepare First Command in the captain chat", exact=True).click()
    expect(watcher.locator(".command table,.command .learned,.command .charge")).to_have_count(0)
    watcher.locator("[data-confirm]").click()
    draft = watcher.evaluate("window.draft")
    assert captain["self"]["id"] in draft and captain["token"] not in draft
    assert "Keep any learned lesson" in draft and "human to confirm the exact lesson" in draft
    assert "First lessons require Cinderwatch" in draft
    # Reuse the public watch response to exercise the same invitation in another town.
    def dawnpost(route):
        response = route.fetch()
        public = response.json()
        public["town"] = "Dawnpost"
        public["self"].update(x=40, z=32)
        route.fulfill(response=response, json=public)

    watcher.route("**/world/watch", dawnpost)
    watcher.reload()
    watcher.locator("#company").click()
    invitation = watcher.get_by_role("button", name="Prepare First Command in the captain chat · First lessons require Cinderwatch")
    expect(invitation).to_be_visible()
    shot("spectator-dawnpost", watcher)
    invitation.click()
    expect(watcher.locator(".command table,.command .learned,.command .charge")).to_have_count(0)
    watcher.locator("[data-confirm]").click()
    assert "First lessons require Cinderwatch" in watcher.evaluate("window.draft")
    assert set(p for p in watched if p.startswith("/world/")) == {"/world/watch"}
    assert not errors, errors
    print("Direct 100 XP, sigil gate, 2-seat 3/9 and solo 3/6/9/12 charge strip, both HP tables, stale formation, replacement and watch draft passed")
    browser.close()
