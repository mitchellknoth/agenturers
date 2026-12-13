"""Fresh local Worker only. Exercise both the shipped gate and a local writer rehearsal."""
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
import os
from playwright.sync_api import expect, sync_playwright

base = os.environ["WORLD_URL"]
assert urlsplit(base).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["LAMP_PROOF"]) if os.getenv("LAMP_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=base)
    def post(path, data, headers=None):
        r = api.post("/world/" + path, data=data, headers=headers or {}, max_redirects=0)
        assert r.ok, (path, r.status, r.json().get('error'))
        return r.json()

    def veteran(name="Marshal"):
        s = post("join", {"name":name, "role":"warden", "party":["Ironwright", "Goldveil"]})
        return {"authorization":"Bearer " + s["token"], "x-expected-hero":s["self"]["id"]}

    def look(h):
        return post("look", {}, h)

    def act(h, action, **kw):
        s = look(h)
        sleep(s["tactics"]["cooldownMs"] / 1000 + .03)
        return post("act", dict(action=action, rev=s["self"]["rev"], **kw), h)

    def watch(h):
        return post("watch", dict(id=h["x-expected-hero"], replay=True))

    def place(h):
        return act(h,"keep_light",light=look(h)["tactics"]["keepLight"]["offer"])

    # Each captain contributes to the same life and walks home. No fixture
    # trophy, disabled cooldown, time travel or shared credentials.
    a,b,c,d = [veteran() for _ in range(4)]
    custom = veteran("Night Clerk")
    group = [a,b,c,d,custom]
    for _ in range(3):
        for h in group:
            act(h,"move",x=0,z=-45)
    for h in group:
        s = look(h)
        if not s["battle"]:
            act(h,"engage",target="e-39")
    for _ in range(4):
        for h in group:
            if look(h)["battle"]:
                act(h,"strike",target="e-39")
        if not look(a)["battle"]:
            break
    for h in group:
        s = look(h)
        assert s["self"]["xp"] == 100 and s["self"]["level"] == 3 and s["self"]["hp"] > 0
        assert next(x for x in s["hunts"] if x["id"]=="e-39")["earned"]
    for _ in range(3):
        for h in group:
            act(h,"move",x=0,z=0)
    sleep(.34)
    start = [look(h) for h in group]
    assert all(s["town"]=="Cinderwatch" and s["battle"] is None for s in start)
    opened = bool(start[0]["tactics"]["keepLight"]["offer"])
    # A missing offer on an enabled build must fail the rehearsal rather
    # than silently taking the shorter, closed-reader path.
    gate = Path(__file__).with_name("keep-light.mjs").read_text()
    assert opened == ("export const keepLightOpen = true" in gate), "wrong placement gate or missing offer"
    print("Four equal names and a custom captain, five independent Keep trophies, 100 XP each. Local placement gate",opened,flush=True)

    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),args=["--enable-unsafe-swiftshader"])
    errors, writes = [], []
    def screen(h, size, public=False, motion="reduce"):
        p = browser.new_page(viewport=dict(width=size[0],height=size[1]),reduced_motion=motion,has_touch=True)
        p.set_default_timeout(15000)
        p.on('pageerror',lambda e: errors.append(str(e)[:180]))
        def on_request(req):
            op=urlsplit(req.url).path
            if req.method=="GET":
                return
            if op=="/world/watch":
                if "authorization" in req.headers:
                    errors.append("private watch")
            elif public or op not in ("/world/look","/world/act"):
                errors.append("unexpected write "+op)
            elif op=="/world/act":
                if req.headers.get("x-expected-hero")!=h["x-expected-hero"]:
                    errors.append("missing pin")
                writes.append(req.post_data_json)
        p.on("request",on_request)
        if public:
            p.goto(base+"/?watch="+h["x-expected-hero"])
        else:
            p.goto(base)
            p.evaluate("token=>localStorage.setItem('frontier:Marshal',token)",h["authorization"][7:])
            p.locator("#join").click()
        expect(p.locator("#company")).to_be_visible()
        return p

    def capture(p, name):
        p.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        assert not errors, errors
        if p.locator("#panel").is_visible():
            assert p.locator("#panel").evaluate("d=>d.scrollWidth<=d.clientWidth")
        if out:
            p.screenshot(path=out/(name+".jpg"),quality=94)

    def yard(p):
        p.locator("#company").tap()
        p.locator("#lampDoor").tap()
        expect(p.locator(".lamp-yard")).to_be_visible()

    def story(p, title, tag):
        p.locator("#lampStory").press("Enter")
        expect(p.locator("#sceneName")).to_have_text(title)
        for i,name in enumerate(["Marshal","Ironwright"]*2):
            expect(p.locator("#speaker")).to_have_text(name)
            expect(p.locator("#lineNumber")).to_have_text(f"{i+1} / 4")
            if i in (0,3):
                capture(p,tag+"-"+str(i))
            p.locator("#nextLine").press("Enter")
        expect(p.locator("#company")).to_be_focused()

    def arm(p, label):
        button=p.locator("#placeLight")
        expect(button).to_have_text(label)
        expect(button).to_be_disabled()
        p.locator(".lamp-confirm input").press("Space")
        expect(button).to_be_enabled()
        return button

    visitor=screen(custom,(390,844),True)
    yard(visitor)
    expect(visitor.locator(".lamp-yard")).to_have_attribute("data-state","empty")
    if opened:
        expect(visitor.locator("#placeLight")).to_have_text("Copy a decision for the captain")
    else:
        expect(visitor.locator("#placeLight")).to_be_hidden()
    visitor.locator("#lampStory").press("Enter")
    expect(visitor.locator("#speaker")).to_have_text("Ironwright")
    visitor.locator("#nextLine").press("Enter")
    expect(visitor.locator("#speaker")).to_have_text("Goldveil")
    capture(visitor,"custom")
    visitor.keyboard.press("Escape")
    expect(visitor.locator("#company")).to_be_focused()
    visitor.close()
    assert look(custom)["self"]["rev"]==start[4]["self"]["rev"] and not writes

    p=screen(a,(390,844))
    yard(p)
    expect(p.locator(".lamp-yard")).to_have_attribute("data-state","empty")
    capture(p,"empty")
    story(p,"The second wick","empty")
    yard(p)
    assert not writes
    if not opened:
        expect(p.locator(".lamp-rule")).to_contain_text("closed")
        expect(p.locator("#placeLight")).to_be_hidden()
        p.close()
        p=screen(a,(320,568),True)
        yard(p)
        expect(p.locator("#placeLight")).to_be_hidden()
        capture(p,"closed-watch")
        assert not writes and not errors
        print("Closed reader offers story but no owner or public placement.")
        browser.close()
    else:
        # At short landscape heights, the Party menu item and checkbox
        # label can occupy the very same pixels on successive screens.
        for width,height in [(568,320),(720,400),(844,390)]:
            tap=screen(a,(width,height))
            tap.locator("#company").tap()
            tap.locator("#lampDoor").press("Enter")
            label = tap.locator(".lamp-confirm label").bounding_box()
            y = round(label["y"] + label["height"] / 2)
            tap.keyboard.press("Escape")
            tap.locator("#company").press("Enter")
            x = width // 2
            tap.locator("#lampDoor").evaluate("""(door, y) => {
                const r = door.getBoundingClientRect()
                door.closest("dialog").scrollTop += r.top + r.height/2 - y
            }""", y)
            assert tap.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id==='lampDoor'", [x,y]), (width,y)
            tap.evaluate("""() => {
                window.lampTaps = []
                window.addEventListener("pointerdown", e => lampTaps.push(
                    [e.clientX,e.clientY,e.timeStamp,!!e.target.closest(".lamp-confirm label")]),true)
            }""")
            tap.touchscreen.tap(x,y)
            tap.touchscreen.tap(x,y)
            expect(tap.locator(".lamp-confirm input")).not_to_be_checked()
            expect(tap.locator("#placeLight")).to_be_disabled()
            overlap,elapsed=tap.evaluate("[lampTaps[1][3],lampTaps[1][2]-lampTaps[0][2]]")
            print("Repeat at",width,x,y,"label",overlap,round(elapsed),"ms",flush=True)
            assert overlap and elapsed < 450
            assert not writes
            tap.locator(".lamp-confirm input").press("Space")
            expect(tap.locator("#placeLight")).to_be_enabled()
            tap.close()

        expect(p.locator("#placeLight")).to_be_in_viewport(ratio=1)
        place_a=arm(p,"Leave a light")
        capture(p,"chosen")
        place_a.dblclick()
        expect(p.locator(".lamp-rule")).to_contain_text("You left")
        assert len(writes)==1 and writes[0]==dict(rev=start[0]["self"]["rev"],action="keep_light",
            light={"choice":"leave","generation":"initial"}),writes
        first=look(a)
        assert first["self"]["rev"]==start[0]["self"]["rev"]+1
        capture(p,"left")
        p.locator("#lampStory").press("Enter")
        expect(p.locator("#sceneName")).to_have_text("Through the sleet")

        pub=screen(b,(320,568),True)
        pub.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('denied')}}})")
        yard(pub)
        expect(pub.locator(".lamp-yard")).to_have_attribute("data-state","waiting")
        copy=arm(pub,"Copy a decision for the captain")
        copy.press("Enter")
        manual=pub.locator(".lamp-yard textarea")
        expect(manual).to_be_focused()
        draft=manual.input_value()
        assert len(draft)<=1000 and b["x-expected-hero"] in draft
        assert all(h["authorization"][7:] not in draft for h in group)
        assert first["keepLight"]["generation"] in draft and "Wait for my reply" in draft
        capture(pub,"manual")
        assert len(writes)==1

        # The two intervening visits restore the previous appearance. A
        # review bound only to the number of lamps would spend a stale move.
        q=screen(b,(1280,720))
        yard(q)
        answer=arm(q,"Answer this light")
        capture(q,"waiting")
        def race(route):
            place(c)
            place(d)
            route.continue_()
        q.route("**/world/look",race,times=1)
        answer.press("Enter")
        expect(q.locator("#reviewStand")).to_be_visible()
        expect(q.locator("#placeLight")).to_be_hidden()
        expect(manual).to_be_hidden(timeout=15000)
        expect(manual).to_have_value("")
        expect(pub.locator(".lamp-review")).to_contain_text("changed")
        assert len(writes)==1 and look(b)["self"]["rev"]==start[1]["self"]["rev"]
        # The opener's revision never changed. World news alone interrupts
        # an outdated story and returns camera and focus to their party.
        expect(p.locator("#story")).to_be_hidden(timeout=15000)
        expect(p.locator("#company")).to_be_focused()
        p.close()
        assert look(a)["self"]["rev"]==first["self"]["rev"]
        assert look(a)["tactics"]["keepLight"]["result"]=="received"
        capture(q,"new-visitor")
        pub.close()
        q.locator("#reviewStand").press("Enter")
        expect(q.locator(".lamp-yard")).to_have_attribute("data-state","waiting")
        story(q,"Through the sleet","waiting")
        yard(q)
        answer=arm(q,"Answer this light")
        second=look(b)
        answer.press("Enter")
        expect(q.locator(".lamp-rule")).to_contain_text("You answered")
        assert len(writes)==2 and writes[-1]["light"]==second["tactics"]["keepLight"]["offer"]
        assert writes[-1]["light"]["generation"]!=first["keepLight"]["generation"]
        capture(q,"answered")
        story(q,"Someone came back","paired")
        q.close()

        p=screen(a,(320,568))
        yard(p)
        expect(p.locator(".lamp-rule")).to_contain_text("Someone answered your light")
        expect(p.locator("#placeLight")).to_be_hidden()
        capture(p,"memory")
        p.close()
        public=screen(a,(390,844),True)
        yard(public)
        expect(public.locator(".lamp-yard")).to_have_attribute("data-state","paired")
        expect(public.locator(".lamp-yard")).not_to_contain_text("your light")
        capture(public,"public")
        public.close()
        for h,prior,result in zip(group[:4],start[:4],["received","answered","answered","received"],strict=True):
            s=look(h)
            assert s["tactics"]["keepLight"]==dict(result=result,offer=None)
            assert s["self"]["rev"]==prior["self"]["rev"]+1
            for key in ("xp","level","hp","kills"):
                assert s["self"][key]==prior["self"][key]
            visible=watch(h)
            assert "keepLight" not in visible["tactics"]
            assert visible["keepLight"]["state"]=="paired"
            assert all(t["action"]!="keep_light" for t in visible["replay"]+visible["events"])
        assert not errors and len(writes)==2,errors
        print("Two pairs, one protected stale answer, original private receipt at the same revision, all three plays.")
        browser.close()
