// A cut can change the command between pointerdown (or Space) and click.
// A synthetic or assistive click without a prior press acts on the current view.
export function onPress(button, command, activate, afterCut) {
  let pointer, key
  button.onpointerdown = (event) => {
    if (event.isPrimary && event.button === 0) pointer = command()
  }
  button.onpointercancel = () => { pointer = undefined }
  button.onkeydown = (event) => {
    if (!event.repeat && event.key === ' ') key = command()
  }
  button.onblur = () => { key = undefined }
  button.onclick = (event) => {
    const requested = event.detail ? pointer : key
    if (event.detail) pointer = undefined
    else key = undefined
    if (requested !== undefined && requested !== command()) return afterCut?.()
    activate(event)
  }
}
