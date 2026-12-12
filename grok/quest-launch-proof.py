"""Check the packaged quest handoff using local HTML and a synthetic clipboard."""
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

dist = Path(__file__).resolve().parent / 'dist' / 'index.html'
baseline = os.getenv('QUEST_BEFORE_HTML')
captures = os.getenv('QUEST_CAPTURES')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])
    for width, height in [(320, 568), (568, 320)]:
        for version, html in [('before', baseline), ('after', dist)]:
            if not html:
                continue
            page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce')
            page.route('**/*', lambda r: r.fulfill(path=html, content_type='text/html')
                       if r.request.url == 'http://localhost/' else r.abort())
            page.add_init_script("""Object.defineProperty(navigator,'clipboard',{
                value:{writeText: async text => { window.copied = text }}})""")
            page.goto('http://localhost/')
            launch = page.locator('#launch')
            launch.press('Enter')
            panel = page.get_by_role('dialog')
            expect(panel).to_be_visible()
            if captures:
                out = Path(captures)
                out.mkdir(exist_ok=True, parents=True)
                page.screenshot(path=out / f'{version}-{width}x{height}.jpg', quality=86)
            if version == 'before':
                page.close()
                continue

            summary = panel.locator('summary')
            link = panel.get_by_role('link', name='Open Grok Bot')
            copy = panel.get_by_role('button', name='Copy quest')
            for element in [panel.get_by_text('First, enable', exact=False), summary, link, copy]:
                assert element.evaluate("""el => {
                    const r=el.getBoundingClientRect(), p=el.closest('dialog').getBoundingClientRect()
                    return r.top>=Math.max(0,p.top) && r.bottom<=Math.min(innerHeight,p.bottom) &&
                        r.left>=p.left && r.right<=p.right &&
                        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
                }""")
            expect(panel).to_contain_text('one reward per qualifying kill')
            expect(panel).to_contain_text('each linked guest must contribute on its own turn')
            expect(page.locator('#close')).to_be_focused()
            page.keyboard.press('Tab')
            expect(summary).to_be_focused()
            summary.press('Enter')
            page.keyboard.press('Tab')
            address = panel.get_by_role('textbox', name='Agenturers World connector address')
            expect(address).to_be_focused()
            assert address.input_value().endswith('/mcp?world=v1')
            assert address.evaluate('e => e.selectionStart===0 && e.selectionEnd===e.value.length')
            page.keyboard.press('Shift+Tab')
            summary.press('Enter')
            page.keyboard.press('Tab')
            expect(link).to_be_focused()
            draft = parse_qs(urlsplit(link.get_attribute('href')).query)['text'][0]
            assert len(draft)<=1000 and 'expectedHero=saved ID' in draft
            page.keyboard.press('Tab')
            expect(copy).to_be_focused()
            copy.press('Enter')
            expect(panel).to_be_hidden()
            assert page.evaluate('window.copied') == draft
            expect(launch).to_be_focused()
            launch.press('Enter')
            panel.get_by_role('button', name='Set up Bot turns').press('Enter')
            expect(panel).to_contain_text('Gather your party')
            page.keyboard.press('Escape')
            expect(panel).to_be_hidden()
            page.close()
    browser.close()
print('Packaged quest controls, connector selection, copy and keyboard return passed at both sizes.')
