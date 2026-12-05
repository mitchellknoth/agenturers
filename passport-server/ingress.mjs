// Import only in the server-side ingress. The caller supplies its private namespace binding.
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('')
async function digest(secret) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))))
}

export async function issueGuest(env, starterDefinitionIds) {
  const playerId = crypto.randomUUID()
  const secret = hex(crypto.getRandomValues(new Uint8Array(32)))
  const progress = await env.PASSPORTS.getByName(playerId).initialize(await digest(secret), starterDefinitionIds)
  return {credential:playerId+'.'+secret, playerId, progress}
}

export async function authenticateGuest(env, credential) {
  if (typeof credential !== 'string' || credential.length !== 101 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[0-9a-f]{64}$/.test(credential)) return null
  const [playerId, secret] = credential.split('.')
  const progress = await env.PASSPORTS.getByName(playerId).authenticate(await digest(secret))
  return progress ? {playerId, progress} : null
}
