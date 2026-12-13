"""Exercise the shipped scene on a local Worker. Opening Talk never enters the world."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = os.getenv("WORLD_URL", "http://127.0.0.1:4173")
if urlsplit(url).hostname not in ("127.0.0.1", "localhost"):
    raise ValueError("Use a loopback world")
out = Path(os.environ["DIALOGUE_PROOF"]) if os.getenv("DIALOGUE_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 550, "height": 320}, has_touch=True)
    page.set_default_timeout(9000)
    errors, requests, violations = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda c: errors.append(c.text[:400]) if c.type == "error" else None)
    page.on("request", lambda r: requests.append(r.method) if r.method != "GET" else None)
    find = page.locator
    keys = page.keyboard

    def capture(name):
        page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        if out:
            page.screenshot(path=out / (name + ".jpg"), quality=94)
        assert not errors, errors

    def check_controls(parent):
        # Sampling the middle alone misses the edges covered by another button.
        broken = find(parent).evaluate("""section => [...section.querySelectorAll('button')]
          .filter(el => el.offsetWidth && !el.disabled).filter(el => {
            const r = el.getBoundingClientRect()
            return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight ||
              ![r.left+4,r.right-4].every(x =>
                 document.elementFromPoint(x,r.top+r.height/2)?.closest('button') === el)
          }).map(el => el.id || el.textContent)""")
        if broken:
            violations.append((page.viewport_size, parent, broken))
        if parent == "#story" and find("#playStory").is_visible():
            assert find("#lineNumber").evaluate("""el => {
              const left = document.querySelector('#playStory').getBoundingClientRect()
              const right = document.querySelector('#nextLine').getBoundingClientRect()
              const label = document.createRange()
              label.selectNodeContents(el)
              const text = label.getBoundingClientRect()
              return text.left - left.right >= 8 && right.left - text.right >= 8
            }"""), page.viewport_size

    page.goto(url)
    page.evaluate("document.fonts.ready")
    find("#inspect").tap()
    find("#closeParty").tap()
    find("#turnRight").tap()
    for width, height in [(550, 320), (320, 568), (390, 844), (560, 320),
                          (640, 320), (730, 390), (1280, 720)]:
        page.set_viewport_size({"width": width, "height": height})
        capture(f"inspect-{width}")
        check_controls("#studio")
        find("#talk").tap()
        expect(find("#speaker")).to_have_text("Marshal")
        expect(find("#nextLine")).to_be_focused()
        capture(f"talk-{width}")
        check_controls("#story")
        keys.press("Escape")
        expect(find("#talk")).to_be_focused()
        expect(find("#closeParty")).to_have_attribute("aria-pressed", "true")

    # On short landscape screens Talk and Next can share a touch target.
    for width, height in [(568, 320), (667, 375)]:
        page.set_viewport_size({"width": width, "height": height})
        rect = find("#talk").bounding_box()
        x, y = rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2
        page.touchscreen.tap(x, y)
        page.touchscreen.tap(x, y)
        if find("#lineNumber").text_content() != "1 / 5":
            violations.append(("Double tap skipped the speaker", width))
        keys.down("Escape")
        try:
            expect(find("#talk")).to_be_focused()
            keys.down("Escape")
            if not find("#studio").is_visible():
                violations.append(("Held Escape left Inspect", width))
                find("#inspect").tap()
                find("#talk").focus()
        finally:
            keys.up("Escape")
    page.set_viewport_size({"width": 1280, "height": 720})
    keys.press("Enter")
    find("#nextLine").tap()
    expect(find("#speaker")).to_have_text("Ironwright")
    find("#repeatLine").focus()
    keys.press("Space")
    expect(find("#lineNumber")).to_have_text("2 / 5")
    page.emulate_media(reduced_motion="reduce")
    expect(find("#repeatLine")).to_be_hidden()
    expect(find("#playStory")).to_be_hidden()
    if page.evaluate("document.activeElement.id") != "nextLine":
        violations.append("Replay lost focus on motion change")
        find("#nextLine").focus()
    for speaker in ["Pathfinder", "Runekeeper", "Marshal"]:
        keys.press("Enter")
        expect(find("#speaker")).to_have_text(speaker)
    expect(find("#nextLine")).to_have_text("Finish")
    keys.down("Enter")
    try:
        expect(find("#talk")).to_be_focused()
        keys.down("Enter")
        if find("#story").is_visible():
            violations.append("Held Enter reopened Talk")
            keys.press("Escape")
    finally:
        keys.up("Enter")
    keys.press("Enter")
    expect(find("#lineNumber")).to_have_text("1 / 5")
    find("#endScene").tap()
    expect(find("#talk")).to_be_focused()
    # The rehearsals are an offline preview. Restore the exact story
    # beat after switching back, even when a companion had the line.
    switch = find("#switchLines")
    takes = ["Standard", "Measured", "Bold", "Guard", "Mark", "Rest", "Shelter", "Flare", "Ember", "Stone", "Bloom"]

    def title(mode):
        return ("Strike · " if mode in takes[:3] else "Action · " if mode in takes[3:6] else "Lesson · " if mode in takes[6:8] else "Sigil · ") + mode

    for w,h in [(320,568),(390,844),(550,320),(560,280),(568,280),(720,400),(844,280),(1280,720)]:
        page.set_viewport_size({"width":w,"height":h})
        find("#talk").press("Enter")
        expect(switch).to_have_text("Battle lines")
        check_controls("#story")
        find("#nextLine").press("Enter")
        previous=find("#words").inner_text()
        expect(find("#speaker")).to_have_text("Ironwright")
        if w==320:
            capture("choice-320")
        switch.tap()
        expect(find("#nextLine")).to_be_focused()
        for i,mode in enumerate(takes):
            expect(find("#sceneName")).to_have_text(title(mode))
            expect(find("#speaker")).to_have_text("Marshal")
            check_controls("#story")
            assert find("#sceneName").evaluate("""el => {
              const a=el.getBoundingClientRect(), b=document.getElementById('switchLines').getBoundingClientRect()
              return a.right + 4 <= b.left
            }"""),(w,h,mode)
            if i==1:
                capture("preview-"+str(w))
            if i+1 < len(takes):
                keys.press("Enter")
        switch.press("Space")
        expect(find("#speaker")).to_have_text("Ironwright")
        expect(find("#words")).to_have_text(previous)
        expect(find("#lineNumber")).to_have_text("2 / 5")
        keys.press("Escape")
        expect(find("#talk")).to_be_focused()
    page.emulate_media(reduced_motion="no-preference")
    page.set_viewport_size({"width":390,"height":844})
    models=set()
    variants=set()
    for _ in range(13):
        name=find("#model").inner_text()
        models.add(name)
        find("#talk").press("Enter")
        switch.press("Enter")
        for mode in takes:
            expect(find("#sceneName")).to_have_text(title(mode))
            expect(find("#speaker")).to_have_text(name)
            text=find("#words").inner_text()
            assert text and text not in variants,(name,text)
            variants.add(text)
            expect(find("#repeatLine")).to_be_visible()
            if mode=="Bold":
                capture("cast-"+name)
            find("#nextLine").press("Enter")
        expect(find("#talk")).to_be_focused()
        find("#nextModel").press("Enter")
    assert len(variants)==143 and len(models)==13
    print("143 pilot performances, eight layouts, restored companion line, no world entry.")
    find("#leaveStudio").click()
    expect(find("#inspect")).to_be_focused()
    for model,mode in [("Marshal","measured"),("Runekeeper","bold"),("Goldveil","standard"),("Marshal","stone"),
                       ("Astrolabe","guard"),("Goldveil","mark"),("Thorn","rest"),
                       ("Ironwright","shelter"),("Herald","flare")]:
        page.goto("about:blank")
        page.goto(url+"#lines="+model+"/"+mode)
        expect(find("#speaker")).to_have_text(model)
        expect(find("#sceneName")).to_have_text(title(mode.title()))
        expect(find("#nextLine")).to_be_focused()
        capture("direct-"+model+"-"+mode)
        keys.press("Escape")
        expect(find("#model")).to_have_text(model)
        expect(find('[data-detail="face"]')).to_have_attribute("aria-pressed","true")
    for fragment in ("#lines=constructor/bold","#lines=Marshal/whatever","#lines=Marshal/bold&join=1",
                     "#lines=Marshal/guard?","#lines=Thorn/rest&join=1",
                     "#story=constructor","#story=Marshal/guard","#story=Marshal&join=1"):
        page.goto("about:blank")
        page.goto(url+fragment)
        expect(find("#inspect")).to_be_visible()
        expect(find("#story")).to_be_hidden()
    # Only an explicit story link plays the whole bridge scene on arrival.
    # Wait for the real end, then check both returning focus and a manual reopening.
    page.goto("about:blank")
    page.goto(url+"#story=Marshal")
    auto = find("#playStory")
    expect(auto).to_have_text("Stop")
    expect(find("#nextLine")).to_be_focused()
    expect(find("#speaker")).to_have_text("Marshal")
    expect(find("#speaker")).to_have_text("Pathfinder", timeout=17000)
    expect(find("#words")).to_contain_text("licking my chin")
    capture("bridge-reveal")
    expect(auto).to_have_text("Play all", timeout=26000)
    expect(find("#nextLine")).to_have_text("Finish")
    find("#nextLine").press("Enter")
    expect(find("#talk")).to_be_focused()
    find("#talk").press("Enter")
    expect(auto).to_have_text("Play all")
    expect(find("#lineNumber")).to_have_text("1 / 5")
    page.emulate_media(reduced_motion="reduce")
    page.goto("about:blank")
    page.goto(url+"#story=Thorn")
    expect(auto).to_be_hidden()
    expect(find("#speaker")).to_have_text("Thorn")
    expect(find("#nextLine")).to_be_focused()
    find("#nextLine").press("Enter")
    find("#nextLine").press("Enter")
    expect(find("#words")).to_contain_text("licking my chin")
    capture("bridge-still")
    page.emulate_media(reduced_motion="no-preference")
    expect(auto).to_have_text("Play all")
    keys.press("Escape")
    expect(find("#talk")).to_be_focused()
    print("Direct bridge performance, final hold and manual motion preference passed.")
    # Run all eleven readings on the real scene clock from a direct link.
    # The last cut must stay put. Nothing can finish a conversation for us.
    page.goto("about:blank")
    page.goto(url+"#lines=Marshal/measured")
    auto = find("#playStory")
    expect(auto).to_have_text("Play all")
    auto.press("Enter")
    expect(auto).to_have_text("Stop")
    expect(find("#sceneName")).to_have_text("Strike · Standard")
    expect(find("#sceneName")).to_have_text("Strike · Measured",timeout=12000)
    capture("auto-phone")
    for mode in takes[2:]:
        expect(find("#sceneName")).to_have_text(title(mode),timeout=12000)
    expect(auto).to_have_text("Play all",timeout=12000)
    expect(auto).to_be_focused()
    expect(find("#nextLine")).to_have_text("Finish")
    expect(find("#story")).to_be_visible()
    # The label changes under a held key or touch. A single release
    # must never close the story or start a whole new conversation.
    page.set_viewport_size({"width": 320, "height": 568})
    advance = find("#nextLine")
    auto.press("Enter")
    expect(find("#lineNumber")).to_have_text("8 / 11", timeout=40000)
    expect(find("#lineNumber")).to_have_text("10 / 11", timeout=12000)
    advance.focus()
    keys.down("Space")
    expect(advance).to_have_text("Finish", timeout=12000)
    keys.up("Space")
    expect(find("#story")).to_be_visible()
    expect(advance).to_be_focused()
    expect(auto).to_have_text("Play all")
    auto.tap()
    expect(find("#lineNumber")).to_have_text("9 / 11", timeout=43000)
    expect(find("#lineNumber")).to_have_text("11 / 11", timeout=12000)
    expect(auto).to_have_text("Stop")
    touch = page.context.new_cdp_session(page)
    point = auto.evaluate("""el => {
      el.addEventListener('click', e => { if (e.isTrusted) el.dataset.released = 'yes' }, {once: true})
      const {x, y, width, height} = el.getBoundingClientRect()
      return {x: x + width / 2, y: y + height / 2}
    }""")
    touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
    expect(auto).to_have_text("Play all", timeout=12000)
    touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    touch.detach()
    expect(auto).to_have_attribute("data-released", "yes")
    expect(find("#lineNumber")).to_have_text("11 / 11")
    expect(auto).to_have_text("Play all")
    print("Held Next and Stop kept their original meaning across the cut.")
    auto.tap()
    expect(find("#lineNumber")).to_have_text("1 / 11")
    find("#repeatLine").press("Enter")
    expect(auto).to_have_text("Play all")
    auto.press("Enter")
    find("#nextLine").press("Enter")
    expect(auto).to_have_text("Play all")
    expect(find("#lineNumber")).to_have_text("2 / 11")
    auto.press("Enter")
    switch.press("Enter")
    expect(auto).to_have_text("Play all")
    expect(find("#sceneName")).to_have_text("Under the Bridge")
    auto.press("Enter")
    page.emulate_media(reduced_motion="reduce")
    expect(auto).to_be_hidden()
    expect(find("#nextLine")).to_be_focused()
    page.emulate_media(reduced_motion="no-preference")
    expect(auto).to_be_visible()
    expect(auto).to_have_text("Play all")
    expect(find("#lineNumber")).to_have_text("1 / 5")
    auto.press("Enter")
    expect(auto).to_have_text("Stop")
    auto.press("Space")
    expect(auto).to_have_text("Play all")
    auto.press("Enter")
    keys.press("Escape")
    expect(find("#talk")).to_be_focused()
    find("#talk").press("Enter")
    expect(auto).to_have_text("Play all")
    expect(find("#lineNumber")).to_have_text("1 / 5")
    print("Play all, final hold, manual overrides, motion preference and focus passed.")
    assert not errors and not requests, (errors, requests)
    print("Layout, focus and interruption findings", violations)
    assert not violations, violations
    browser.close()
