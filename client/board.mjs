const starters = {
  mark: {name:'Giltwing', role:'Utility', signature:'Dust Trace', effect:'Mark boss'},
  guard: {name:'Vaultback', role:'Defense', signature:'Shell Fold', effect:'Shield 5'},
  strike: {name:'Cinderlance', role:'Offense', signature:'Wick Pierce', effect:'Deal 3, or 7 if marked'},
}

export function describeMove(action) {
  const {signature, effect} = starters[action]
  return signature + ' · ' + effect
}

export function renderParty(container, copy = null) {
  container.replaceChildren(...Object.entries(starters).map(([action, starter]) => {
    const imported = copy?.card.move === action
    const button = document.createElement('button')
    button.id = action
    if (imported) button.dataset.copyId = copy.id
    const role = document.createElement('span'), name = document.createElement('strong')
    role.textContent = (imported ? copy.card.primaryClass : starter.role) + ' · Common'
    name.textContent = imported ? copy.card.name : starter.name
    button.append(role, name, describeMove(action))
    return button
  }))
}

export function meters(s) {
  return 'Turn '+s.turn+' · Boss '+s.boss+'/20 · Party '+s.hp+'/11 · Shield '+s.shield+
    ' · '+(s.mark?'Marked':'Unmarked')+' · Incoming '+[5,7,4][(s.turn-1)%3]
}

export function showTurnResult(element, state) {
  let message = ''
  if (state) {
    const outcome = state.boss === 0 ? 'Victory. ' : state.hp === 0 ? 'Defeat. ' : ''
    message = outcome + 'Turn ' + state.turn + '. ' + state.message
  }
  // Busy states and receipt retries repaint the same snapshot.
  if (element.textContent !== message) element.textContent = message
}
