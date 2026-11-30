import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
    // 'Ask Dig Once' chat server (web/server/chat.mjs); the app works without it
    proxy: { '/api': 'http://127.0.0.1:8791' },
  },
  preview: { proxy: { '/api': 'http://127.0.0.1:8791' } },
  // maplibre-gl alone is ~1 MB; the app is a single-page local demo
  build: { chunkSizeWarningLimit: 1800 },
})
