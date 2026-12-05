const $ = id => document.getElementById(id)
const actions = ['mark','guard','strike','end']
const uuid = /^[a-f0-9-]{36}$/
const integer = n => Number.isSafeInteger(n) && n >= 0
const string = s => typeof s === 'string' && s.length > 0 && s.length <= 512
let player = null, ref = {}, snapshot = null, busy = false, guestNeeded = false, synced = false
async function api(path, method='GET', body) {
  const response = await fetch(path,{method,credentials:'same-origin',cache:'no-store',redirect:'error',
    signal:AbortSignal.timeout(12000),...(body ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})})
  if (!response.ok) throw Object.assign(new Error('Server returned '+response.status+'.'),{status:response.status})
  return response.json()
}
function key(){return 'agenturers.quest.v1.'+player}
function remember(){sessionStorage.setItem(key(),JSON.stringify(ref))}
function saved(){
  try {
    const x=JSON.parse(sessionStorage.getItem(key()))
    if(!x || !uuid.test(x.id) || !integer(x.seq)) return {}
    const p=x.pending
    if(p && (!actions.includes(p.action)||!uuid.test(p.commandId)||!integer(p.expectedSeq)))return {id:x.id,seq:0}
    return {id:x.id,seq:x.seq,pending:p}
  } catch{return {}}
}
let stamped=false, settlementTimer
function passport(data){
  const p=data?.progress
  if(!string(data?.playerId)||!integer(p?.playerXp)||!Array.isArray(p.badges)||!p.badges.every(b=>string(b?.id))||
    !Array.isArray(p.copies)||!p.copies.every(c=>string(c?.copyId)&&string(c.definitionId)&&integer(c.xp)))throw Error('The server sent unreadable passport data.')
  if(player!==data.playerId){player=data.playerId;ref=saved();snapshot=null;synced=false}
  stamped=p.badges.some(b=>b.id==="hollow-meridian")
  guestNeeded=false
  $('progress').textContent=p.playerXp+' player XP · '+(p.badges.map(b=>b.id).join(', ')||'No stamps yet')
  $('inventory').replaceChildren(...p.copies.map(c=>{const li=document.createElement('li');li.textContent=c.definitionId+' · '+c.xp+' XP';return li}))
}
function accept(data){
  const s=data?.state
  if(!uuid.test(data?.matchId)|| (ref.id && data.matchId!==ref.id)||data.version!=='hollow-meridian-v1'||!integer(data.seq)||
    !s||![s.hp,s.boss,s.shield,s.mark,s.turn].every(integer)||s.turn<1||!string(s.message)||
    !Array.isArray(s.used)||!s.used.every(a=>actions.includes(a)))throw Error('The server sent an unsupported quest state.')
  snapshot=s;ref.id=data.matchId;ref.seq=data.seq;remember();synced=true
}
async function read(){
  if(!ref.id)return
  const path='/matches/'+ref.id+'?after='
  try{accept(await api(path+ref.seq))}
  catch(e){if(e.status===400){accept(await api(path+'0'));return}
    if([403,404].includes(e.status)){ref={};remember();snapshot=null}throw e}
}
async function connect(){
  synced=false
  try{passport(await api('/passport'))}catch(e){
    if(e.status!==401)throw e
    player=null;ref={};snapshot=null;guestNeeded=true
    $('progress').textContent='Enter as a guest to open your passport.';$('inventory').replaceChildren();return
  }
  await read()
  watchSettlement()
}
function watchSettlement(){
  clearTimeout(settlementTimer)
  const match=ref.id, owner=player
  let attempts=0
  async function poll(){
    if(ref.id!==match||player!==owner||snapshot?.boss!==0||stamped)return
    try{const data=await api('/passport');if(ref.id!==match||player!==owner||data.playerId!==owner)return;passport(data)}catch{/* Reconnect remains available. */}
    if(!stamped&&++attempts<8)settlementTimer=setTimeout(poll,1500)
  }
  if(snapshot?.boss===0&&!stamped)settlementTimer=setTimeout(poll,1200)
}
function paint(){
  const s=snapshot, terminal=s&&(s.boss===0||s.hp===0)
  $('openGuild').disabled=!player;
  $('guest').hidden=!guestNeeded;$('start').hidden=!player||!!ref.id&&!terminal
  $('start').textContent=terminal?'Start another quest':'Start quest'
  $('cards').hidden=$('end').hidden=!s||terminal
  $('retry').hidden=!ref.pending
  $('meters').textContent=s?'Turn '+s.turn+' · Boss '+s.boss+'/20 · Party '+s.hp+'/11 · Shield '+s.shield+' · '+(s.mark?'Marked':'Unmarked')+' · Incoming '+[5,7,4][(s.turn-1)%3]:''
  $('result').textContent=s?(terminal?(s.boss===0?'Victory. ':'Defeat. '):'')+s.message:''
  for(const a of actions)$(a).disabled=busy||!synced||!!ref.pending||!s||terminal||(a!=='end'&&(s.used.includes(a)||s.used.length>=2||a==='mark'&&s.mark>0))
  for(const id of ['guest','start','refresh','retry'])$(id).disabled=busy
  if(ref.pending)$('start').disabled=true
}
async function work(fn){
  if(busy)return
  busy=true;paint();$('status').textContent='Contacting server…'
  try{await fn();$('status').textContent=ref.pending?'An earlier move awaits confirmation. Retry it to recover its result.':guestNeeded?'Ready for guest entry.':'Connected.'}
  catch(e){synced=false;$('status').textContent=(e.status===401?'Your session expired.':e.message)+' Reconnect to refresh.'}
  finally{busy=false;paint()}
}
async function send(){
  const p=ref.pending
  try{
    const ack=await api('/matches/'+ref.id+'/commands','POST',p)
    if(ack.commandId!==p.commandId||ack.seq!==p.expectedSeq+1)throw Error('Unconfirmed move.')
  }catch(e){
    if(e.status!==409&&e.status!==400)throw e
    delete ref.pending;remember();await read();throw Error('The server rejected the move. Board refreshed.')
  }
  delete ref.pending;remember();await read()
  if(snapshot.hp===0||snapshot.boss===0){passport(await api('/passport'));watchSettlement()}
}
$('guest').onclick=()=>work(async()=>{passport(await api('/guest','POST'));await read()})
$('start').onclick=()=>work(async()=>{const data=await api('/matches','POST');const previous=ref;ref={}
  try{accept(data)}catch(e){ref=previous;throw e}})
