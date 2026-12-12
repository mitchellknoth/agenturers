// Run with local workerd and Node Playwright. Only the SDK fixture can write.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const origin = new URL(process.env.WORLD_URL || 'http://127.0.0.1:4173')
assert.equal(origin.hostname, '127.0.0.1')
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN, args: ['--enable-unsafe-swiftshader'] })
const sdk = new Client({ name: 'return-proof', version: '1' })
try {
  await sdk.connect(new StreamableHTTPClientTransport(new URL('/mcp?world=v1', origin)))
  async function call(name, args) {
    const result = await sdk.callTool({ name, arguments: args })
    assert.ok(!result.isError, result.content[0]?.text)
    return result.structuredContent
  }
  const captain = await call('enter_world', { name:'Marshal', role:'warden', party:['Glasswing'] })
  const guest = await call('enter_world', { name:'Glasswing', role:'seer' })
  const auth = { expectedHero:captain.self.id, token:captain.token }
  let state = captain
  async function act(action, extra = {}) {
    await delay(state.tactics.cooldownMs + 10)
    state = await call('act_in_world', { ...auth, rev:state.self.rev, action, ...extra })
  }
  await act('assign', { member:'Glasswing', controller:guest.self.id })
  const writes = []
  async function observingPage() {
    const page = await browser.newPage({ viewport:{width:390,height:844}, reducedMotion:'reduce' })
    page.on('request', req => {
      const path = new URL(req.url()).pathname
      if (path.startsWith('/world/') && path !== '/world/watch') writes.push(path)
    })
    await page.addInitScript(() => Object.defineProperty(navigator,'clipboard',{
      value:{writeText:async text=>{
        if (window.clipboardMode === 'deny') throw Error('Clipboard denied')
        if (window.clipboardMode === 'pending') await new Promise((_, reject) => {
          window.denyCopy = () => reject(Error('Clipboard denied'))
        })
        window.copied=text
      }}
    }))
    await page.goto(new URL('/?watch='+captain.self.id,origin).href)
    await page.locator('#company').click()
    assert.equal(await page.getByRole('button',{name:'Return to Cinderwatch…'}).count(),0)
    await page.getByRole('button',{name:'Shared expedition',exact:true}).click()
    return page
  }
  const [page, deniedPage, pendingPage] = await Promise.all(Array.from({length:3}, observingPage))
  const button = name => page.getByRole('button',{name,exact:true})
  const party = () => page.locator('#company').click()
  // Simulate two wins while the watcher tracks this plan. A real shared window
  // protects every turn, including the linked guest's slot.
  const startRev = state.self.rev, startKills = state.self.kills
  while (state.self.kills < 2 && state.self.rev - startRev < 24) {
    const linked = state.battle && state.party[state.battle.slot].controlled
    const identity = linked ? {expectedHero:guest.self.id, token:guest.token} : auth
    const ready = await call('await_party_turn', {...identity,captain:captain.self.id,startRev,startKills})
    assert.equal(ready.status,'ready',ready.reason)
    let action, extra = {}
    if (state.battle) {
      const foe = ready.enemies.find(enemy => enemy.id === ready.battle.target)
      action = linked && !foe.markedMs && foe.hp > foe.forecast.strikeDamage ? 'mark' : 'strike'
      extra.target = state.battle.target
    } else {
      const foe = state.self.kills ? state.hunts.find(h=>h.id==='e-39') : {id:'e-0',x:6,z:-5}
      const near = state.enemies.find(e=>e.id===foe.id && e.inRange)
      action = near ? 'engage' : 'move'
      extra = near ? {target:near.id} : {x:foe.x,z:foe.z}
    }
    await delay(ready.tactics.cooldownMs+10)
    state = await call(linked?'companion_turn':'act_in_world',{...identity,...(linked && {captain:captain.self.id}),
      rev:ready.self.rev, expedition:ready.expedition, action,...extra})
  }
  assert.equal(state.self.kills,2)
  assert.ok(state.self.level>=3 && state.self.hp>0 && state.town===null && !state.battle)
  await page.getByText('Two victories',{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await party()
  await button('Shared expedition').waitFor()
  await button('Return to Cinderwatch…').click()
  const copy = button('All chats stopped · Copy return draft')
  if (process.env.RETURN_PROOF) {
    await mkdir(process.env.RETURN_PROOF,{recursive:true})
    for (const width of [390,1280]) {
      await page.setViewportSize({width,height:width===390?844:800})
      assert.ok(await page.locator('#panel').evaluate(el=>el.scrollWidth<=el.clientWidth))
      await page.screenshot({path:process.env.RETURN_PROOF+'/return-'+width+'.jpg',quality:88})
    }
  }
  assert.equal(await page.evaluate(()=>window.copied),undefined)
  await copy.click()
  const draft = await page.evaluate(()=>window.copied)
  assert.ok(draft.includes('expectedHero="'+captain.self.id+'"') && draft.includes('rev='+state.self.rev+' and kills=2'))
  for (const secret of [captain.token,guest.token,guest.self.id]) assert.ok(!draft.includes(secret))
  async function returnPanel(tab, mode) {
    await tab.getByText('Two victories',{exact:true}).waitFor()
    await tab.keyboard.press('Escape')
    await tab.locator('#company').click()
    await tab.getByRole('button',{name:'Return to Cinderwatch…'}).click()
    await tab.evaluate(value => { window.clipboardMode = value }, mode)
    await tab.getByRole('button',{name:'All chats stopped · Copy return draft'}).click()
  }
  await Promise.all([
    (async () => {
      await returnPanel(deniedPage, 'deny')
      const manual = deniedPage.getByRole('textbox',{name:'Copy return draft manually'})
      await manual.waitFor()
      assert.equal(await manual.inputValue(),draft)
      if (process.env.RETURN_PROOF) await deniedPage.screenshot({
        path:process.env.RETURN_PROOF+'/return-manual.jpg',quality:88
      })
      // A shared kill changes the public kill count without a captain action.
      await deniedPage.route('**/world/watch', async route => {
        const response = await route.fetch()
        const publicState = await response.json()
        assert.equal(publicState.self.rev,state.self.rev)
        publicState.self.kills++
        publicState.self.xp+=25
        await route.fulfill({response,json:publicState})
      })
      await deniedPage.locator('#copyReturn:disabled').waitFor({timeout:12000})
      assert.equal(await manual.isVisible(),false)
      assert.equal(await deniedPage.locator('#returnManual').inputValue(),'')
      assert.ok(!(await deniedPage.locator('#panel').innerText()).includes(draft))
    })(),
    (async () => {
      await returnPanel(pendingPage, 'pending')
      await pendingPage.waitForFunction(()=>typeof window.denyCopy==='function')
      await pendingPage.keyboard.press('Escape')
      await pendingPage.locator('#company').click()
      await pendingPage.getByRole('button',{name:'Shared expedition',exact:true}).click()
      await pendingPage.evaluate(async()=>{window.denyCopy();await new Promise(resolve=>setTimeout(resolve,0))})
      assert.equal(await pendingPage.locator('#heading').innerText(),'Shared expedition')
      assert.ok(await pendingPage.getByRole('button',{name:'Copy expedition for Marshal'}).isEnabled())
      assert.ok(!(await pendingPage.locator('#panel').innerText()).includes(draft))
    })(),
  ])
  await deniedPage.close()
  await pendingPage.close()
  await party()
  await button('Return to Cinderwatch…').click()
  // One separately authorized synthetic move invalidates the open draft.
  await act('move',{x:0,z:0})
  await page.locator('#copyReturn:disabled').waitFor()
  await page.reload()
  await party()
  assert.equal(await button('Return to Cinderwatch…').count(),0)
  await button('Shared expedition').click()
  await button('Copy expedition for Marshal').waitFor()
  assert.deepEqual(writes,[])
  console.log('Two local wins, private consent and stale-state gates, read-only watcher, fresh orders and responsive captures passed.')
} finally {
  await sdk.close()
  await browser.close()
}
