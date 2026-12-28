import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { chronoApiPlugin } from './server/chronoApi.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), chronoApiPlugin()],
})
