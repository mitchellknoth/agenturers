"""Browser timing checks shared by the local world journey and its focused proof."""
from math import hypot

from playwright.sync_api import expect


def finish_on_arrival(visitor, hunt, reach, finish):
    """Land the final blow just before workerd handles the visitor's last travel step."""
    def arriving(request):
        if not request.url.endswith("/world/act"):
            return False
        body = request.post_data_json
        return (body["action"] == "move" and
                hypot(body["x"] - hunt["x"], body["z"] - hunt["z"]) <= reach - 1 + 0.001)

    def dispatch(route):
        if arriving(route.request):
            finish()
        route.continue_()

    visitor.route("**/world/act", dispatch)
    try:
        with visitor.expect_response(lambda response: arriving(response.request), timeout=30000) as arrival:
            visitor.locator(".hunt").first.click()
        assert arrival.value.ok
        arrived = arrival.value.json()
        guardian = next(e for e in arrived["enemies"] if e["id"] == hunt["id"])
        assert guardian["hp"] == 0 and guardian["respawnMs"] > 0
        expect(visitor.locator("#readout")).to_contain_text(f"{hunt['name']} returns")
        expect(visitor.locator('[data-act=strike]')).to_be_disabled()
    finally:
        visitor.unroute("**/world/act", dispatch)


def check_sigil_resume(browser, url, storage, saved):
    """Run the owner page's cooldown timer without allowing its next look poll to unlock it."""
    remaining = saved["tactics"]["cooldownMs"]
    assert remaining > 0 and not saved["tactics"]["legalActions"]
    assert saved["self"]["sigil"] == "ember" and "stone" in saved["tactics"]["sigils"]
    context = browser.new_context(storage_state=storage, viewport={"width": 390, "height": 844},
                                  has_touch=True)
    try:
        player = context.new_page()
        errors, looks = [], []
        player.on("pageerror", lambda err: errors.append(str(err)))
        player.clock.install(time="2025-01-01T00:00:00Z")
        player.clock.pause_at("2025-01-01T00:01:00Z")

        def look(route):
            looks.append(route.request)
            route.fulfill(json=saved)

        player.route("**/world/look", look)
        player.goto(url)
        player.locator("#next").evaluate("b => b.click()")
        assert player.locator("#join").inner_text() == "Resume"
        player.locator("#join").evaluate("b => b.click()")
        expect(player.locator("#hero")).to_have_text(saved["self"]["name"])
        player.locator("#sigils").evaluate("b => b.click()")
        player.locator('#seals [data-sigil="stone"]').evaluate("b => b.click()")
        confirm = player.locator("#attune")
        assert confirm.inner_text() == "Attune to Stone" and confirm.is_disabled()
        player.clock.fast_forward(remaining - 1)
        assert confirm.is_disabled()
        # Keep the original 1.6 s budget in browser time, before the 2.2 s poll.
        player.clock.fast_forward(1600 - (remaining - 1))
        assert confirm.is_enabled()
        assert player.locator("#sigilName").inner_text() == "Ember"
        assert len(looks) == 1 and not errors, errors
    finally:
        context.close()


if __name__ == "__main__":
    import os
    from time import sleep
    from urllib.parse import urlsplit
    from playwright.sync_api import sync_playwright

    url = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
    assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                     args=["--enable-unsafe-swiftshader"])
        api = pw.request.new_context(base_url=url)
        joined = api.post("/world/join", data={"name": "Ironwright", "role": "warden"})
        assert joined.ok
        state = joined.json()
        token = state.pop("token")

        def act(action, **extra):
            global state
            sleep(state["tactics"]["cooldownMs"] / 1000)
            result = api.post("/world/act", headers={"authorization": "Bearer " + token},
                              data={"action": action, "rev": state["self"]["rev"], **extra})
            assert result.ok, result.status
            state = result.json()

        hunt = state["hunts"][0]
        for _ in range(5):
            if any(e["id"] == hunt["id"] and e["inRange"] for e in state["enemies"]):
                break
            act("move", x=hunt["x"], z=hunt["z"])
        for _ in range(10):
            foe = next(e for e in state["enemies"] if e["id"] == hunt["id"])
            if foe["forecast"]["strikeDamage"] == foe["hp"]:
                break
            act("strike", target=hunt["id"])
        assert foe["hp"] > 0 and foe["forecast"]["strikeDamage"] == foe["hp"]

        visitor = browser.new_page(reduced_motion="reduce")
        visitor.goto(url)
        with visitor.expect_response("**/world/join") as joining:
            # This visitor travels outside encounter mode, like the legacy visitor in world-proof.
            visitor.route("**/world/join", lambda route: route.continue_(
                post_data='{"name":"Marshal","role":"warden"}'), times=1)
            visitor.locator("#join").click()
        visitor.locator("#ledger").click()
        finish_on_arrival(visitor, hunt, joining.value.json()["tactics"]["reach"],
                          lambda: act("strike", target=hunt["id"]))
        expect(visitor.locator("#target")).to_contain_text(hunt["name"], timeout=30000)
        expect(visitor.locator('[data-act=strike]')).to_be_enabled()
        visitor.close()
        assert state["hunts"][0]["earned"]
        print("Visitor saw the fallen guardian and could strike again after its respawn.", flush=True)
        while state["self"]["hp"] < state["self"]["maxHp"]:
            act("rest")
        act("attune", sigil="ember")
        storage = {"cookies": [], "origins": [{"origin": url, "localStorage": [
            {"name": "frontier:Ironwright", "value": token}]}]}
        check_sigil_resume(browser, url, storage, state)
        print("Resumed sigil selection stayed locked before expiry and enabled before a second inspection.")
        browser.close()
