export function fail(code, field = 'source') {
  // Keep diagnostics independent of submitted text, including unknown keys.
  throw Object.assign(new Error(code+' ('+field+')'), {code, field})
}

export function checkText(text, field) {
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text) ||
      !text.isWellFormed()) fail('binary-content',field)
  const credential = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[a-z0-9_-]{12,}|gh[pousr]_[a-z0-9]{16,}|github_pat_[a-z0-9_]{16,}|AKIA[A-Z0-9]{16}|Bearer\s+[a-z0-9._~+/-]{8,})/i
  const assignment = /\b(?:api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|password|client[-_ ]?secret)\s*["']?\s*[:=]\s*["']?\S/i
  if (credential.test(text) || assignment.test(text)) fail('sensitive-content',field)
  const link = /(?:[a-z][a-z0-9+.-]*:\/\/|\b(?:data|file|mailto|javascript):|\bwww\.|\]\s*\(|^\s*\[[^\]]+\]:\s*\S|\b(?:src|href)\s*=)/im
  const path = /(?:^|[\s("'=`])(?:[a-z]:[\\/]|\/{1,2}|\.\.?[\\/]|~\/|[\w.-]+[\\/])[\w.~-]|\b[\w.-]+\.(?:md|txt|pdf|json|ya?ml|toml|csv|py|m?js|sh|zip|tar|gz)\b/i
  if (link.test(text) || path.test(text)) fail('external-reference',field)
}

export function readJson(text) {
  let raw
  try { raw = JSON.parse(text) } catch { fail('invalid-json') }
  // JSON.parse keeps only the last duplicate. Walk the already valid tokens to
  // reject ambiguous fields, including keys written with Unicode escapes.
  const scopes = []
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}]/gs)) {
    const token = match[0]
    if (token === '{') scopes.push(new Set())
    else if (token === '}') scopes.pop()
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0,-1))
      const keys = scopes.at(-1)
      if (keys.has(key)) fail('duplicate-json-field')
      keys.add(key)
    }
  }
  return raw
}
