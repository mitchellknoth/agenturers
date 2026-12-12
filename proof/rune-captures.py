"""Capture the enabled, packaged browser on the disposable world from rune-rollout.mjs."""
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin = sys.argv[1]
assert urlsplit(origin).hostname == '127.0.0.1'
identity = sys.stdin.read()
out = Path('grok/proof/runekeeper')
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--enable-unsafe-swiftshader'])
    if sys.argv[2] == 'spectator':
        page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
        page.goto(origin + '/?watch=' + identity)
        expect(page.locator('#forecast')).to_contain_text('Strike lethal · Mark −9 · Guard −3')
        expect(page.locator('#forecast')).not_to_contain_text('Dusk')
        page.screenshot(path=out / 'charged.jpg', quality=86)
        page.locator('#company').click()
        expect(page.locator('#copy')).to_contain_text('Last rune used · Runekeeper · Dawn')
        expect(page.locator('[aria-controls=training]')).to_have_count(0)
        page.close()
        browser.close()
        sys.exit(0)
    for width, height in [(1280, 800), (390, 844)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.add_init_script('localStorage.setItem("frontier:Marshal",' + json.dumps(identity) + ')')
        page.goto(origin)
        page.get_by_role('button', name='Resume', exact=True).click()
        page.locator('#company').click()
        expect(page.locator('#copy')).to_contain_text('Mark dealt 6 extra damage')
        page.locator('[aria-controls=training]').click()
        page.locator('.students').get_by_role('button', name='Runekeeper').click()
        page.locator('[data-skill=dusk]').focus()
        page.keyboard.press('Enter')
        expect(page.locator('#train')).to_have_text('Learn Dusk')
        expect(page.locator('[data-skill=dawn]')).to_be_disabled()
        expect(page.locator('#training')).to_contain_text('last demonstrated effect')
        assert page.locator('#panel').evaluate('el => el.scrollWidth <= el.clientWidth')
        page.screenshot(path=out / f'{width}.jpg', quality=86)
        page.close()
    browser.close()
