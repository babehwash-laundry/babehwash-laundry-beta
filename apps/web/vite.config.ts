import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    port: 3760,
    strictPort: true,
    host: 'localhost',
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart({
      router: {
        routeFileIgnorePattern: '\\.test\\.tsx?$',
      },
    }),
    viteReact(),
    tailwindcss(),
  ],
  ssr: {
    noExternal: [/^@babehwash-laundry-beta\/shared/],
  },
})
