// Serves a production build for the service worker e2e tests (e2e/pwa.spec.ts, REQ-UI-011).
// Usage: node scripts/e2e-preview-server.mjs <dist dir> <port>
//
// Like `vite preview`, plus one test hook: a request carrying the cookie `e2e-sw-version=<n>` gets a sw.js
// with a different byte content, which the browser treats as a newly published version of the app.
// The cookie is per browser context, so parallel tests don't see each other's "new versions".
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'

const [dir, port] = process.argv.slice(2)
if (!dir || !port) throw new Error('usage: e2e-preview-server.mjs <dist dir> <port>')
const root = normalize(join(process.cwd(), dir))

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  const path = normalize(join(root, decodeURIComponent(pathname === '/' ? '/index.html' : pathname)))
  if (path !== root && !path.startsWith(root + sep)) return res.writeHead(403).end()
  let body
  try {
    body = await readFile(path)
  } catch {
    return res.writeHead(404).end()
  }
  const version = /(?:^|;\s*)e2e-sw-version=(\w+)/.exec(req.headers.cookie ?? '')?.[1]
  if (pathname === '/sw.js' && version) body = Buffer.concat([body, Buffer.from(`\n// e2e version ${version}\n`)])
  res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' })
  res.end(body)
}).listen(Number(port), 'localhost', () => console.log(`serving ${dir} on http://localhost:${port}`))