$('refresh').onclick=()=>work(connect)
$('retry').onclick=()=>work(send)
for(const action of actions)$(action).onclick=()=>work(async()=>{
  ref.pending={action,commandId:crypto.randomUUID(),expectedSeq:ref.seq};remember();await send()
})
work(connect)

let trials = []
function choices(){
  const trial=trials.find(t=>t.id===$('trial').value)
  $('practiceResult').textContent=''
  $('choices').replaceChildren(...trial.states.map(state=>{
    const label=document.createElement('label'), select=document.createElement('select')
    label.textContent='When '+state+' '
    for(const action of trial.actions)select.add(new Option(action,action))
    label.append(select);return label
  }))
}
$('openGuild').onclick=async()=>{
  $('openGuild').disabled=true
  try{
    const data=await api('/guild/trials')
    const options=a=>Array.isArray(a)&&a.length>0&&a.length<=32&&a.every(string)
    if(!Array.isArray(data.trials)||!data.trials.length||data.trials.length>32||!data.trials.every(t=>string(t?.id)&&options(t.states)&&options(t.actions)))throw Error('Unreadable trial definitions.')
    trials=data.trials;$('trial').replaceChildren(...trials.map(t=>new Option(t.id,t.id)))
    choices();$('practiceForm').hidden=false;$('trial').focus()
  }catch(e){$('practiceResult').textContent=e.message}
  finally{$('openGuild').disabled=!player}
}
$('trial').onchange=choices
$('practiceForm').onsubmit=async event=>{
  event.preventDefault()
  const trialId=$('trial').value,input=Array.from($('choices').querySelectorAll('select'),s=>s.value)
  const controls=Array.from($('practiceForm').elements)
  controls.forEach(c=>c.disabled=true);$('openGuild').disabled=true
  try{
    const r=await api('/guild/practice','POST',{trialId,input})
    if(typeof r.passed!=='boolean'||!Array.isArray(r.checks)||!r.checks.length||!r.checks.every(c=>typeof c?.passed==='boolean'&&(c.passed||string(c.remediation))))throw Error('Unreadable practice response.')
    if(r.passed && (!string(r.receipt?.signature)||r.receipt?.payload?.trialId!==trialId||r.receipt.payload.subject!==player))throw Error('Practice receipt missing or mismatched.')
    $('practiceResult').textContent=r.passed?'Practice passed. The server recorded your practice receipt.':
      [...new Set(r.checks.filter(c=>!c.passed).map(c=>c.remediation))].join(' ')
  }catch(e){$('practiceResult').textContent=e.message}
  finally{controls.forEach(c=>c.disabled=false);$('openGuild').disabled=!player}
}
