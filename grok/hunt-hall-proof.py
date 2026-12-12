"""Play Under the Bell on fresh loopback workerd with a real browser captain and synthetic ally."""
import os
from pathlib import Path
from time import sleep
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin = os.getenv('WORLD_URL', 'http://127.0.0.1:4173')
assert urlsplit(origin).hostname in ('localhost', '127.0.0.1')
with sync_playwright() as pw:
    api = pw.request.new_context(base_url=origin)
    def post(path, body, token=None):
        result = api.post('/world/'+path, data=body, headers={'authorization':'Bearer '+token} if token else {})
        assert result.ok, (path, result.status, result.text()[:120] if not result.ok else '')
        return result.json()

    class Hero:
        def __init__(self, name):
            self.state = post('join', {'name':name,'role':'warden'})
            self.token = self.state.pop('token')
        def look(self):
            self.state = post('look', {}, self.token)
            return self.state
        def act(self, action, **extra):
            sleep(self.state['tactics']['cooldownMs']/1000)
            self.state = post('act', dict(action=action,rev=self.state['self']['rev'],**extra), self.token)
        def travel(self, x, z):
            for _ in range(16):
                s = self.state
                if s.get('battle') or (s['self']['x']==x and s['self']['z']==z): return
                self.act('move', x=x, z=z)
            raise AssertionError('waypoint unreachable')
        def heal(self):
            while self.state['self']['hp'] < self.state['self']['maxHp']: self.act('rest')

    captain, ally = Hero('Marshal'), Hero('Hall ally')
    captain.travel(40,32)
    captain.act('party',party=[])
    ally.travel(55,56)
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1280,'height':800},reduced_motion='reduce',
        storage_state={'cookies':[],'origins':[{'origin':origin,'localStorage':[{'name':'frontier:Marshal','value':captain.token}]}]})
    writes, errors = [], []
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('request',lambda r:writes.append(r.post_data_json['action']) if r.url.endswith('/world/act') else None)
    def visit():
        page.goto(origin)
        page.locator('#join').click()
        expect(page.locator('#zone')).to_have_text('Dawnpost')
        page.locator('#company').press('Enter')
        page.get_by_role('button',name='Hunt Hall',exact=True).press('Enter')
        expect(page.locator('.hunt-hall')).to_be_visible()
    def capture(name):
        assert page.locator('#panel').evaluate('e=>e.scrollWidth<=e.clientWidth')
        if out := os.getenv('HUNT_HALL_PROOF'):
            Path(out).mkdir(exist_ok=True,parents=True)
            page.screenshot(path=Path(out)/(name+'.jpg'),quality=88)
    visit()
    expect(page.locator('.hunt-hall')).to_contain_text('3 uninterrupted moves')
    capture('dawnpost-desktop')
    with page.expect_response('**/world/act') as pinned:
        page.get_by_role('button',name='Pin Under the Bell').press('Enter')
    assert pinned.value.json()['tactics']['huntHall']['status']=='pinned'
    captain.look()
    # Approach from the east to bypass the ordinary guardian pocket at (48,48).
    captain.travel(60,32)
    captain.travel(60,56)
    if not captain.state.get('battle'): captain.act('engage',target='e-43')
    assert captain.state['battle']['target']=='e-43'
    # The ally's ordinary attacks advance the shared phase. Healing in the
    # field spends turns but causes no counter for this pre-party legacy save.
    def enemy(): return next(e for e in ally.state['enemies'] if e['id']=='e-43')
    while enemy()['hp']>16:
        if ally.state['self']['hp']<=40: ally.heal()
        ally.act('strike',target='e-43')
    captain.look()
    for _ in range(3):
        captain.act('guard')
        if captain.state['tactics']['huntHall']['guarded']: break
    assert captain.state['tactics']['huntHall']['guarded']
    captain.act('mark',target='e-43')
    assert captain.state['tactics']['huntHall']['hit']
    page.set_viewport_size({'width':390,'height':844})
    expect(page.locator('#flee')).to_be_visible(timeout=10000)
    ally.look()
    while enemy()['hp']:
        if ally.state['self']['hp']<=40: ally.heal()
        ally.act('strike',target='e-43')
    result = captain.look()
    assert result['tactics']['huntHall']['status']=='won' and result['self']['xp']==225
    notice = page.locator('#notice')
    expect(notice).to_contain_text('Under the Bell complete. Return to Dawnpost',timeout=10000)
    expect(notice).to_be_visible()
    page.reload()
    page.locator('#join').press('Enter')
    expect(notice).to_contain_text('Under the Bell complete. Return to Dawnpost')
    expect(notice).to_be_visible()
    if out := os.getenv('HUNT_HALL_PROOF'):
        page.screenshot(path=Path(out)/'reconnect-phone.jpg',quality=88)
    page.set_viewport_size({'width':320,'height':568})
    page.locator('#company').press('Enter')
    link = page.get_by_role('button',name='Under the Bell',exact=True)
    link.focus()
    expect(link).to_be_in_viewport(ratio=1)
    link.press('Enter')
    expect(page.locator('.hunt-hall')).to_contain_text('Return to Dawnpost')
    expect(page.locator('#close')).to_be_focused()
    expect(page.locator('#close')).to_be_in_viewport(ratio=1)
    expect(page.get_by_role('button',name='Mount kiln pennant')).to_have_count(0)
    capture('field-phone')
    page.keyboard.press('Escape')
    watcher = browser.new_page()
    watcher.goto(origin+'/?watch='+result['self']['id'])
    watcher.locator('#company').press('Enter')
    expect(watcher.get_by_role('button',name='Under the Bell')).to_have_count(0)
    expect(watcher.locator('body')).not_to_contain_text('kiln pennant')
    watcher.close()
    captain.travel(60,56)
    captain.travel(60,32)
    captain.travel(40,32)
    page.set_viewport_size({'width':360,'height':740})
    visit()
    expect(page.locator('.hunt-hall')).to_contain_text('Challenge complete. Mount your kiln pennant here.')
    expect(page.get_by_role('button',name='Mount kiln pennant')).to_be_visible()
    capture('return-phone')
    with page.expect_response('**/world/act') as mounted:
        page.get_by_role('button',name='Mount kiln pennant').press('Enter')
    result=mounted.value.json()
    assert result['tactics']['huntHall']['status']=='mounted' and result['self']['xp']==225
    visit()
    expect(page.get_by_role('heading',name='⚑ Kiln pennant')).to_be_visible()
    expect(page.get_by_role('button',name='Mount kiln pennant')).to_have_count(0)
    capture('pennant-phone')
    page.get_by_role('button',name='Browse the next hunt').press('Enter')
    expect(page.locator('.hunt')).to_have_count(8)
    assert writes==['pin_bell','mount_pennant'] and not errors, errors
    print('Pinned → personal charged Guard and Mark → shared kill, 225 ordinary first-clear XP → one mounted pennant after return and reconnect.')
    browser.close()
