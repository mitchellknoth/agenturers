import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('./', import.meta.url)
for (const [entry, template, out] of [
  ['game.mjs', 'index.html', 'duel'],
  ['frontier.mjs', 'world.html', 'index'],
]) {
  const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(root),
    entryPoints: [entry],
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    target: 'es2022',
    legalComments: 'inline',
    loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl' },
    outdir: 'dist',
  })
  const html = await readFile(new URL(template, root), 'utf8')
  const js = outputFiles.find((f) => f.path.endsWith('.js')).text.replaceAll(/<\/script/gi, '<\\/script')
  const css = outputFiles.find((f) => f.path.endsWith('.css')).text
  const notices = await Promise.all(
    ['three', '@fontsource/cinzel', '@fontsource/eb-garamond'].map((pkg) =>
      readFile(new URL('../node_modules/' + pkg + '/LICENSE', root), 'utf8'),
    ),
  )
  const page = html
    .replace(
      '</body>',
      () => '<script type="text/plain" id="licenses">' + notices.join('\n') + '</script></body>',
    )
    .replace('<!-- CSS -->', () => '<style>' + css + '</style>')
    .replace('<!-- GAME -->', () => '<script>' + js + '</script>')
  if (Buffer.byteLength(page) > 8 * 1024 * 1024) throw Error('Grok Bot card exceeds 8 MiB')
  await mkdir(new URL('dist/', root), { recursive: true })
  await writeFile(new URL('dist/' + out + '.html', root), page)
  console.log('Built Grok Bot card', out, Buffer.byteLength(page), 'bytes')
}
