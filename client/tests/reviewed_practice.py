"""Run against the local proof server with optional QUEST_URL and CHROMIUM_BIN."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    for width in (1280, 360):
        page = browser.new_page(viewport={"width": width, "height": 800})
        page.set_default_timeout(3000)
        page.goto(os.getenv("QUEST_URL", "http://127.0.0.1:4175") + "/import.html")
        sample = page.get_by_role("button", name="Try Paper Finch")
        approve = page.get_by_role("button", name="Approve privately")
        play = page.get_by_role("button", name="Try this card")
        for role, action, delta in [("Defense","guard","Shield 5"), ("Offense","strike","Boss 17/20"),
                                    ("Utility","mark","Marked")]:
            sample.click()
            page.get_by_label("Primary class").select_option(role)
            expect(page.locator("#move")).to_contain_text(action)
            approve.click()
            play.click()
            expect(page.locator("#cards button")).to_have_count(3)
            own = page.locator("#" + action)
            expect(own).to_contain_text("Paper Finch")
            copy = own.get_attribute("data-copy-id")
            assert copy
            own.click()
            expect(page.locator("#meters")).to_contain_text(delta)
            for _ in range(4):
                if not page.locator("#end").is_visible(): break
                page.locator("#end").click()
            expect(page.locator("#result")).to_contain_text("Defeat")
            play.click()
            assert own.get_attribute("data-copy-id") == copy
            sample.click()
            page.get_by_label("Primary class").select_option(role)
            approve.click()
            play.click()
            assert own.get_attribute("data-copy-id") == copy
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if os.getenv("PROOF_DIR"):
            page.locator("#practice").scroll_into_view_if_needed()
            page.screenshot(path=os.path.join(os.environ["PROOF_DIR"], f"practice-{width}.png"))
        page.close()
        print(f"PASS reviewed practice at {width}px")
    browser.close()
