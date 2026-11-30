import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: { port: 5173, strictPort: true },
  // maplibre-gl alone is ~1 MB and h3-js ~0.2 MB; the intro and GSAP are split into their own lazy chunk
  build: { chunkSizeWarningLimit: 1800 },
})
