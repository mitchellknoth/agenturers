"""Set QUEST_URL to the same-origin native Worker with client assets."""
import json
import os
import subprocess
import time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = os.environ["QUEST_URL"]
canary = "private-hosted-instruction-472"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    for keep in [True, False]:
        ctx = browser.new_context(viewport={"width":1280 if keep else 360,"height":820})
        requests, logs = [], []
        ctx.on("request", lambda r: requests.append((r.url, r.post_data or "")))
        ctx.on("console", lambda m: logs.append(m.text))
        review = ctx.new_page()
        review.set_default_timeout(4000)
        review.goto(base + "/import.html")
        review.locator("#source").fill(canary)
        review.locator("#paste").click()
        review.locator("#name").fill("Private board name")
        review.locator("#role").select_option("Defense")
        review.locator("#approve").click()
        if keep: review.get_by_label("Keep the recipe in the match tab").check()
        with review.expect_popup() as popup:
            review.get_by_role("button", name="Open guest match").click()
        board = popup.value
        board.set_default_timeout(6000)
        expect(board.locator("#guard")).to_contain_text("Private board name")
        original = json.loads(review.locator("#manifest").text_content())
        review.locator("#role").select_option("Offense")
        expect(review.locator("#move")).to_contain_text("strike")
        review.locator("#approve").click()
        expect(board.locator("#guard")).to_contain_text("Private board name")
        owned_id = board.locator("#guard").get_attribute("data-copy-id")
        captured = []
        def drop(route):
            captured.append(route.request.post_data_json)
            assert route.fetch().ok
            route.abort()
        board.route("**/commands", drop, times=1)
        board.locator("#guard").click()
        expect(board.locator("#retry")).to_be_visible()
        board.reload()
        expect(board.locator("#meters")).to_contain_text("Shield 5")
        if os.getenv("PROOF_DIR"):
            width = board.viewport_size["width"]
            board.screenshot(path=os.path.join(os.environ["PROOF_DIR"],f"guest-recovery-{width}.png"))
        assert board.evaluate("document.documentElement.scrollWidth <= innerWidth")
        with board.expect_request(lambda r: r.url.endswith("/commands")) as retry:
            board.locator("#retry").click()
        assert retry.value.post_data_json == captured[0]
        expect(board.locator("#retry")).to_be_hidden()
        assert board.evaluate("JSON.stringify(sessionStorage).includes('private-hosted-instruction-472')") == keep
        if keep:
            for i in range(7):
                if i: board.locator("#guard").click()
                board.locator("#strike").click()
                if i < 6: board.locator("#end").click()
            expect(board.locator("#result")).to_contain_text("Victory")
            expect(board.locator("#progress")).to_contain_text("1 player XP",timeout=20000)
            board.reload()
            export = board
        else:
            for _ in range(3):
                board.locator("#end").click()
            expect(board.locator("#result")).to_contain_text("Defeat")
            expect(board.locator("#progress")).to_contain_text("0 player XP")
            expect(board.locator("#exports")).to_be_hidden()
            export = review
        with export.expect_download() as artifact:
            if keep: export.get_by_role("link",name="Download JSON").click()
            else: export.get_by_role("link",name="Download match JSON",exact=False).click()
        assert json.loads(Path(artifact.value.path()).read_bytes()) == original
        if keep:
            if os.getenv("PROOF_DIR"): board.screenshot(path=os.path.join(os.environ["PROOF_DIR"],"guest-match.png"))
            board.get_by_role("button", name="Forget recipe in this tab").click()
            board.reload()
            expect(board.locator("#exports")).to_be_hidden()
            assert not board.evaluate("JSON.stringify(sessionStorage).includes('private-hosted-instruction-472')")
        if os.getenv("AGENTURERS_NATIVE_STATE"):
            match_id = board.evaluate("JSON.parse(sessionStorage.getItem('agenturers.reviewed-match.v1')).ref.id")
            for _ in range(30):
                report = subprocess.check_output(["node","proof/settlement-report.mjs",
                    os.environ["AGENTURERS_NATIVE_STATE"],"match-"+match_id])
                trace = json.loads(report)["trace"]
                if trace["outbox"] and trace["outbox"]["acknowledged"]: break
                time.sleep(0.5)
            assert trace["outbox"]["acknowledged"] and trace["receipts"] == [{"awarded":int(keep)}]
        progress = ctx.request.get(base+"/passport").json()["progress"]
        assert progress["playerXp"] == int(keep) and len(progress["badges"]) == int(keep)
        for copy in progress["copies"]:
            played = copy["copyId"] == owned_id or copy["definitionId"] == "cinderlance"
            assert copy["xp"] == int(keep and played)
        posts = [json.loads(body) for url,body in requests if url.endswith("/cards")]
        assert len(posts)==1 and set(posts[0])=={"primaryClass","revision","rulesVersion"}
        assert all(canary not in url+body and "Private board name" not in url+body for url,body in requests)
        assert all(canary not in line and "Private board name" not in line for line in logs)
        ctx.close()
        print("PASS native browser recovery, export and reward; retain recipe =",keep)
    browser.close()
