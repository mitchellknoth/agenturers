"""Exercise the real card in a simulated Grok Bot host and in standalone mode."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

html = Path(__file__).with_name("dist").joinpath("index.html").read_text()
host = """
<iframe sandbox="allow-scripts" style="width:100%;height:560px;border:0"></iframe>
<script>
const frame = document.querySelector('iframe')
const post = payload => frame.contentWindow.postMessage({jsonrpc:'2.0', ...payload}, '*')
window.onmessage = ({data}) => {
  if(data.method === 'ui/initialize') {
    post({id:data.id,result:{protocolVersion:data.params.protocolVersion,
      hostInfo:{name:'fixture',version:'1'},hostCapabilities:{},hostContext:{}}})
  } else if (data.method === 'ui/notifications/initialized') {
    post({method:'ui/notifications/tool-input',params:{arguments:{hero:'Ember',oath:'guard'}}})
    post({method:'ui/notifications/tool-result',params:{structuredContent:{
      hero:'Vale',oath:'mark',counsel:'<b>Mark first.</b>'
    }}})
  } else if(data.method === 'ui/notifications/size-changed') {
    frame.style.height = data.params.height + 'px'
    window.reported = data.params.height
  } else if(data.method === 'ui/message') {
    window.advice = data.params
  }
}
</script>"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),
                                 args=["--enable-unsafe-swiftshader"])
    errors = []
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_content(host)
    page.locator("iframe").evaluate("(frame, html) => {frame.srcdoc=html}", html)
    card = page.frame_locator("iframe")
    expect(card.locator("#hero")).to_have_text("Vale")
    expect(card.locator(".chosen")).to_have_attribute("data-move", "mark")
    page.wait_for_function("window.reported === 560")
    expect(card.locator("#arena.still")).to_have_count(0)
    card.locator(".chosen").click()
    expect(card.locator('[data-move="mark"]')).to_be_disabled()
    card.locator("#grok").click()
    expect(card.locator("#copy")).to_contain_text("<b>Mark first.</b>")
    card.locator("#primary").click()
    page.wait_for_function("window.advice?.role === 'user'")
    assert "marked true" in page.evaluate("window.advice.content[0].text")
    page.keyboard.press("1")
    expect(card.locator("#bossLife")).to_have_text("13 / 20 HP")
    expect(card.locator('[data-move="guard"]')).to_be_disabled()
    for key in "e21e21e31":
        page.keyboard.press(key)
    expect(card.locator("#heading")).to_have_text("King vanquished")
    card.locator("#primary").click()
    expect(card.locator("#bossLife")).to_have_text("20 / 20 HP")
    for _ in range(2):
        card.locator("#end").click()
    expect(card.locator("#heading")).to_have_text("You have fallen")
    card.locator("#close").click()
    card.locator("#end").click()
    expect(card.locator("#hp")).to_have_text("11 / 11 HP")
    print("Sandbox initialization, input, advice, legality, victory, defeat and replay passed")

    page.set_viewport_size({"width": 320, "height": 560})
    page.goto("about:blank")
    page.evaluate("HTMLCanvasElement.prototype.getContext = () => null")
    page.set_content(html)
    expect(page.locator("#arena.still")).to_be_visible()
    page.locator('[data-move="strike"]').click()
    expect(page.locator("#bossLife")).to_have_text("17 / 20 HP")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    print("320px fallback passed")
    browser.close()
