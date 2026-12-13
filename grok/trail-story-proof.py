"""Exercise an actual party and spectator between fights in an empty loopback world."""

import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.getenv("WORLD_URL", "http://127.0.0.1:4173")
if urlsplit(origin).hostname not in ("localhost", "127.0.0.1"):
    raise ValueError("Use a new loopback world")
out = Path(os.environ["TRAIL_PROOF"]) if os.getenv("TRAIL_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_BIN"), args=["--enable-unsafe-swiftshader"]
    )
    api = pw.request.new_context(base_url=origin)
    errors, writes = [], []

    def player(state, token=None, size=(1280, 720), quiet=False, clock=False):
        storage = None
        if token:
            storage = {
                "cookies": [],
                "origins": [
                    {"origin": origin, "localStorage": [{"name": "frontier:Marshal", "value": token}]}
                ],
            }
        p = browser.new_page(
            storage_state=storage,
            has_touch=True,
            is_mobile=True,
            reduced_motion="reduce" if quiet else "no-preference",
            viewport={"width": size[0], "height": size[1]},
        )
        p.set_default_timeout(15000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on(
            "console",
            lambda c: (
                errors.append(c.text[:300])
                if c.type == "error" or "3D unavailable" in c.text or "INVALID_OPERATION" in c.text
                else None
            ),
        )
        p.on(
            "request",
            lambda r: (
                writes.append(urlsplit(r.url).path)
                if r.method != "GET" and urlsplit(r.url).path not in ("/world/look", "/world/watch")
                else None
            ),
        )
        if clock:
            p.add_init_script("""{
              const raf = window.requestAnimationFrame.bind(window)
              let t = 2000, calls = 0
              window.requestAnimationFrame = f => raf(() => f(t))
              window.step = (dt=70) => new Promise(done => {
                t += dt
                raf(() => raf(() => done(calls)))
              })
              const proto = WebGL2RenderingContext.prototype
              for (const name of ['drawArrays', 'drawElements']) {
                const draw = proto[name]
                proto[name] = function(...args) {
                  calls++
                  return draw.apply(this, args)
                }
              }
            }""")
        p.goto(origin if token else origin + "/?watch=" + state["self"]["id"])
        if token:
            p.locator("#join").tap()
        expect(p.locator("#company")).to_be_visible()
        return p

    def capture(p, name):
        p.wait_for_timeout(620)
        assert not errors and not writes, (errors, writes)
        if out:
            p.screenshot(path=out / (name + ".jpg"), quality=95)

    def act(state, auth, action, **options):
        sleep(state["tactics"]["cooldownMs"] / 1000 + 0.03)
        r = api.post(
            "/world/act", headers=auth, data=dict(rev=state["self"]["rev"], action=action, **options)
        )
        assert r.ok, (action, r.status)
        return r.json()

    def start(p, title):
        f = p.locator
        f("#company").tap()
        expect(f("#townStory")).to_have_count(0)
        expect(f("#trailStory")).to_have_text("Trail talk · " + title)
        f("#trailStory").tap()
        expect(f("#sceneName")).to_have_text(title)
        expect(f("#nextLine")).to_be_focused()
        assert f("#game").evaluate("el=>el.inert")

    def read(p, title, actors, prefix):
        start(p, title)
        for i, name in enumerate(actors):
            expect(p.locator("#speaker")).to_have_text(name)
            expect(p.locator("#lineNumber")).to_have_text(f"{i + 1} / {len(actors)}")
            capture(p, prefix + "-" + str(i))
            if i == 0:
                p.keyboard.press("m")
                p.keyboard.press("1")
                expect(p.locator("#panel")).not_to_be_visible()
            p.keyboard.press("Enter")
        expect(p.locator("#story")).not_to_be_visible()
        expect(p.locator("#company")).to_be_focused()
        assert not p.locator("#game").evaluate("el=>el.inert")
        print(prefix, title, "→", ", ".join(actors), flush=True)

    party = ["Marshal", "Pathfinder", "Runekeeper", "Glasswing"]
    s = api.post("/world/join", data=dict(name=party[0], role="warden", party=party[1:])).json()
    token = s.pop("token")
    auth = {"authorization": "Bearer " + token}
    s = act(s, auth, "move", x=-10, z=-8)
    assert not s["town"] and not s["battle"] and not s["self"]["kills"]
    p = player(s, token)
    read(p, "Blink Twice", party, "first")
    # Restart the speaker, escape and return to the same captain.
    start(p, "Blink Twice")
    p.locator("#repeatLine").tap()
    expect(p.locator("#lineNumber")).to_have_text("1 / 4")
    p.keyboard.press("Escape")
    expect(p.locator("#company")).to_be_focused()
    p.close()
    # Keep a spectator on the last line. A motion preference switch
    # mid-blink must repaint the open-eyed pose without a resize or tap.
    still = player(s, size=(320, 568), clock=True)
    def step(ms=70):
        return still.evaluate("ms => window.step(ms)", ms)
    start(still, "Blink Twice")
    play = still.locator("#playStory")
    play.press("Enter")
    step()
    # A tab that was hidden for a minute resumes the same line.
    still.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    step(60000)
    expect(still.locator("#speaker")).to_have_text(party[0])
    for name in party[1:]:
        step(6500)
        expect(still.locator("#speaker")).to_have_text(name)
    # Render through the final line and the first idle blink. A single
    # jump leaves scene setup invalidations that can hide a missed redraw.
    for _ in range(52):
        step(140)
    step(75)
    expect(play).to_have_text("Play all")
    expect(still.locator("#nextLine")).to_have_text("Finish")
    if out:
        still.screenshot(path=out / "held-blink.jpg", quality=95)
    before = step(0)
    still.emulate_media(reduced_motion="reduce")
    expect(play).to_be_hidden()
    after = step(250)
    if out:
        still.screenshot(path=out / "motion-still.jpg", quality=95)
    settled = step(250)
    assert after > before and settled == after, (before, after, settled)
    print("Reduced motion redrew and settled on the final line", before, after, settled, flush=True)
    still.close()
    view = player(s, size=(390, 844))
    start(view, "Blink Twice")
    with view.expect_request("**/world/watch"):
        view.locator("#nextLine").tap()
    expect(view.locator("#speaker")).to_have_text("Pathfinder")
    view.locator("#playStory").tap()
    expect(view.locator("#playStory")).to_have_text("Stop")
    # Return to camp on a real spectator poll. The old animation must go away.
    s = act(s, auth, "move", x=0, z=0)
    assert s["town"] == "Cinderwatch"
    expect(view.locator("#story")).to_be_hidden(timeout=9000)
    view.locator("#company").tap()
    expect(view.locator("#townStory")).to_have_count(1)
    expect(view.locator("#trailStory")).to_have_count(0)
    view.keyboard.press("Escape")
    view.close()
    s = act(s, auth, "move", x=16, z=-12)
    assert s["battle"]["target"] == "e-0"
    s = act(s, auth, "mark", target="e-0")
    for _ in range(4):
        if not s["battle"]:
            break
        s = act(s, auth, "strike", target="e-0")
    assert s["self"]["kills"] == 1 and not s["battle"]
    s = act(s, auth, "move", x=0, z=0)
    s = act(s, auth, "move", x=-10, z=-8)
    assert not s["town"] and not s["battle"]
    p = player(s, token, size=(390, 844))
    read(p, "The Far Bank", party, "won")
    p.close()
    # The party walks into a second encounter while the audience is reading.
    view = player(s, size=(320, 568), quiet=True)
    start(view, "The Far Bank")
    expect(view.locator("#repeatLine")).to_be_hidden()
    capture(view, "quiet")
    enemy = next(e for e in s["enemies"] if e["id"] == "e-2")
    s = act(s, auth, "move", x=enemy["x"], z=enemy["z"])
    assert s["battle"]["target"] == "e-2"
    expect(view.locator("#story")).to_be_hidden(timeout=9000)
    expect(view.locator("#turn")).to_contain_text("Turn 1")
    view.locator("#company").tap()
    expect(view.locator("#trailStory")).to_have_count(0)
    view.close()
    # Let the actual counters lower HP below a third. No world fixtures are edited.
    while s["self"]["hp"] * 3 > s["self"]["maxHp"]:
        previous = s["self"]["hp"]
        s = act(s, auth, "guard")
        assert 0 < s["self"]["hp"] < previous
    print("Win and injury", s["self"]["kills"], s["self"]["hp"], s["self"]["maxHp"], flush=True)
    s = act(s, auth, "flee")
    s = act(s, auth, "move", x=-10, z=-8)
    assert not s["town"] and not s["battle"]
    view = player(s, size=(568, 320))
    read(view, "One Minute", party, "rest")
    view.close()
    check = api.post("/world/look", data={}, headers=auth).json()
    assert s["self"] == check["self"] and s["party"] == check["party"]
    solo = api.post("/world/join", data=dict(name=party[0], role="warden", party=[])).json()
    token = solo.pop("token")
    solo = act(solo, {"authorization": "Bearer " + token}, "move", x=-10, z=-8)
    p = player(solo, token, size=(320, 568))
    read(p, "Blink Twice", ["Marshal", "Marshal"], "solo")
    p.close()
    assert not errors and not writes, (errors, writes)
    print("Real win, injury, solo and spectator interruptions. No browser writes.")
    browser.close()
