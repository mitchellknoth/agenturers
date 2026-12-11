"""Download and reimport the approved artifacts through the real file picker."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    for width in (1280, 360):
        page = browser.new_page(viewport={"width": width, "height": 800})
        page.set_default_timeout(3000)
        page.goto(os.getenv("QUEST_URL", "http://127.0.0.1:4175") + "/import.html")
        page.get_by_role("button",name="Try Paper Finch").click()
        page.get_by_label("Primary class").select_option("Defense")
        page.get_by_role("button",name="Approve privately").click()
        page.get_by_role("button",name="Try this card").click()
        page.locator("#guard").click()
        def download(label):
            with page.expect_download() as event:
                page.get_by_role("link",name=label).click()
            file = event.value
            return dict(name=file.suggested_filename, mimeType="application/octet-stream",
                        buffer=Path(file.path()).read_bytes())
        neutral = download("Download JSON")
        native = download("Download SKILL.md")
        recipe = json.loads(neutral["buffer"])
        assert recipe["primaryClass"] == "Defense"
        expect(page.locator("#export-info")).to_contain_text("paper-finch")
        if os.getenv("PROOF_DIR"):
            page.locator("#exports").scroll_into_view_if_needed()
            page.screenshot(path=os.path.join(os.environ["PROOF_DIR"],f"export-{width}.png"))
        page.locator("#file").set_input_files(neutral)
        expect(page.locator("#exports")).to_be_hidden()
        expect(page.locator("#move")).to_contain_text("guard")
        assert json.loads(page.locator("#manifest").text_content()) == recipe
        page.locator("#file").set_input_files(native)
        expect(page.locator("#card-name")).to_have_text("paper-finch")
        expect(page.locator("#move")).to_contain_text("mark")
        assert json.loads(page.locator("#manifest").text_content())["templateId"] == recipe["templateId"]
        page.close()
        print(f"PASS portable downloads and reimport at {width}px")
    browser.close()
