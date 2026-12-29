import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    sourcemap: false,
    target: 'es2022',
    assetsInlineLimit: 4096,
  },
  server: {
    port: 5173,
    strictPort: false,
    watch: {
      ignored: [
        '**/public/audio/**',
        '**/docs/**',
        '**/refs/**',
        /(^|[\\/])docs([\\/]|$)/,
        '**/refs/**',
        /(^|[\\/])refs([\\/]|$)/,
        '**/*.crdownload',
        '**/*.tmp',
        '**/*.zip',
      ],
    },
  },
});
