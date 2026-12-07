import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // `src/lib/supabase.ts` must ride in this chunk with the client it
            // wraps. Split apart, Rolldown emitted two `supabase-*` chunks that
            // imported each other, and the app died on load with
            // `TypeError: e is not a function` before React ever rendered.
            {
              name: 'supabase',
              test: /(node_modules[\\/](@supabase|iceberg-js|cookie))|(src[\\/]lib[\\/]supabase\.ts)/,
            },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/](react-router|@remix-run)/ },
            { name: 'query', test: /node_modules[\\/]@tanstack/ },
          ],
        },
      },
    },
  },
})
