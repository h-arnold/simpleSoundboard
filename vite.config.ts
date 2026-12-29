import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the site from https://<user>.github.io/<repo>/
  base: '/simpleSoundboard/',
  build: {
    // ES2022 so top-level await in src/main.ts is preserved.
    target: 'es2022',
  },
});
