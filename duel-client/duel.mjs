const $=id=>document.getElementById(id)
const moves=['strike','guard','mark']
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v)
const code=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)
const seatName=n=>n===0?'Host':'Challenger'
let player=null, ref={}, snap=null, busy=false, healthy=false, guestNeeded=false, invite=null
function save(){sessionStorage.setItem('iron-ring.'+player,JSON.stringify(ref))}
function note(s){$('status').textContent=s}
async function api(path,method='GET',body){
 const res=await fetch(path,{method,cache:'no-store',redirect:'error',credentials:'same-origin',signal:AbortSignal.timeout(10000),
 ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 if(!res.ok){
  const messages={400:'The request was invalid.',401:'Session expired. Reconnect to enter again.',403:'Access denied. Check your seat or invitation.',404:'Duel unavailable.',409:'The duel changed. Refreshing the board.',429:'Too many requests. Try again shortly.'}
  throw Object.assign(new Error(messages[res.status]||'Server unavailable. Try reconnecting.'),{status:res.status})
 }
 return res.json()
}
function principal(p){
 if(typeof p?.playerId!=='string'||!p.playerId.length)throw Error('Guest response unreadable.')
 if(player!==p.playerId){
  player=p.playerId;snap=null;invite=null;ref={}
  try{const r=JSON.parse(sessionStorage.getItem('iron-ring.'+player));if(uuid(r?.id)){ref={id:r.id};const p=r.pending;if(p&&moves.includes(p.action)&&uuid(p.commandId)&&Number.isSafeInteger(p.expectedSeq))ref.pending=p}}catch{}
 }
 guestNeeded=false
}
function clear(){ref={};snap=null;invite=null;save()}
async function read(){
 if(!ref.id)return
 const d=await api('/duels/'+ref.id+'?after=0'),s=d?.state
 if(d.id!==ref.id||d.rules!=='private-duel-v1'||![0,1].includes(d.seat)||!['active','closed','finished','waiting'].includes(d.phase)||
 !Number.isSafeInteger(d.seq)||d.seq<0||d.seq>40||s?.ply!==d.seq||![0,1,null].includes(s.turn)||
 !Array.isArray(s.hp)||s.hp.length!==2||!s.hp.every(v=>Number.isInteger(v)&&v>=0&&v<=6)||
 ![s.guard,s.mark].every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>typeof v==='boolean'))||
 !Array.isArray(d.events)||d.events.length!==d.seq||!d.events.every((e,i)=>e.seq===i+1&&moves.includes(e.action)&&[0,1].includes(e.seat))||
 (d.phase==='finished'&&(!d.terminal||![0,1,null].includes(d.terminal.winnerSeat)||d.terminal.rated!==false)))throw Error('Unsupported duel snapshot.')
 snap=d;healthy=true;if(d.phase!=='waiting')invite=null
}
async function connect(){
 try{principal(await api('/passport'))}catch(e){if(e.status!==401)throw e;player=null;ref={};snap=null;invite=null;guestNeeded=true;return}
 try{await read()}catch(e){if(e.status===404||e.status===403)clear();throw e}
}
function paint(){
 const phase=snap?.phase,terminal=phase==='finished'||phase==='closed'
 $('guest').hidden=!guestNeeded;$('lobby').hidden=!player||!!ref.id
 $('share').hidden=!invite||phase!=='waiting'
 $('hostCode').value=$('share').hidden?'':invite.token;$('hostId').value=$('share').hidden?'':ref.id
 if(invite)$('expiry').textContent='Share privately before '+new Date(invite.until).toLocaleTimeString()+'. Reloading hides the code.'
 $('board').hidden=!snap;$('close').hidden=phase!=='waiting'||snap.seat!==0;$('leave').hidden=!terminal
 $('retry').hidden=!ref.pending
 for(const id of ['create','join','guest','close','retry','connect','leave'])$(id).disabled=busy
 if(!snap)return
 const s=snap.state
 $('seat').textContent='Your seat · '+seatName(snap.seat)
 $('turn').textContent=phase==='waiting'?'Waiting for challenger':phase==='closed'?'Invitation revoked':phase==='finished'?(snap.terminal.winnerSeat===null?'Draw':seatName(snap.terminal.winnerSeat)+' wins'):s.turn===snap.seat?'Your turn':'Opponent’s turn'
 $('vitals').replaceChildren(...[0,1].map(i=>{const p=document.createElement('p');p.textContent=seatName(i)+' · '+s.hp[i]+'/6 HP'+(s.guard[i]?' · Guarded':'')+(s.mark[i]?' · Mark ready':'');return p}))
 for(const a of moves)$(a).disabled=busy||!healthy||!!ref.pending||phase!=='active'||s.turn!==snap.seat
 const e=snap.events.at(-1);$('last').textContent=e?'Move '+e.seq+' · '+seatName(e.seat)+' played '+e.action+'.':''
}
async function work(fn,quiet=false){
 if(busy)return
 busy=true;if(!quiet)paint()
 try{const msg=await fn();if(!quiet)note(msg||(ref.pending?'Pending move saved. Retry to confirm.':guestNeeded?'Enter to create or join a duel.':'Connected.'))}
 catch(e){healthy=false;note(e.message+' Use Reconnect to refresh.')}
 finally{busy=false;paint()}
}
$('connect').onclick=()=>work(connect)
$('guest').onclick=()=>work(async()=>{principal(await api('/guest','POST'))})
$('create').onclick=()=>work(async()=>{const d=await api('/duels','POST');if(!uuid(d.id)||!code(d.invite)||!Number.isSafeInteger(d.expiresAt))throw Error('Invalid invitation response.')
 ref={id:d.id};save();invite={token:d.invite,until:d.expiresAt};await read()})
$('join').onclick=()=>work(async()=>{
 const id=$('match').value.trim(),token=$('code').value.trim()
 if(!uuid(id)||!code(token))throw Error('Enter the complete match ID and invitation code.')
 ref={id};save()
 try{await api('/duels/'+id+'/join','POST',{invite:token})}
 catch(e){try{await read()}catch{if(e.status===403||e.status===404)clear();throw e}}
 $('match').value='';$('code').value='';await read()
})
$('close').onclick=()=>work(async()=>{await api('/duels/'+ref.id+'/close','POST');await read()})
$('leave').onclick=()=>work(async()=>{clear()})
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(ref.id+'\n'+invite.token);note('Copied match ID and invitation code.')}catch{note('Select and copy the two fields above.')}}
async function submit(){
 const p=ref.pending
 try{const a=await api('/duels/'+ref.id+'/commands','POST',p)
 if(a.seq!==p.expectedSeq+1||a.commandId!==p.commandId)throw Error('Move confirmation unreadable.')}
 catch(e){if([400,403,409].includes(e.status)){delete ref.pending;save();await read();return e.message}throw e}
 delete ref.pending;save();await read()
}
for(const action of moves)$(action).onclick=()=>work(async()=>{ref.pending={expectedSeq:snap.seq,commandId:crypto.randomUUID(),action};save();return submit()})
$('retry').onclick=()=>work(submit)
setInterval(()=>{if(!document.hidden&&healthy&&!busy&&!ref.pending&&snap&&(snap.phase==='waiting'||(snap.phase==='active'&&snap.state.turn!==snap.seat)))work(read,true)},1800)
work(connect)
