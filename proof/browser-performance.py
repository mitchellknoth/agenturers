"""Cold-cache Chromium C2 probe. Writes only aggregate timings, sizes and version information."""
import argparse
import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("origin")
parser.add_argument("output", type=Path)
parser.add_argument("--runs", type=int, default=8)
args = parser.parse_args()
if args.runs < 1:
    parser.error("runs must be positive")
origin = args.origin.rstrip("/")
profile = dict(latency=100, downloadThroughput=1_600_000 / 8, uploadThroughput=750_000 / 8,
               offline=False, connectionType="cellular4g")
viewport = dict(width=390, height=844)

# The second frame callback bounds the first opportunity to paint the verified DOM change.
observer = """(() => {
    window.c2 = {moves:[], imports:[]}
    const afterPaint = fn => requestAnimationFrame(() => requestAnimationFrame(() => fn(performance.now())))
    new MutationObserver(() => {
        const legal = document.querySelector('#guard')
        if (legal && !legal.disabled && legal.getClientRects().length && !c2.seenReady) {
            c2.seenReady = true
            afterPaint(t => c2.ready = t)
        }
        if (c2.importStart !== undefined && !document.querySelector('#card')?.hidden &&
            !document.querySelector('#approve')?.disabled) {
            const start = c2.importStart
            delete c2.importStart
            afterPaint(t => {
                c2.imports.push(t-start)
                document.documentElement.dataset.measuredImports = c2.imports.length
            })
        }
    }).observe(document, {subtree:true,childList:true,attributes:true})
    document.addEventListener('change', e => {
        if (e.target.id === 'file') c2.importStart = e.timeStamp
    }, true)
    let down
    document.addEventListener('pointerdown', e => {
        down = {target:e.target.closest('button'), time:e.timeStamp, type:e.pointerType}
    }, true)
    document.addEventListener('click', e => {
        const button = e.target.closest('button')
        if (!button) return
        if (['sample','paste'].includes(button.id)) c2.importStart = e.timeStamp
        if (!['guard','strike','end'].includes(button.id)) return
        const sample = {start:down?.target === button ? down.time : null, action:button.id,
                        touch:down?.type === 'touch'}
        c2.moves.push(sample)
        requestAnimationFrame(() => {
            sample.pending = button.disabled && document.querySelector('#status').innerText === 'Contacting server…'
            requestAnimationFrame(() => sample.feedback = performance.now() - sample.start)
        })
    }, true)
})()"""

def open_profiled(browser):
    ctx = browser.new_context(viewport=viewport, device_scale_factor=2, has_touch=True,
                              is_mobile=True, service_workers="block")
    ctx.add_init_script(observer)
    page = ctx.new_page()
    session = ctx.new_cdp_session(page)
    session.send("Network.enable")
    session.send("Network.setCacheDisabled", {"cacheDisabled":True})
    session.send("Network.emulateNetworkConditions", profile)
    session.send("Emulation.setCPUThrottlingRate", {"rate":4})
    return ctx, page

def route_bytes(page):
    entries = page.evaluate("""() => [...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource')].map(e => ({
        path:new URL(e.name).pathname, encoded:e.encodedBodySize, transfer:e.transferSize,
        decoded:e.decodedBodySize, origin:new URL(e.name).origin
    }))""")
    assert entries and all(e["origin"] == origin and e["transfer"] > 0 for e in entries)
    static = [e for e in entries if e["path"] not in ("/passport","/guest","/matches")]
    media = [e for e in static if Path(e["path"]).suffix in
             (".png",".jpg",".jpeg",".webp",".svg",".avif",".woff",".woff2",".mp3",".mp4")]
    return dict(all_encoded=sum(e["encoded"] for e in entries), all_transfer=sum(e["transfer"] for e in entries),
                static_encoded=sum(e["encoded"] for e in static), static_decoded=sum(e["decoded"] for e in static),
                starter_media_encoded=sum(e["encoded"] for e in media), requests=len(entries))

