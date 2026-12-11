import { readFile } from 'node:fs/promises'
import { projectCatalog, pilots } from './pilots.mjs'
const catalog = JSON.parse(await readFile(process.argv[2], 'utf8'))
const roster = projectCatalog(catalog)
const aliases = roster.map((p) => [pilots.findIndex((x) => x.name === p.name), p.label])
const url = new URL(process.argv[3] || 'https://agenturers-grok.mitchellknoth.workers.dev/')
url.hash = 'fleet=' + encodeURIComponent(JSON.stringify(aliases))
console.log(url.href)
