import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
const port = Number(process.env.AGENTURERS_PORT || 4173)
createServer((req, res) => {
  if (req.url.split('?')[0] !== '/') return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(readFileSync(new URL('dist/index.html', import.meta.url)))
}).listen(port, '127.0.0.1', () => console.log('Agenturers at http://127.0.0.1:' + port))