def starter(browser, first_visit=False):
    ctx, page = open_profiled(browser)
    if not first_visit:
        # Ready starter = existing guest, no saved match. Provision outside the timer.
        assert ctx.request.post(origin+"/guest", headers={"Origin":origin}).status == 201
    page.goto(origin+"/")
    if first_visit: page.locator("#guest").click()
    page.locator("#start").click()
    page.wait_for_function("Number.isFinite(window.c2.ready)")
    sizes = route_bytes(page)
    actions = ["guard","strike","end"] * 6 + ["guard","strike"]
    for action in actions:
        button = page.locator("#"+action)
        # The next click waits for the preceding authoritative state and repaint.
        button.tap()
    expect(page.locator("#result")).to_contain_text("Victory")
    samples = page.evaluate("""() => {
        const commands = performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname.endsWith('/commands'))
        return {ready:c2.ready, firstInput:c2.moves[0].start, moves:c2.moves.map((m,i) => ({
            action:m.action, feedback:m.feedback, pending:m.pending, touch:m.touch, start:m.start,
            requestStart:commands[i]?.requestStart, ack:commands[i]?.responseEnd-m.start,
            requestAck:commands[i]?.responseEnd-commands[i]?.requestStart
        })), count:commands.length}
    }""")
    assert samples["count"] == len(actions) == len(samples["moves"])
    assert all(m["pending"] and m["touch"] and 0 < m["start"] <= m["requestStart"] and 0 < m["feedback"] < m["ack"] for m in samples["moves"])
    ctx.close()
    return dict(ready_ms=samples["ready"], first_input_ms=samples["firstInput"], sizes=sizes,
                feedback_ms=[round(m["feedback"],1) for m in samples["moves"]],
                ack_ms=[round(m["ack"],1) for m in samples["moves"]],
                request_ack_ms=[round(m["requestAck"],1) for m in samples["moves"]])

def imports(browser):
    ctx, page = open_profiled(browser)
    page.goto(origin+"/import.html", wait_until="networkidle")
    page.locator("#sample").click()
    expect(page.locator("html")).to_have_attribute("data-measured-imports","1")
    page.locator("#approve").click()
    page.locator("#play").click()
    page.locator("#mark").tap()
    expect(page.locator("#meters")).to_contain_text("Marked")
    sizes = route_bytes(page)
    page.locator("#source").fill("Group notes by theme.")
    page.locator("#paste").click()
    expect(page.locator("html")).to_have_attribute("data-measured-imports","2")
    skill = b"---\nname: field-finch\ndescription: Organize notes.\n---\nGroup notes by theme."
    page.locator("#file").set_input_files(dict(name="SKILL.md", mimeType="text/markdown", buffer=skill))
    expect(page.locator("html")).to_have_attribute("data-measured-imports","3")
    expect(page.locator("#card-name")).to_have_text("field-finch")
    values = page.evaluate("c2.imports")
    ctx.close()
    return dict(sizes=sizes, sample_ms=values[0], paste_ms=values[1], skill_ms=values[2])

def stats(values):
    ordered = sorted(values)
    return dict(n=len(values), median=round(median(values),1),
                p95=round(ordered[math.ceil(.95*len(values))-1],1), max=round(ordered[-1],1))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
    report = dict(origin=origin, started_utc=datetime.now(timezone.utc).isoformat(), chromium=browser.version,
                  profile=profile,cpu_slowdown=4,viewport=viewport,ready_runs=[],imports=[])
    for i in range(args.runs):
        report["ready_runs"].append(starter(browser))
        report["imports"].append(imports(browser))
        print(f"Completed ready starter and imports {i+1}/{args.runs}", flush=True)
    report["first_visit"] = starter(browser,first_visit=True)
    browser.close()

runs = report["ready_runs"]
report["summary"] = {
    "first_accepted_ms":stats([r["first_input_ms"]+r["ack_ms"][0] for r in runs]),
    **{k:stats([r[k] for r in runs]) for k in ("ready_ms","first_input_ms")},
    **{k:stats([v for r in runs for v in r[k]]) for k in ("feedback_ms","ack_ms","request_ack_ms")},
    **{k:stats([r[k] for r in report["imports"]]) for k in ("sample_ms","paste_ms","skill_ms")},
}
s = report["summary"]
sizes = [r["sizes"] for r in runs + report["imports"] + [report["first_visit"]]]
report["gates"] = dict(route=max(r["all_encoded"] for r in sizes)<=350*1024,
                       starter_assets=max(r["static_decoded"] for r in sizes)<=1024*1024,
                       first_legal_move=max(r["first_input_ms"]+r["ack_ms"][0] for r in runs)<=3000,
                       local_feedback=s["feedback_ms"]["p95"]<=100)
args.output.write_text(json.dumps(report,indent=2)+"\n")
print(json.dumps(dict(summary=s,gates=report["gates"])))
if not all(report["gates"].values()): raise SystemExit(1)
