"""Verify a real assist on the guest's own watch link against a fresh local Worker."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(origin).hostname in ("localhost", "127.0.0.1")
out = Path(os.environ["COMPANION_XP_PROOF"]) if os.getenv("COMPANION_XP_PROOF") else None
if out:
    out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=origin)
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    errors = []

    def tool(tool_name, **args):
        response = api.post("/mcp", headers={"Accept": "application/json, text/event-stream"},
                            data={"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                  "params": {"name": tool_name, "arguments": args}})
        assert response.ok, response.status
        result = response.json()["result"]
        assert not result.get("isError"), result["content"]
        return result["structuredContent"]

    def watch(hero, width, height):
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: errors.append("unexpected watcher mutation")
                if r.method != "GET" and not r.url.endswith("/world/watch") else None)
        page.goto(origin + "/?watch=" + hero["self"]["id"])
        expect(page.locator("#readout")).to_contain_text("Watching")
        return page

    def capture(page, name):
        if out:
            page.screenshot(path=out / (name + ".jpg"), quality=86)

    leader = tool("enter_world", name="Marshal", role="warden", party=["Glasswing"])
    guest = tool("enter_world", name="Glasswing", role="seer", party=[])
    cap_auth = dict(token=leader["token"], expectedHero=leader["self"]["id"])
    guest_auth = dict(token=guest["token"], expectedHero=guest["self"]["id"])
    state = leader

    def act(action, companion=False, **extra):
        global state
        sleep(state["tactics"]["cooldownMs"] / 1000 + .03)
        if companion:
            state = tool("companion_turn", **guest_auth, captain=leader["self"]["id"],
                         rev=state["self"]["rev"], action=action, **extra)
        else:
            state = tool("act_in_world", **cap_auth, rev=state["self"]["rev"], action=action, **extra)

    act("assign", member="Glasswing", controller=guest["self"]["id"])
    captain_page = watch(leader, 1280, 800)
    guest_page = watch(guest, 390, 844)
    captain_page.locator("#company").click()
    captain_page.get_by_role("button", name="Assign Bot turns").click()
    expect(captain_page.locator("#copy")).to_contain_text("32 reward places")
    capture(captain_page, "assignment-desktop")
    captain_page.keyboard.press("Escape")
    captain_page.locator("#company").click()
    captain_page.get_by_role("button", name="Shared expedition").click()
    expect(captain_page.locator("#expeditionProgress")).to_contain_text("Captain +0 XP")

    # Both readers should notice a paid assist at revision zero. Only the
    # original save has a private history. Opening and copying must be read only.
    owner = browser.new_page(
        viewport={"width": 1280, "height": 800}, reduced_motion="reduce",
        storage_state={"cookies": [], "origins": [{
            "origin": origin, "localStorage": [{"name": "frontier:Glasswing", "value": guest["token"]}]
        }]},
    )
    writes = []
    owner.on("pageerror", lambda e: errors.append(str(e)))
    owner.on("request", lambda r: writes.append(r)
             if r.method != "GET" and not r.url.endswith("/world/look") else None)
    owner.goto(origin)
    for _ in range(4):
        owner.locator("#next").click()
    expect(owner.locator("#name")).to_contain_text("Glasswing")
    owner.locator("#join").click()
    for page in [owner, guest_page]:
        expect(page.locator("#experience")).to_be_visible(timeout=15000)
        page.locator("#experience").focus()
        expect(page.locator("#experience")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator(".xp-rank")).to_contain_text("Level 1")
        expect(page.locator(".xp-totals dd").first).to_have_text("0")
    expect(owner.locator(".xp-empty")).to_be_visible()
    expect(guest_page.locator(".xp-awards")).to_have_count(0)
    capture(owner, "owner-before")

    for _ in range(3):
        act("move", x=0, z=-45)
    act("engage", target="e-39")
    last_guest_rev = None
    for _ in range(12):
        if not state["battle"]:
            break
        linked = state["battle"]["slot"] == 1
        if linked:
            last_guest_rev = state["self"]["rev"]
        act("strike", companion=linked, target="e-39")
    assert state["self"]["kills"] == 1
    expect(captain_page.locator("#expeditionProgress")).to_contain_text("Captain +100 XP", timeout=15000)
    capture(captain_page, "expedition-desktop")
    captain_page.keyboard.press("Escape")
    expect(captain_page.locator("#readout")).to_have_text("Victory · +100 XP · Level 3")
    expect(guest_page.locator("#readout")).to_have_text("XP gained · +50 XP · Level 2", timeout=15000)
    expect(guest_page.locator("#progress")).to_contain_text("0 slain")
    # The captain earns the first trophy. The guest has a different award.
    captain_page.set_viewport_size(dict(width=390, height=844))
    captain_page.locator("#replay").click()
    expect(captain_page.locator("#seek")).to_be_visible()
    captain_page.locator("#seek").press("End")
    expect(captain_page.locator("#caption")).to_contain_text("Captain +100 XP · Level 3")
    expect(captain_page.locator("#hero")).to_have_text("Marshal")
    capture(captain_page, "guardian-replay")
    captain_page.locator("#openJournal").click()
    last = captain_page.locator("#journalSteps button").last
    expect(last).to_contain_text("Glasswing")
    expect(last).to_contain_text("Captain +100 XP · Level 3")
    expect(last).to_contain_text("Linked guest")
    assert not last.evaluate("e=>e.classList.contains('promotion')")
    capture(captain_page, "guardian-journal")
    captain_page.keyboard.press("Escape")
    captain_page.locator("#live").click()
    for page in [owner, guest_page]:
        expect(page.locator(".xp-totals dd").first).to_have_text("50", timeout=15000)
        expect(page.locator(".xp-totals dd").last).to_have_text("0")
        expect(page.locator(".xp-next")).to_have_text("50 XP to level 3")
        expect(page.locator(".xp-rank")).to_contain_text("Level 2")
        assert page.locator("#panel").evaluate("e => e.scrollWidth <= e.clientWidth")
    row = owner.locator(".xp-awards li")
    expect(row).to_have_count(1)
    expect(row).to_contain_text("Ivory Castellan")
    expect(row).to_contain_text("Strike")
    expect(row).to_contain_text("+50 XP")
    expect(guest_page.locator("#copy")).not_to_contain_text("Ivory Castellan")
    expect(guest_page.locator(".xp-awards")).to_have_count(0)
    capture(owner, "xp-owner")
    capture(guest_page, "xp-watch")
    for page in [owner, guest_page]:
        page.set_viewport_size(dict(width=568, height=320))
        assert page.locator("#panel").evaluate("""e =>
            e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight""")
    capture(owner, "xp-owner-wide")
    capture(guest_page, "xp-watch-wide")
    owner.set_viewport_size(dict(width=1280, height=800))

    guest_page.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
        if(window.deny) throw Error('Unavailable')
        window.draft=text
    }}})""")
    button = guest_page.get_by_role("button", name="Copy XP question")
    button.press("Enter")
    expect(guest_page.locator(".xp-answer")).to_contain_text("Copied for Glasswing")
    draft = guest_page.evaluate("window.draft")
    assert len(draft) <= 1000 and "inspect_world once" in draft
    assert 'expectedHero="' + guest["self"]["id"] + '"' in draft
    assert all(s not in draft for s in [leader["token"], guest["token"], leader["self"]["id"], "Ivory Castellan"])
    guest_page.set_viewport_size(dict(width=320, height=568))
    guest_page.evaluate("window.deny=true")
    button.click()
    manual = guest_page.locator(".xp-manual")
    expect(manual).to_have_value(draft)
    expect(manual).to_be_focused()
    capture(guest_page, "xp-manual")
    guest_page.keyboard.press("Escape")
    expect(guest_page.locator("#experience")).to_be_focused()
    expect(guest_page.locator(".hero-record")).to_have_count(0)
    guest_page.set_viewport_size(dict(width=390, height=844))
    capture(guest_page, "guest-mobile")
    private = tool("inspect_world", **guest_auth)
    assert last_guest_rev is not None
    assert private["tactics"]["assists"] == [
        dict(foe="Ivory Castellan", earned=50, total=50, captain=leader["self"]["id"],
             rev=last_guest_rev, action="strike")
    ]
    for public in [tool("watch_world", id=guest["self"]["id"], replay=True),
                   tool("view_world", **guest_auth)]:
        assert "assists" not in public["tactics"]
    own = private["self"]
    assert {k: own[k] for k in ("xp", "level", "rev", "kills")} == dict(xp=50, level=2, rev=0, kills=0)
    # A short action reply omits assist history. Hold the following inspection
    # to distinguish a pending check from an empty ledger.
    assert not writes
    if owner.locator("#panel").is_visible():
        owner.keyboard.press("Escape")
    expect(owner.locator(".hero-record")).to_have_count(0)
    # Hold delivery of the real, fully read response. A suspended network
    # route can expire under the app's nine-second AbortSignal during capture.
    # Ignore pre-attunement polls, even if one is already in flight.
    owner.evaluate("""rev => {
        const json = Response.prototype.json
        const gate = new Promise(resolve => {
            window.releaseInspection = () => {
                Response.prototype.json = json
                delete window.releaseInspection
                resolve()
            }
        })
        Response.prototype.json = async function () {
            const data = await json.call(this)
            if (this.url.endsWith('/world/look') && data.self?.rev === rev) {
                window.pendingInspection = {id: data.self.id, assists: data.tactics.assists}
                await gate
            }
            return data
        }
    }""", own["rev"] + 1)
    owner.locator("#sigils").click()
    owner.locator("#seals [data-sigil=bloom]").click()
    with owner.expect_response("**/world/act") as event:
        owner.locator("#attune").click()
    state = event.value.json()
    assert state["self"]["sigil"] == "bloom" and "assists" not in state["tactics"]
    expect(owner.locator("#sigilName")).to_have_text("Bloom")
    owner.locator("#experience").click()
    try:
        owner.wait_for_function("() => !!window.pendingInspection", timeout=15000)
        assert owner.evaluate("window.pendingInspection") == {
            "id": own["id"], "assists": private["tactics"]["assists"]
        }
        expect(owner.locator(".xp-empty")).to_have_text("Checking your save…")
        expect(owner.locator(".xp-totals dd").first).to_have_text("50")
        capture(owner, "xp-pending")
    finally:
        owner.evaluate("window.releaseInspection()")
    expect(owner.locator(".xp-awards li")).to_contain_text("Ivory Castellan", timeout=15000)
    assert len(writes) == 1 and writes[0].url.endswith("/world/act")
    owner.keyboard.press("Escape")
    expect(owner.locator(".hero-record")).to_have_count(0)
    expect(owner.locator("#copy")).not_to_contain_text("Ivory Castellan")
    assert not errors, errors
    print("Guest: XP gained · +50 XP · Level 2, rev 0, kills 0. Captain: Victory · +100 XP · Level 3.")
    browser.close()
