// The OS can finish a write after its dialog is gone. Reserve the next
// position before waiting, so the newer draft always reaches it last.
// Leave the idle path synchronous through writeText for user activation.
let tail
export async function copyText(text, current) {
  const previous = tail
  let release
  const done = new Promise((resolve) => (release = resolve))
  tail = done
  try {
    if (previous) await previous
    if (!current()) return false
    await navigator.clipboard.writeText(text)
    return true
  } finally {
    if (tail === done) tail = null
    release()
  }
}
