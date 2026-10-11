// Builds the app together with the spike pages, to measure what taglib-wasm adds to the bundle.
// Usage: npx vite build --config spikes/vite.config.ts --outDir <dir>
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

export default defineConfig({
  root,
  build: {
    rollupOptions: {
      input: { app: `${root}/index.html`, spike: `${root}/spikes/tag-write.html` },
    },
  },
})
