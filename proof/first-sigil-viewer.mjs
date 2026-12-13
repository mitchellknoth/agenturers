// Run as the optional acceptance module for proof/first-sigil.mjs.
// Give the browser just the spectator address and the public revisions.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export default function check({ origin, id, kill, attune }) {
  const viewer = fileURLToPath(new URL('./first-sigil-viewer.py', import.meta.url))
  const run = spawnSync(process.env.PYTHON || 'python3', [viewer], {
    input: JSON.stringify({ origin, id, win: kill.after.rev, choice: attune.after.rev, sigil: attune.after.sigil }),
    stdio: ['pipe', 'inherit', 'inherit'],
    timeout: 120_000,
  })
  if (run.error) throw run.error
  if (run.status !== 0) throw new Error('First sigil scene did not pass')
}
