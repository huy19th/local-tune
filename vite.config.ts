/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Pre-bundle the scan worker's dependencies. Otherwise the dev server discovers them when the worker first
  // loads and reloads the page, killing the scan.
  optimizeDeps: { include: ['music-metadata', 'dexie'] },
  server: { port: 3000, strictPort: true },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
