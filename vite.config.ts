import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // ES2022 so top-level await in src/main.ts is preserved.
    target: 'es2022',
  },
});
