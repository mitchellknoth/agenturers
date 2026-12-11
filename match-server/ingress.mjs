import { authenticateGuest, issueGuest } from '../passport-server/ingress.mjs'
import { slotForMove } from './hollow-v1/fight.mjs'
import { isSelection, validateCard } from './card.mjs'
import { readJson } from '../client/portable/guards.mjs'
export const definitions = ['giltwing','vaultback','cinderlance']
export function selectRoster(copies) {
  const roster = {}
  for (const definition of definitions) {
    const copy = copies.find(c => c.definitionId === definition)
    if (!copy) return null
    roster['copy-'+definition] = copy.copyId
  }
  return roster
}
const reply = (status,body,headers) => Response.json(body,{status,headers:{'cache-control':'no-store',...headers}})
async function boundedText(req, limit=4096) {
  if (!req.body) return ''
  const reader=req.body.getReader(), chunks=[]
  let size=0
  while (true) {
    const {value,done}=await reader.read()
    if (done) break
    size+=value.length
    if(size>limit){await reader.cancel(); return null}
    chunks.push(value)
  }
  return new Response(new Blob(chunks)).text()
}
export async function handle(request, env, authenticate=authenticateGuest, policy) {
  const url=new URL(request.url)
  const cookie=request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-agenturers=([^;]+)/)?.[1]
  if (url.pathname==='/guest' && request.method==='POST') {
    if (request.headers.get('origin')!==url.origin || await boundedText(request,0)!=='') return reply(400,{error:'same-origin empty request required'})
    const denied = await policy?.admit(env)
    if (denied) return denied
    const {credential,...guest}=await issueGuest(env,definitions)
    return reply(201,guest,{'set-cookie':'__Host-agenturers='+credential+'; Path=/; HttpOnly; Secure; SameSite=Lax'})
  }
  const passport=url.pathname==='/passport' && request.method==='GET'
  const approve=url.pathname==='/cards' && request.method==='POST'
  const create=url.pathname==='/matches' && request.method==='POST'
  const route=/^\/matches\/([0-9a-f-]{36})(\/commands)?$/.exec(url.pathname)
  const command=route?.[2] && request.method==='POST'
  if (!passport && !approve && !create && !command && !(route && !route[2] && request.method==='GET')) return reply(404,{error:'unknown route'})
  const bearer=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!bearer && request.method==='POST' && request.headers.get('origin')!==url.origin) return reply(403,{error:'origin required'})
  const principal=await authenticate(env,passport ? cookie : bearer || cookie)
  if (!principal) return reply(401,{error:'authentication required'})
  const owner=principal.playerId
  const denied = await policy?.authenticated(env,owner,create)
  if (denied) return denied
  if (passport) return reply(200,principal)
  let result
  if (approve || create || command) {
    const text=await boundedText(request)
    if (text===null) return reply(413,{error:'body too large'})
    let input
    if (!create || text.length) {
      try { input=readJson(text) } catch { return reply(400,{error:'invalid JSON'}) }
    }
    if (approve) {
      const card = await validateCard(input)
      if (!card) return reply(400,{error:'invalid card projection'})
      result = await env.PASSPORTS.getByName(owner).approveCard(card)
    } else if (create) {
      const roster=selectRoster(principal.progress.copies)
      if(!roster) return reply(409,{error:'starter roster incomplete'})
      let card = null
      if (text.length) {
        if (!isSelection(input)) return reply(400,{error:'invalid card selection'})
        card = await env.PASSPORTS.getByName(owner).ownedCard(input.copyId,input.combatRevision)
        if (!card) return reply(403,{error:'owned card required'})
        roster[slotForMove(card.move)] = card.copyId
      }
      const id=crypto.randomUUID()
      result=await env.MATCHES.getByName(id).create(id,owner,roster,null,card)
    } else {
      result=await env.MATCHES.getByName(route[1]).command(owner,input)
    }
  } else {
    const cursor=url.searchParams.get('after')??'0'
    if (!/^\d{1,15}$/.test(cursor)) return reply(400,{error:'invalid cursor'})
    result=await env.MATCHES.getByName(route[1]).read(owner,Number(cursor))
  }
  return reply(result.status,result)
}
export default {fetch:(request,env)=>handle(request,env)}
