import { createServer } from 'node:http'
import { readFile, watch } from 'node:fs'
import { extname } from 'node:path'
import { build } from './build.js'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
}

build()
let timer
for (const dir of ['src', 'content']) {
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      try { build() } catch (error) { console.error(error.message) }
    }, 100)
  })
}

const port = Number(process.env.PORT || 4173)
createServer((req, res) => {
  const path = req.url.split('?')[0]
  const file = path.endsWith('/') ? path + 'index.html' : path
  if (!/^\/(?:(?:en|fr|es)\/)?(?:assets\/|cases\/)?[\w-]+\.\w+$/.test(file)) return res.writeHead(404).end()
  readFile('dist' + file, (error, bytes) => {
    if (error) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' })
    res.end(bytes)
  })
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`))
