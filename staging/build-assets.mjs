import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'

const root = new URL('../',import.meta.url)
const output = new URL('.wrangler/assets/',import.meta.url)
rmSync(output,{recursive:true,force:true})

function copy(source, path) {
  const destination = new URL(path,output)
  mkdirSync(new URL('.',destination),{recursive:true})
  copyFileSync(new URL(source,root),destination)
}

// These directories contain the public client. Skip test trees, dotfiles and local inputs.
for (const directory of ['', 'portable/']) {
  for (const entry of readdirSync(new URL('client/'+directory,root),{withFileTypes:true})) {
    if (entry.isFile() && /^[\w-]+\.(?:html|css|mjs)$/.test(entry.name)) {
      const path = directory+entry.name
      copy('client/'+path,path)
    }
  }
}
// The local Node server exposes these two shared combat modules at the same URLs.
for (const path of ['hollow-v1/fight.mjs','hollow-v1/modules/enhancements.mjs']) {
  copy('match-server/'+path,path)
}
