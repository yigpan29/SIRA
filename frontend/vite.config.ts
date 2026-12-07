import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// En desarrollo, /api se reenvía al backend (por defecto el publicado por Docker Compose).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': process.env.SIRA_API_URL ?? 'http://localhost:8000',
    },
  },
})
