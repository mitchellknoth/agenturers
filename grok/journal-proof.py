"""Real local game commands, one shared finish and a public spectator. Fresh world only."""
import os
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = os.environ.get("WORLD_URL", "http://127.0.0.1:4173")
assert urlsplit(base).hostname in ("127.0.0.1", "localhost")
out = Path(os.environ["JOURNAL_PROOF"]) if os.getenv("JOURNAL_PROOF") else None
if out:
    out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=base)
    def tool(name, /, **args):
        res = api.post("/mcp?world=v1", headers={"Accept": "application/json, text/event-stream"},
                       data={"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                             "params": {"name": name, "arguments": args}})
        assert res.ok
        data = res.json()["result"]
        assert not data.get("isError"), data["content"]
        return data["structuredContent"]

    def auth(hero):
        return {"token": hero["token"], "expectedHero": hero["self"]["id"]}

    group = {"Ironwright": "warden", "Pathfinder": "ranger", "Runekeeper": "seer"}
    captain = tool("enter_world", name="Marshal", role="warden", party=list(group))
    guests = {name: tool("enter_world", name=name, role=role) for name, role in group.items()}
    hero = captain["self"]["id"]
    state = captain
    def act(action, guest=None, direct=False, **params):
        global state
        time.sleep(state["tactics"]["cooldownMs"]/1000 + .04)
        command = dict(action=action, rev=state["self"]["rev"], **params)
        if guest:
            state = tool("companion_turn", **auth(guests[guest]), captain=hero, **command)
        elif direct:
            response = api.post("/world/act?mcp=1", headers={"authorization": "Bearer " + captain["token"]}, data=command)
            assert response.ok
            state = response.json()
        else:
            state = tool("act_in_world", **auth(captain), brief=True, **command)

    for seat, guest in guests.items():
        act("assign", member=seat, controller=guest["self"]["id"])
    act("engage", target="e-0")
    act("strike", target="e-0")
    act("guard", guest="Ironwright")
    act("mark", direct=True, target="e-0")
    act("strike", guest="Runekeeper", target="e-0")
    assert state["self"]["xp"] == 25
    act("move", x=-9, z=3)
    if not state["battle"]:
        act("engage", target="e-2")
    assert state["battle"]["target"] == "e-2"
    act("strike", target="e-2")
    # Another hunter finishes the same life after Marshal's last input.
    ally = tool("enter_world", name="Scout", role="ranger", party=[])
    tool("act_in_world", **auth(ally), rev=0, action="engage", target="e-2")
    time.sleep(.4)
    tool("act_in_world", **auth(ally), rev=1, action="strike", target="e-2")
    observed = tool("watch_world", id=hero, replay=True)
    assert (observed["self"]["level"], observed["self"]["xp"]) == (2, 50)
    assert observed["replay"][-1]["after"]["xp"] == 25
    n = len(observed["replay"])
    secrets = [captain["token"]] + [v for guest in guests.values() for v in auth(guest).values()]
    assert all(s not in str(observed["replay"]) for s in secrets)

    errors = []
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport=dict(width=1280, height=720), has_touch=True, reduced_motion="reduce")
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda r: errors.append("Unexpected write") if r.method != "GET"
            and not r.url.endswith("/world/watch") else None)
    page.goto(base + "/?watch=" + hero)
    find = page.locator
    journal, steps = find("#journal"), find("#journalSteps button")
    toggle = find("#openJournal")
    def capture(name):
        assert not errors, errors
        check = journal if journal.is_visible() else find("#cinema")
        assert check.evaluate("""el => [el,...el.querySelectorAll('button, p, strong')].every(x=>
          x.scrollWidth<=x.clientWidth+1) && el.getBoundingClientRect().bottom<=innerHeight+1""")
        if out:
            page.screenshot(path=out/(name + ".jpg"), quality=93)

    find("#replay").press("Enter")
    expect(find("#count")).to_have_text("1 / " + str(n))
    find("#seek").press("End")
    toggle.press("Enter")
    expect(steps).to_have_count(n)
    expect(steps.last).to_be_focused()
    expect(find("#journalLevels")).to_contain_text("Lv 1 → 2 · 0 → 50 XP")
    expect(find("#journalSteps p")).to_have_text("Between turns · Captain +25 XP · Level 2")
    expect(find('[data-command="linked"]')).to_have_count(2)
    expect(steps.nth(5)).to_contain_text("Ironwright")
    expect(steps.nth(6)).to_contain_text("Captain cover · Direct")
    expect(steps.nth(7)).to_contain_text("Captain +25 XP")
    assert all(s not in journal.inner_text() for s in secrets)
    capture("shared")
    # Freeze history while the underlying captain performs a new command.
    act("attune", sigil="stone")
    page.wait_for_event("response", predicate=lambda r:r.url.endswith("/world/watch"), timeout=15000)
    expect(steps).to_have_count(n)
    steps.nth(5).press("Enter")
    expect(toggle).to_be_focused()
    expect(find("#decision")).to_have_text("Linked guest · MCP")
    expect(find("#hero")).to_have_text("Marshal")
    expect(find("#caption")).to_contain_text("Ironwright")
    expect(find("#caption")).to_contain_text("Guard")
    capture("guest")
    for w, h in [(1280,720), (390,844), (320,568), (559,320), (568,280), (680,320)]:
        page.set_viewport_size(dict(width=w, height=h))
        toggle.tap()
        expect(steps.nth(5)).to_be_focused()
        assert steps.evaluate_all("""rows => rows.every(row => {
            const [n, portrait, text] = [...row.children].map(x => x.getBoundingClientRect())
            return n.right <= portrait.left && portrait.right <= text.left
        })""")
        capture(f"journal-{w}")
        page.keyboard.down("Escape")
        expect(journal).to_be_hidden()
        page.keyboard.down("Escape")  # a held key may not escape Replay too
        page.keyboard.up("Escape")
        expect(toggle).to_be_focused()
        expect(find("#count")).to_have_text("6 / " + str(n))
        find("#advance").tap()
        expect(find("#decision")).to_have_text("Captain cover · Direct")
        expect(find("#hero")).to_have_text("Marshal")
        expect(find("#caption")).to_contain_text("Pathfinder")
        assert find("#hero").evaluate("""el=>el.getBoundingClientRect().top>=0 && scrollY===0"""), (w,h)
        capture(f"cover-{w}")
        find("#back").tap()
    page.keyboard.press("Escape")
    expect(find("#sigilName")).to_have_text("Stone", timeout=12000)
    expect(find("#level")).to_have_text("2")
    page.set_viewport_size(dict(width=1280, height=720))
    page.emulate_media(reduced_motion="no-preference")
    find("#replay").tap()
    expect(find("#play")).to_have_text("Pause")
    toggle.tap()
    expect(find("#play")).to_have_text("Play")
    # Pathfinder's covered Mark must land before the counter. Observe the
    # actual rendered impact labels together with the captain's HP.
    page.evaluate("""() => {
      window.contacts = []
      function read(){
        const hit = [...document.querySelectorAll('#labels b')].at(-1)
        if (hit) contacts.push([hit.textContent, document.querySelector('#health').textContent])
        if (contacts.at(-1)?.[0] !== '−4') requestAnimationFrame(read)
      }
      requestAnimationFrame(read)
    }""")
    steps.nth(6).tap()
    page.wait_for_function("contacts.at(-1)?.[0] === '−4'", timeout=18000)
    contacts = page.evaluate("contacts")
    assert contacts[0] == ["−3", "85 / 90 HP"] and contacts[-1] == ["−4", "81 / 90 HP"], contacts
    assert all(hp == "85 / 90 HP" for hit,hp in contacts if hit == "−3")
    capture("counter")
    toggle.tap()
    steps.nth(7).tap()
    expect(find("#decision")).to_have_text("Linked guest · MCP")
    expect(find("#caption")).to_contain_text("Captain +25 XP",timeout=15000)
    expect(find("#count")).to_have_text("8 / " + str(n+1))
    expect(find("#hero")).to_have_text("Marshal")
    expect(find("#caption")).to_contain_text("Runekeeper")
    capture("finisher")
    find("#live").tap()
    expect(find("#hero")).to_have_text("Marshal")
    assert not errors, errors
    browser.close()
    print("Two linked guest turns, one direct cover, one shared finish, frozen history and live return passed.")
