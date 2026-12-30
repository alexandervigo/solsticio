import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    sourcemap: false,
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/')) return 'three-addons';
          if (id.includes('node_modules/three/')) return 'three-core';
          if (id.includes('node_modules/howler/')) return 'howler';
          return undefined;
        },
      },
    },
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
        /(^|[\\/])refs([\\/]|$)/,
        '**/*.crdownload',
        '**/*.tmp',
        '**/*.zip',
      ],
    },
  },
});
