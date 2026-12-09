"""Run against the local proof server with QUEST_URL and optional CHROMIUM_BIN."""
import json
import os
from playwright.sync_api import expect, sync_playwright

url = os.getenv("QUEST_URL", "http://127.0.0.1:4175")
marker = "private-canary-291"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    for width in (1280, 360):
        page = browser.new_page(viewport={"width": width, "height": 800})
        page.set_default_timeout(3000)
        page.goto(url)
        page.get_by_role("link", name="Bring an agent").click()
        page.wait_for_load_state("networkidle")
        requests, logs, errors = [], [], []
        page.on("request", lambda r: requests.append((r.url, r.post_data)))
        page.on("console", lambda msg: logs.append(msg.text))
        page.on("pageerror", lambda err: errors.append(str(err)))
        beacons = []
        page.expose_binding("observeBeacon", lambda _, target: beacons.append(target))
        page.evaluate("() => { navigator.sendBeacon = target => { window.observeBeacon(target); return true } }")
        page.get_by_role("button", name="Try Paper Finch").click()
        card = page.locator("#card")
        approve = page.get_by_role("button", name="Approve privately")
        expect(card).to_contain_text("Paper Finch")
        expect(page.locator("#transfer")).to_contain_text("reminders")
        source = page.get_by_label("Reusable instructions", exact=True)
        source.fill(marker)
        expect(card).to_be_hidden()
        page.get_by_role("button", name="Preview paste").click()
        expect(card).to_contain_text("Imported agent")
        page.get_by_label("Name", exact=True).fill("Field Finch")
        page.get_by_label("Summary", exact=True).fill("Protect the flock.")
        expect(card).to_contain_text("guard")
        page.get_by_label("Primary class").select_option("Offense")
        expect(card).to_contain_text("strike")
        approved = "() => import('./import.mjs').then(module => module.getApprovedCard())"
        assert page.evaluate(approved) is None
        approve.click()
        projection = page.evaluate(approved)
        assert set(projection) == {"templateId", "revision", "rulesVersion", "name", "primaryClass",
                                   "classReason", "move", "stats"}
        assert projection["name"] == "Field Finch" and projection["move"] == "strike"
        assert marker not in json.dumps(projection)
        expect(page.get_by_role("status")).to_contain_text("Approved")
        picker = page.get_by_label("Choose one file")
        recipe = dict(schemaVersion="0.1", templateId="field-finch", name="Required\nFinch",
                      summary="Sort notes.", instructions=marker, examples=[], provenance={},
                      capabilities=[dict(id="unknown-tool", required=True)])
        def select_file(name, data):
            picker.set_input_files(dict(name=name, mimeType="application/octet-stream", buffer=data))
        select_file("finch.json", json.dumps(recipe).encode())
        expect(card).to_contain_text("Required Finch")
        assert page.evaluate(approved) is None
        expect(page.locator("#transfer")).to_contain_text("Host activation blocked")
        expect(approve).to_be_enabled()
        page.get_by_label("Primary class").select_option("Defense")
        expect(card).to_contain_text("guard")
        approve.click()
        corrected = page.evaluate(approved)
        assert corrected["name"] == recipe["name"] and corrected["templateId"] == recipe["templateId"]
        select_file("SKILL.md", b"---\nname: field-finch\ndescription: Sort notes.\n---\nGroup similar notes.")
        expect(card).to_contain_text("field-finch")
        for name, data in [("finch.json", b"x"*65537), ("SKILL.md", b"\xff"), ("notes.zip", b"text")]:
            select_file(name, data)
            expect(card).to_be_hidden()
            expect(page.get_by_role("status")).to_contain_text("Cannot preview")
        source.fill("password=" + marker)
        page.get_by_role("button", name="Preview paste").click()
        expect(page.get_by_role("status")).to_contain_text("sensitive")
        expect(card).to_be_hidden()
        expect(approve).to_be_disabled()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.goto("about:blank")
        assert not requests and not errors and not beacons, (requests, errors, beacons)
        assert all(marker not in message for message in logs)
        page.close()
        print(f"PASS private import and review at {width}px")
    browser.close()
