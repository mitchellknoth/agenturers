import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN','/tmp/chromium'))
 host=b.new_context(viewport={'width':1440,'height':900}).new_page()
 other=b.new_context(viewport={'width':360,'height':800},has_touch=True,is_mobile=True,reduced_motion='reduce').new_page()
 path=os.getenv('DUEL_URL','http://127.0.0.1:4175/duel/')
 urls=[];errors=[]
 for p in (host,other):
  p.on('request',lambda r:urls.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(path);p.locator('#guest').click();expect(p.locator('#create')).to_be_visible()
 def press(p,id):
  item=p.locator('#'+id);expect(item).to_be_enabled()
  if p==other:item.tap()
  else:item.focus();p.keyboard.press('Enter')
 press(host,'create');expect(host.locator('#share')).to_be_visible()
 press(host,'close');expect(host.locator('#turn')).to_have_text('Invitation revoked')
 press(host,'leave');press(host,'create');expect(host.locator('#share')).to_be_visible()
 mid=host.locator('#hostId').input_value();token=host.locator('#hostCode').input_value()
 other.locator('summary').tap();other.locator('#match').fill(mid);other.locator('#code').fill(token);press(other,'join')
 expect(other.locator('#turn')).to_have_text('Opponent’s turn');expect(other.locator('#strike')).to_be_disabled()
 expect(host.locator('#turn')).to_have_text('Your turn');expect(host.locator('#hostCode')).to_have_value('')
 requests=[]
 def drop(route):
  requests.append(route.request.post_data_json);assert route.fetch().ok;route.abort()
 host.route('**/commands',drop,times=1);press(host,'mark');expect(host.locator('#retry')).to_be_visible()
 host.reload();expect(host.locator('#last')).to_have_text('Move 1 · Host played mark.')
 with host.expect_request(lambda r:r.url.endswith('/commands')) as repeat:press(host,'retry')
 assert requests[0]==repeat.value.post_data_json
 expect(host.locator('#retry')).to_be_hidden()
 for p,action in [(other,'guard'),(host,'strike'),(other,'strike'),(host,'strike'),(other,'mark'),(host,'strike')]:
  expect(p.locator('#turn')).to_have_text('Your turn');press(p,action)
 for p in (host,other):
  expect(p.locator('#turn')).to_have_text('Host wins')
  p.reload();expect(p.locator('#turn')).to_have_text('Host wins')
  assert p.url==path and p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert token not in p.evaluate('JSON.stringify(sessionStorage)+JSON.stringify(localStorage)')
 assert not errors and all(token not in url for url in urls)
 print('PASS: two isolated guests; revoked invitation; join; gated turns; dropped committed response; identical retry; seven-move knockout; terminal reload; code absent from storage and request URLs.')
 b.close()
