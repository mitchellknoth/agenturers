import { heroId } from './orders.mjs'
import { copyText } from './clipboard.mjs'

// Only the captain's public watch URL belongs in a shared scene. Never
// forward an incoming fragment, extra fields or an enclosing app's origin.
export function publicWatchBase(url, id) {
  if (
    heroId(id) && ['https:', 'http:'].includes(url.protocol) && url.pathname === '/' &&
    !url.username && !url.password && url.search === '?watch=' + id
  ) return url.origin + '/?watch=' + id
}

export function sceneLinks(panel, choose) {
  const button = document.getElementById('copyScene')
  const address = document.getElementById('sceneAddress')
  const label = document.getElementById('sceneLabel')
  const caption = document.getElementById('copyCaption')
  let pending
  function reset() {
    pending = undefined
    button.hidden = !choose.value
    button.setAttribute('aria-label', 'Copy link to this public scene')
    caption.textContent = 'Copy link'
    label.textContent = 'Scripted dialogue'
    label.htmlFor = choose.id
    choose.hidden = false
    address.hidden = true
    address.value = ''
  }
  address.onclick = () => address.select()
  choose.onchange = reset
  panel.onclose = () => {
    if (!panel.open) reset()
  }
  button.onclick = async () => {
    if (!address.hidden) {
      reset()
      choose.focus()
      return
    }
    if (!panel.open || pending || !choose.value) return
    const focus = document.activeElement
    const url = choose.value
    const ticket = (pending = {})
    const current = () => panel.open && pending === ticket && choose.value === url
    try {
      if ((await copyText(url, current)) && current()) {
        caption.textContent = 'Copied'
        label.textContent = 'Public link · last 24 actions'
      }
    } catch {
      if (!current()) return
      // The manual address occupies the selector's space. Never remove
      // the selector while the reader is already choosing another fight.
      if (document.activeElement === choose && choose !== focus) {
        label.textContent = 'Copy failed. Try again.'
        return
      }
      label.htmlFor = address.id
      label.textContent = 'Copy public link'
      choose.hidden = true
      address.hidden = false
      address.value = url
      caption.textContent = 'Back'
      button.setAttribute('aria-label', 'Back to scene choices')
      if (document.activeElement === focus) {
        address.focus()
        address.select()
      }
    } finally {
      if (pending === ticket) pending = undefined
    }
  }
  return reset
}
