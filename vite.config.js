import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Schreibt sw.js mit der Liste aller Dateien, die zum Spielen ohne Netz nötig sind. */
function offline() {
  return {
    name: 'kleiki-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((file) => file !== 'index.html' && !file.endsWith('.map'));
      // Die Musik ist groß und nur auf Wunsch zu hören, ohne Netz fehlt sie eben.
      const fixed = readdirSync('public', { recursive: true }).filter((file) => statSync(`public/${file}`).isFile() && !file.startsWith('music/'));
      const files = ['/', ...[...built, ...fixed].map((file) => `/${file}`).sort()];
      // Neue Nummer, sobald sich irgendetwas ändert.
      const hash = createHash('sha256').update(files.join()).update(String(bundle['index.html']?.source));
      for (const file of fixed) hash.update(readFileSync(`public/${file}`));
      const header = `const VERSION = '${hash.digest('hex').slice(0, 12)}';\nconst FILES = ${JSON.stringify(files)};\n`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: header + readFileSync('src/sw.js', 'utf8') });
    },
  };
}

export default defineConfig({
  plugins: [offline()],
  build: {
    // Vorab geladene Teile passen nicht zum Service Worker, der Browser warnt dann
    // („service worker resource mismatch“). Es ginge nur um eine winzige Datei.
    modulePreload: false,
    // Die Engine nutzt top-level await und import.meta.url.
    target: 'es2022',
    // .wasm und .data immer als eigene Dateien ausliefern.
    assetsInlineLimit: 0,
    // Three.js allein ist größer als die Standard-Warnschwelle.
    chunkSizeWarningLimit: 900,
  },
});
