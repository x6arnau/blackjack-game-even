import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';

// Full reload on any src/ change so module-level SDK singletons (bridge, session) are
// re-initialised instead of hot-swapped. Matches both POSIX and Windows separators.
const evenHudFullReload = (): PluginOption => ({
  name: 'even-hud-full-reload',
  apply: 'serve',
  handleHotUpdate({ server, file }) {
    if (file.endsWith('index.html') || /[\\/]src[\\/]/.test(file)) {
      server.ws.send({ type: 'full-reload', path: '*' });
      return [];
    }
  },
});

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    evenHudFullReload(),
    {
      // The Vite license report covers JS dependencies only. Include the CSS theme license too.
      name: 'theme-license',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'even-toolkit-license.txt',
          source: readFileSync('node_modules/even-toolkit/LICENSE', 'utf8'),
        });
      },
    },
  ],
  base: './',
  server: {
    host: true,
    port: 5173,
    watch: {
      ignored: ['**/tests/hud/out/**', '**/docs/screenshots/**'],
    },
  },
  build: {
    outDir: 'dist',
    license: { fileName: 'licenses.md' },
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
  },
});
