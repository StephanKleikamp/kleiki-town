import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Die Engine nutzt top-level await und import.meta.url.
    target: 'es2022',
    // .wasm und .data immer als eigene Dateien ausliefern.
    assetsInlineLimit: 0,
  },
});
