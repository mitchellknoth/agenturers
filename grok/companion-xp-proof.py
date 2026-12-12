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
    assert not errors, errors
    print("Guest: XP gained · +50 XP · Level 2, rev 0, kills 0. Captain: Victory · +100 XP · Level 3.")
    browser.close()
