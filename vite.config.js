import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import publicCatalogPlugin from './scripts/public-catalog-plugin.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), publicCatalogPlugin()],
})
