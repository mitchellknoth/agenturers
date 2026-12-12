"""Exercise the built roster without entering the world or reading a save."""
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

card = Path(__file__).resolve().parent / 'dist/index.html'
frames = os.getenv('INSPECT_FRAMES')
if frames:
    frames = Path(frames)
    frames.mkdir(parents=True, exist_ok=True)
errors, posts = [], []


def load(route):
    if route.request.method == 'GET' and urlsplit(route.request.url).path == '/':
        route.fulfill(path=card, content_type='text/html')
    else:
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=1280, height=720), has_touch=True,
                            reduced_motion='no-preference')
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda req: posts.append(req.method) if req.method == 'POST' else None)
    page.route('**/*', load)
    page.add_init_script('Math.random = () => .25')
    page.clock.install(time=datetime(2026, 1, 1, tzinfo=timezone.utc))
    # Freeze before loading the card. Shader compilation can take longer than 15s.
    page.clock.pause_at(datetime(2026, 1, 1, 0, 0, 15, tzinfo=timezone.utc))
    page.goto('http://127.0.0.1:4173/')
    page.evaluate('document.fonts.ready')
    find = page.locator
    expect(find('#lineup .face')).to_have_count(4)
    page.clock.run_for(192)

    def press(*selectors):
        # Send a burst in one frame, including input while an export is pending.
        page.evaluate('keys => keys.forEach(k => document.querySelector(k).click())', selectors)

    advance = page.clock.run_for
    press('#inspect', '#nextModel', '#nextModel', '[data-detail=outfit]')
    expect(find('#model')).to_have_text('Pathfinder')
    advance(640)
    if frames:
        for n in range(96):
            if n in (6, 9, 62, 65):
                press('#turnRight')
            if n in (23, 77):
                press('#straight')
            if n == 37:
                page.keyboard.press('ArrowLeft')
            if n == 40:
                page.keyboard.press('ArrowLeft')
            if n == 53:
                press('[data-detail=party]', '#straight')
            page.screenshot(path=frames / f'frame-{n:04d}.jpg', quality=96)
            advance(32)
    press('[data-detail=party]', '#straight')
    advance(416)
    with page.expect_download() as photo:
        press('#turnRight', '#savePhoto')
        advance(128)
        assert find('#savePhoto').is_disabled(), 'saved the unfinished turn'
        advance(192)
    assert photo.value.suggested_filename == 'Agenturers-party.png'
    assert photo.value.path().stat().st_size > 100000
    expect(find('#savePhoto')).to_be_enabled()

    # Party zoom shares the same shutter, including while the group is turning.
    with page.expect_download() as photo:
        press('#closeParty', '#turnLeft', '#savePhoto')
        advance(128)
        assert find('#savePhoto').is_disabled()
        advance(192)
    assert photo.value.suggested_filename == 'Agenturers-party-close.png'
    press('[data-detail=party]')
    # Selecting a different model cancels the exposure and the unfinished turn.
    missed = []
    page.on('download', lambda item: missed.append(item))
    press('#turnLeft', '#savePhoto', '#nextModel')
    advance(448)
    assert not missed
    expect(find('#model')).to_have_text('Runekeeper')
    expect(find('#savePhoto')).to_be_enabled()
    # Let the browser deliver the media change before comparing stills.
    page.evaluate("""() => {
        window.reduced = new Promise(done =>
          matchMedia('(prefers-reduced-motion: reduce)').addEventListener(
            'change', e => done(e.matches), { once: true }))
    }""")
    page.emulate_media(reduced_motion='reduce')
    assert page.evaluate('window.reduced')
    page.set_viewport_size(dict(width=390, height=844))
    advance(160)
    # An input queued immediately after the shutter should affect only
    # the next picture. Reduced motion makes the two stills comparable.
    def take(*controls):
        with page.expect_download() as item:
            press(*controls)
            advance(128)
        expect(find('#savePhoto')).to_be_enabled()
        data = item.value.path().read_bytes()
        assert int.from_bytes(data[16:20], 'big') == 390
        assert int.from_bytes(data[20:24], 'big') == 844
        return data

    right = take('#turnRight', '#savePhoto', '#turnLeft')
    front = take('#savePhoto')
    assert right != front
    assert take('#turnRight', '#savePhoto') == right
    assert take('#straight', '#savePhoto') == front
    close = take('#closeParty', '#savePhoto')
    assert close != front
    expect(find('#closeParty')).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('ArrowRight')
    assert take('#savePhoto') != close
    page.keyboard.press('Home')
    assert take('#savePhoto') == close
    assert take('[data-detail=party]', '#savePhoto') == front
    assert not posts and not errors, (posts, errors)
    browser.close()
    print('Settled Party photo, interrupted exposure, reduced motion and queued turns passed.')
