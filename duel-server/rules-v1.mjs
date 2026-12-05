export const version='private-duel-v1'
export const actions=['strike','guard','mark']
export const initial=()=>({hp:[6,6],guard:[false,false],mark:[false,false],turn:0,ply:0})
export function advance(previous,seat,action){
  if(previous.turn!==seat || !actions.includes(action)) throw Error('invalid move')
  const state=structuredClone(previous), other=1-seat
  if(action==='guard') state.guard[seat]=true
  if(action==='mark') state.mark[seat]=true
  if(action==='strike'){
    state.hp[other]=Math.max(0,state.hp[other]-2-(state.mark[seat]?2:0)+(state.guard[other]?1:0))
    state.mark[seat]=false
    state.guard[other]=false
  }
  state.ply++
  state.turn=state.hp[other]===0 || state.ply===40 ? null : other
  return state
}
