import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: { port: 5173, strictPort: true },
  // maplibre-gl alone is ~1 MB; the app is a single-page local demo
  build: { chunkSizeWarningLimit: 1600 },
})
