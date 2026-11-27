import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/v1': { target: process.env.API_PROXY ?? 'http://127.0.0.1:8000', changeOrigin: true } },
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: { output: { manualChunks: { firebase: ['firebase/app', 'firebase/auth'] } } },
  },
})
