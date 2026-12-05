from pathlib import Path
import os
from playwright.sync_api import sync_playwright,expect
moves=['mark','strike','end','guard','strike','end','guard','strike','end','mark','strike']
url=os.getenv('AGENTURERS_URL','http://127.0.0.1:4173')
binary=os.getenv('CHROMIUM_BIN','/tmp/chromium')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=binary,args=['--no-sandbox'])
    for mobile in [False,True]:
        ctx=browser.new_context(viewport={'width':360 if mobile else 1440,'height':800 if mobile else 900},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce')
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url,wait_until='domcontentloaded')
        def hit(id):
            el=page.locator('#'+id)
            if mobile: el.tap(timeout=3000)
            else:
                el.focus()
                page.keyboard.press('Enter')
        expect(page.locator('#guest')).to_be_visible()
        hit('guest')
        expect(page.locator('#start')).to_be_visible()
        cookie=next(x for x in ctx.cookies() if x['name']=='__Host-agenturers')
        assert cookie['httpOnly'] and cookie['secure']
        hit('start')
        expect(page.locator('#meters')).to_contain_text('Boss 20/20')
        for i,a in enumerate(moves):
            hit(a)
            expect(page.locator('#status')).to_have_text('Connected.')
            if i==1:
                expect(page.locator('#meters')).to_contain_text('Boss 13/20')
                page.reload()
                expect(page.locator('#meters')).to_contain_text('Boss 13/20')
        expect(page.locator('#result')).to_contain_text('Victory.')
        page.wait_for_function("async () => (await (await fetch('/passport', {cache:'no-store'})).json())?.progress?.playerXp === 1",timeout=6000)
        hit('refresh')
        expect(page.locator('#progress')).to_contain_text('1 player XP')
        expect(page.locator('#inventory li')).to_have_count(3)
        assert all('1 XP' in x for x in page.locator('#inventory li').all_text_contents())
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print('PASS', '360 touch' if mobile else '1440 keyboard', 'authenticated win/reload, durable badge, no sideways scroll')
        ctx.close()
