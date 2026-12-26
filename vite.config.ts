import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // "/<repository>/" on GitHub Pages. Set by the deploy workflow.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
})
