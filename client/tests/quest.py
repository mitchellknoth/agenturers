"""Run against the local SQLite proof server with a separate guest per viewport."""
import os
from playwright.sync_api import sync_playwright, expect
url=os.getenv('QUEST_URL','http://127.0.0.1:4175')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN','/tmp/chromium'))
 for touch in [False,True]:
  ctx=browser.new_context(viewport={'width':360 if touch else 1440,'height':800 if touch else 900},is_mobile=touch,has_touch=touch,reduced_motion='reduce')
  page=ctx.new_page();page.goto(url);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  def hit(id):
   b=page.locator('#'+id)
   expect(b).to_be_enabled()
   if touch:b.tap()
   else:b.focus();page.keyboard.press('Enter')
  hit('guest');hit('start');expect(page.locator('#meters')).to_contain_text('Boss 20/20')
  commands=[]
  def lose_response(route):
   commands.append(route.request.post_data_json)
   result=route.fetch()
   assert result.ok
   route.abort()
  page.route('**/commands',lose_response,times=1)
  hit('guard');expect(page.locator('#retry')).to_be_visible()
  page.reload();expect(page.locator('#meters')).to_contain_text('Shield 5')
  with page.expect_request(lambda r:r.url.endswith('/commands')) as retry:
   hit('retry')
  assert retry.value.post_data_json==commands[0]
  expect(page.locator('#retry')).to_be_hidden()
  for i in range(7):
   if i:hit('guard')
   hit('strike')
   if i<6:hit('end')
  expect(page.locator('#result')).to_contain_text('Victory')
  hit('refresh');expect(page.locator('#progress')).to_contain_text('1 player XP')
  for card,xp in [('giltwing',0),('vaultback',1),('cinderlance',1)]:
   expect(page.locator('#inventory')).to_contain_text(f'{card} · {xp} XP')
  page.reload();expect(page.locator('#result')).to_contain_text('Victory')
  hit('openGuild');page.locator('#trial').select_option('focus')
  opts=page.locator('#choices select')
  hit('submitPractice');expect(page.locator('#practiceResult')).to_contain_text('trigger')
  opts.nth(2).select_option('trigger');hit('submitPractice')
  expect(page.locator('#practiceResult')).to_contain_text('Practice passed')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors
  ctx.close();print('PASS', '360x800 touch' if touch else '1440x900 keyboard',flush=True)
 browser.close()
