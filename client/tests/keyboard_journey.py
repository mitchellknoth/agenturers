"""Keyboard-only guest journey at QUEST_URL, in both desktop motion modes."""
import os
from playwright.sync_api import expect, sync_playwright

origin = os.environ["QUEST_URL"]

def focus_sequence(page, *selectors, key="Tab"):
    for selector in selectors:
        page.keyboard.press(key)
        expect(page.locator(selector)).to_be_focused(timeout=2000)

def tab_to(page, target):
    selector = page.locator("#"+target)
    expect(selector).to_be_visible()
    expect(selector).to_be_enabled()
    for _ in range(40):
        if selector.evaluate("el => document.activeElement === el"):
            assert selector.evaluate("el => el.matches(':focus-visible')")
            return
        page.keyboard.press("Tab")
    raise AssertionError("Tab could not reach "+target)

def activate(page, target):
    tab_to(page, target)
    page.keyboard.press("Enter")

def feedback(page, message):
    expect(page.locator("#result")).to_contain_text(message)
    session = page.context.new_cdp_session(page)
    try:
        root = session.send("DOM.getDocument")["root"]["nodeId"]
        node = session.send("DOM.querySelector", {"nodeId":root,"selector":"#result"})["nodeId"]
        region = session.send("Accessibility.getPartialAXTree", {"nodeId":node,"fetchRelatives":False})["nodes"][0]
        properties = {p["name"]:p["value"]["value"] for p in region["properties"]}
        assert region["role"]["value"] == "log"
        assert properties["live"] == "polite" and properties["atomic"] is True
    finally:
        session.detach()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    for preference in ("no-preference", "reduce"):
        ctx = browser.new_context(viewport={"width":1280,"height":850},reduced_motion=preference)
        ctx.add_init_script("""window.motionEvents = [];
            for (const event of ['animationstart','transitionrun'])
              document.addEventListener(event,e => window.motionEvents.push(e.type),true)""")
        review = ctx.new_page()
        review.goto(origin+"/import.html",wait_until="networkidle")
        assert review.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches") == (preference == "reduce")
        focus_sequence(review,"header nav a","#source")
        review.keyboard.type("Group similar notes.")
        activate(review,"paste")
        expect(review.locator("#card")).to_be_visible()
        focus_sequence(review,"#sample","#file","#name")
        review.keyboard.press("ControlOrMeta+a")
        review.keyboard.type("Keyboard Finch")
        focus_sequence(review,"#summary","#role")
        review.keyboard.press("d")
        expect(review.locator("#move")).to_contain_text("guard")
        focus_sequence(review,"details summary","#approve")
        review.keyboard.press("Enter")
        activate(review,"play")
        expect(review.locator("#guard")).to_be_focused()
        if os.getenv("PROOF_DIR") and preference == "reduce":
            review.screenshot(path=os.path.join(os.environ["PROOF_DIR"],"keyboard-practice.png"))
        review.keyboard.press("Enter")
        feedback(review,"shield")
        activate(review,"end")
        feedback(review,"Turn 2.")
        tab_to(review,"retain")
        review.keyboard.press("Space")
        tab_to(review,"open-match")
        with review.expect_popup() as popup: review.keyboard.press("Enter")
        board = popup.value
        expect(board.locator("#guard")).to_contain_text("Keyboard Finch",timeout=15000)
        focus_sequence(board,'nav a[href="./import.html"]','nav a[href="/duel/"]',
                       "#forget-recipe","#mark","#guard","#strike","#end")
        focus_sequence(board,"#strike","#guard",key="Shift+Tab")
        def drop(route):
            assert route.fetch().ok
            route.abort()
        board.route("**/commands",drop,times=1)
        activate(board,"guard")
        expect(board.locator("#retry")).to_be_visible()
        tab_to(board,"retry")
        focus_sequence(board,"#refresh")
        focus_sequence(board,"#retry",key="Shift+Tab")
        focus_sequence(board,"#refresh")
        board.keyboard.press("Enter")
        expect(board.locator("#meters")).to_contain_text("Shield 5")
        board.evaluate("""() => {
            window.repeatAnnouncements = 0;
            new MutationObserver(() => window.repeatAnnouncements++).observe(
              document.querySelector('#result'), {childList:true,subtree:true,characterData:true})
        }""")
        activate(board,"retry")
        expect(board.locator("#retry")).to_be_hidden()
        feedback(board,"shield")
        assert board.evaluate("window.repeatAnnouncements === 0")
        for turn in range(7):
            if turn: activate(board,"guard")
            activate(board,"strike")
            if turn<6:
                activate(board,"end")
                expect(board.locator("#meters")).to_contain_text("Turn "+str(turn+2))
        feedback(board,"Victory")
        tab_to(board,"json-download")
        focus_sequence(board,"#skill-download")
        focus_sequence(board,"#json-download",key="Shift+Tab")
        if os.getenv("PROOF_DIR") and preference == "reduce":
            board.screenshot(path=os.path.join(os.environ["PROOF_DIR"],"keyboard-guest.png"))
        with board.expect_download() as artifact: board.keyboard.press("Enter")
        assert artifact.value.suggested_filename.endswith(".json")
        if preference == "reduce":
            for page in (review,board):
                assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
                assert page.evaluate("window.motionEvents.length === 0 && document.getAnimations().length === 0")
        ctx.close()
        print("Completed keyboard journey with "+preference,flush=True)
    browser.close()
