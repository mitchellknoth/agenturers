"""Watch the original ending and the adjacent choice on the same disposable save."""
import json
import os
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sample = json.load(sys.stdin)
origin = sample["origin"]
assert urlsplit(origin).hostname == "127.0.0.1"
win, choice = sample["win"], sample["choice"]
assert choice == win + 1
address = origin + "/?watch=" + sample["id"]
fight = address + f"#scene={win-1}-{win}"
latest = fight + f"~{choice}"
sigil = sample["sigil"].title()
line = {"Ember": "Light the way.", "Stone": "I’ll go first.", "Bloom": "Catch your breath."}[sigil]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport=dict(width=320, height=568), reduced_motion="reduce", has_touch=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if r.method != "GET"
            and r.url != origin + "/world/watch" else None)
    find = page.locator

    def end(link):
        page.goto("about:blank")
        page.goto(link)
        expect(find("#play")).to_be_focused(timeout=15000)
        expect(find("#play")).to_have_text("Play")
        expect(find("#replayMode")).to_have_text("Scene")
        for _ in range(5):
            if find("#advance").is_disabled():
                break
            find("#advance").tap()
        expect(find("#advance")).to_be_disabled()
        expect(find("#subject")).to_have_text("Scripted dialogue")
        assert not errors, errors

    end(fight)
    expect(find("#caption")).to_have_text("Oh… still standing.")
    expect(find("#decision")).to_have_text("Ironwright" if sigil == "Stone" else "Marshal")
    expect(find("#sceneGain")).to_have_text("Captain +25 XP · Level 2")
    find("#leaveScene").press("Enter")
    expect(find("#seek")).to_have_value(str(win))

    end(latest)
    expect(find("#caption")).to_have_text(sigil + ". " + line)
    expect(find("#decision")).to_have_text("Marshal")
    expect(find("#sceneMove")).to_have_text("Captain · MCP · " + sigil)
    expect(find("#sceneGain")).to_have_text("Level 2 · 50 XP")
    spoken = find("#seek").get_attribute("aria-valuetext")
    assert all(part in spoken for part in ("Marshal", line, "50 XP", sigil))
    assert all(part not in spoken for part in ("guest", "Ironwright", "+25", sample["id"]))
    for w, h in [(320, 568), (568, 280), (1280, 720)]:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_function("view.width === innerWidth && view.height === innerHeight")
        assert page.evaluate("""() => {
            const ids = ['decision', 'caption', 'sceneContext', 'transport']
            const bounds = ids.map(id => document.getElementById(id).getBoundingClientRect())
            return bounds.every((b, i) => b.width && b.height && b.left >= -1 && b.right <= innerWidth + 1 &&
              b.bottom <= innerHeight + 1 && (!i || bounds[i-1].bottom <= b.top + 1))
        }"""), (w, h)
    find("#back").click()
    expect(find("#caption")).to_contain_text("Captain +25 XP")
    find("#advance").press("Enter")
    expect(find("#caption")).to_have_text(sigil + ". " + line)
    find("#leaveScene").press("Enter")
    expect(find("#openJournal")).to_be_focused()
    expect(find("#seek")).to_have_value(str(choice))
    expect(find("#caption")).to_have_text("Attune · " + sigil)
    find("#openJournal").press("Enter")
    expect(find("#chooseScene")).to_have_value(latest)
    page.keyboard.press("Escape")
    find("#live").click()
    expect(find("#cinema")).to_be_hidden()
    assert not errors, errors
    print(sigil, "· both links, actor credit, three layouts, replay and live return passed")
    browser.close()
