"""Record an actual shared-turn queue on a fresh local Worker."""

import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = os.environ["WORLD_URL"]
assert urlsplit(url).hostname == "127.0.0.1"
out = Path(os.environ["WATCHFIRE_VIEW"])
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_BIN"), args=["--enable-unsafe-swiftshader"]
    )
    errors = []
    phone = bool(os.getenv("WATCHFIRE_PHONE"))
    rec = bool(os.getenv("WATCHFIRE_VIDEO"))
    reduced = bool(os.getenv("WATCHFIRE_REDUCED"))
    viewer = browser.new_page(
        viewport=dict(width=390 if phone else 1280, height=844 if phone else 720),
        reduced_motion="reduce" if reduced else "no-preference",
    )
    viewer.on(
        "console",
        lambda msg: (
            errors.append(msg.text)
            if msg.type == "error"
            and "favicon" not in msg.text
            and "404" not in msg.text
            else None
        ),
    )
    viewer.on("pageerror", lambda e: errors.append(str(e)))
    viewer.clock.install()
    viewer.goto(url + "/?watch=" + os.environ["WATCHFIRE_CAPTAIN"])
    expect(viewer.locator("#turn")).to_contain_text("Turn 3")
    now_ms = viewer.evaluate("Date.now()")
    viewer.clock.pause_at(datetime.fromtimestamp((now_ms + 1200) / 1000, timezone.utc))
    viewer.evaluate("""() => {
      window.contacts = [];
      window.cues = [];
      const beat = document.querySelector('#beat');
      new MutationObserver(() => {
        const active = document.querySelector('#company .acting');
        cues.push([beat.textContent, active?.title, document.querySelector('#fighter').dataset.performer]);
      }).observe(beat, {childList:true});
      new MutationObserver(records => {
        for (const {addedNodes} of records) for (const node of addedNodes) {
          if (node.tagName === 'B') contacts.push([performance.now(), node.textContent]);
        }
      }).observe(document.querySelector('#labels'), {childList:true});
    }""")
    viewer.evaluate(
        "() => Promise.all(document.querySelector('.encounter-curtain').getAnimations({subtree:true}).map(a=>a.finished))"
    )
    viewer.clock.run_for(1152)
    print("READY", flush=True)
    command = input()
    assert command == "STEP"
    with viewer.expect_response("**/world/watch"):
        viewer.clock.fast_forward(3100)
    expect(viewer.locator("#turn")).to_contain_text("Turn 7")
    start = viewer.evaluate("performance.now()")
    duration = 5952
    for f, elapsed in enumerate(range(0, duration, 32)):
        if rec or f in (
            0,
            6,
            11,
            17,
            21,
            25,
            30,
            44,
            54,
            66,
            80,
            95,
            110,
            124,
            130,
            136,
            140,
            144,
            148,
            152,
            156,
            160,
            166,
            174,
        ):
            viewer.screenshot(path=out / f"frame-{f:04d}.jpg", quality=93)
        viewer.clock.run_for(32)
    assert not errors, errors
    cues = viewer.evaluate("cues")
    print("Cues", cues, flush=True)
    contacts = viewer.evaluate("contacts")
    print("Impact time and damage", [(t - start, x) for t, x in contacts], flush=True)
    expected = [
        "Pathfinder · Flare",
        "Counter → Pathfinder",
        "Runekeeper · Strike",
        "Counter → Runekeeper",
        "Marshal · Strike",
        "Counter → Marshal",
        "Ironwright · Shelter",
        "Counter → Ironwright",
    ]
    if not reduced:
        assert [c[0] for c in cues] == expected
        for label, rail, portrait in cues:
            assert rail.split(" · ")[0] == portrait and portrait in label
    else:
        assert not cues
    assert [x for _, x in contacts] == ["−3", "−16", "−9", "−18", "−9", "−3"], contacts
    if not reduced:
        assert all(b[0] - a[0] >= 350 for a, b in zip(contacts, contacts[1:])), contacts
    expect(viewer.locator("#beat")).to_be_hidden()
    expect(viewer.locator("#company .acting")).to_have_attribute(
        "title", "Pathfinder · Bot assigned"
    )
    # Seek via the real history controls. The same Guard is staged against
    # the historical enemy with no reliance on the current lesson or turn.
    viewer.locator("#replay").press("Enter")
    seek = viewer.locator("#seek")
    expect(seek).to_be_visible()
    for offset, name in [(3, "Flare"), (0, "Shelter")]:
        seek.evaluate(
            """(el,k)=>{el.value=Number(el.max)-k;el.dispatchEvent(new Event('input'))}""",
            offset,
        )
        viewer.clock.run_for(320)
        expect(viewer.locator("#caption")).to_contain_text(name)
        viewer.screenshot(path=out / ("replay-" + name + ".jpg"), quality=91)
        viewer.clock.run_for(464)
        expect(viewer.locator("#caption")).to_contain_text("−3 HP")
    viewer.locator("#live").press("Enter")
    expect(viewer.locator("#turn")).to_contain_text("Turn 7")
    assert not errors, errors
    print("Replay Flare + Shelter, live turn 7", flush=True)
    browser.close()
