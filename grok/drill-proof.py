"""Exercise private rehearsal and a captain-chat draft on fresh, loopback workerd."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(origin).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["DRILL_PROOF"]) if os.getenv("DRILL_PROOF") else None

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

    def rehearse():
        lessons("Ironwright")
        with page.expect_response(lambda r: r.url.endswith("/world/look") and r.ok) as seen:
            find("#rehearse").click()
        expect(find(".drill .verdict")).to_be_visible()
        return seen.value.json()["tactics"]["drill"]

    page.goto(origin)
    with page.expect_response("**/world/join") as joined:
        find("#join").click()
    captain = joined.value.json()
    lessons("Ironwright")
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
    find("#map").click()
    find("#routes button").first.click()
    expect(find("#zone")).to_have_text("Cinderwatch", timeout=15000)
    expect(find("#stop")).to_be_hidden(timeout=6000)
    while find("#camp").is_visible():
        act("#camp")
    find("#sigils").click()
    find("[data-sigil=stone]").click()
    act("#attune")
    start = len(writes)
    preview = rehearse()
    assert preview["cover"] == {"early": [82, 15], "late": [82, 15]}
    assert preview["challenge"] == {"early": [85, 0], "late": [72, 4]}
    expect(find("[data-time=late]")).to_have_attribute("aria-pressed", "true")
    expect(find("tbody tr").last).to_contain_text("72")
    expect(find(".verdict")).to_contain_text("Cover")
    find("[data-time=early]").focus()
    page.keyboard.press("Enter")
    expect(find("tbody tr").last).to_contain_text("85")
    find("[data-goal=press]").click()
    expect(find(".verdict")).to_contain_text("Challenge")
    expect(find("[data-confirm]")).to_be_enabled()
    shot("compare-crownfall")
    find("[data-close]").click()
    assert len(writes) == start
    preview = rehearse()
    trained = act("[data-confirm]")
    assert writes[-1] == dict(action="train", member="Ironwright", skill="cover",
                              rev=preview["basis"]["rev"], drill=preview["basis"])
    assert trained["self"]["rev"] == preview["basis"]["rev"] + 1
    # A new partner lesson reverses the safe choice. Replacing the captain's
    # learned path requires an explicit opt-in on this exact visit.
    lessons("Pathfinder")
    find("[data-skill=quarry]").click()
    act("#train")
    page.set_viewport_size({"width": 360, "height": 800})
    stronger = rehearse()
    assert stronger["challenge"]["late"] == [85, 0]
    expect(find(".verdict")).to_contain_text("Challenge")
    expect(find("[data-confirm]")).to_be_disabled()
    find(".replace input").check()
    expect(find("[data-confirm]")).to_be_enabled()
    shot("replace-mobile")
    result = act("[data-confirm]")
    assert result["tactics"]["training"]["Ironwright"] == "challenge"
    assert writes[-1]["drill"] == stronger["basis"]

    watcher = browser.new_page(viewport={"width": 360, "height": 800}, reduced_motion="reduce")
    watched = []
    watcher.on("request", lambda req: watched.append(urlsplit(req.url).path))
    watcher.on("pageerror", lambda error: errors.append(str(error)))
    watcher.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.draft=t}})")
    watcher.goto(origin + "/?watch=" + captain["self"]["id"])
    watcher.locator("#company").click()
    watcher.get_by_text("Prepare Crownfall in the captain chat", exact=True).click()
    expect(watcher.locator(".projection")).to_be_hidden()
    expect(watcher.locator(".drill")).not_to_contain_text("Recommended across both")
    shot("captain-draft", watcher)
    watcher.locator("[data-confirm]").click()
    draft = watcher.evaluate("window.draft")
    assert captain["self"]["id"] in draft and captain["token"] not in draft
    assert "Keep any learned path" in draft and "human to confirm the exact lesson" in draft
    assert set(p for p in watched if p.startswith("/world/")) == {"/world/watch"}
    # A formation edit never slips into a rehearsal. Opening an eligible shared
    # expedition locally blocks both captain preparation and watcher copying.
    page.bring_to_front()
    page.set_viewport_size({"width": 1280, "height": 800})
    find("#company").click()
    find("[data-pilot=Pathfinder]").click()
    find('[aria-controls=training]').click()
    find(".students").get_by_role("button", name="Ironwright").click()
    expect(find("#rehearse")).to_be_disabled()
    expect(find("#drillHint")).to_contain_text("Confirm your formation")
    page.keyboard.press("Escape")
    rehearse()
    guest = page.request.post(origin + "/world/join", data={
        "name": "Ironwright", "role": "warden", "party": []
    }).json()
    link = page.request.post(origin + "/world/act", headers={
        "authorization": "Bearer " + captain["token"]
    }, data={"action": "assign", "member": "Ironwright", "controller": guest["self"]["id"],
             "rev": result["self"]["rev"]})
    assert link.ok, link.status
    expect(find(".verdict")).to_contain_text("party changed", timeout=10000)
    expect(find("[data-confirm]")).to_be_disabled()
    page.keyboard.press("Escape")
    for browser_page in [page, watcher]:
        browser_page.reload()
        if browser_page == page:
            find("#join").click()
        browser_page.locator("#company").click()
        browser_page.get_by_role("button", name="Shared expedition", exact=True).click()
        browser_page.keyboard.press("Escape")
    lessons("Ironwright")
    expect(find("#rehearse")).to_be_disabled()
    expect(find("#drillHint")).to_contain_text("Finish the shared expedition")
    watcher.locator("#company").click()
    expect(watcher.get_by_text("Prepare Crownfall in the captain chat", exact=True)).to_be_disabled()
    assert not errors, errors
    print("Owner comparison, Mark boundary, decline, exact basis, Quarry respec, mobile and spectator draft passed")
    browser.close()
