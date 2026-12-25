import { defineConfig, loadEnv } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), {
    name: 'laparada-offline',
    apply: 'build',
    configResolved(config) {
      if (process.env.CF_PAGES !== '1') return;
      const env = loadEnv(config.mode, config.root, 'VITE_');
      if (config.mode !== 'production' || env.VITE_FIREBASE_PROJECT_ID !== 'laparada-26'
        || !/^[\w-]{20,}$/.test(env.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim() || '')
        || env.VITE_USE_FIREBASE_EMULATORS === 'true') {
        throw new Error('Publicación sin App Check o proyecto de producción válido.');
      }
    },
    writeBundle(options, bundle) {
      if (!options.dir) return;
      const files = new Set<string>();
      function include(name: string) {
        if (files.has(name)) return;
        const chunk = bundle[name];
        if (!chunk) return;
        files.add(name);
        if (chunk.type === 'chunk') chunk.imports.forEach(include);
      }
      for (const [name, chunk] of Object.entries(bundle)) {
        if ((chunk.type === 'chunk' && chunk.isEntry) || name.endsWith('.css')
          || /\/(ProtectedApp|CajaSinRed|POSPage)-/.test(name)) include(name);
      }
      const entry = [...files].find(f => /\/index-.*\.js$/.test(f));
      if (!entry) throw new Error('No se encontró la entrada de la PWA');
      const sw = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
        .replace('__VERSION__', entry.split('/').pop()!)
        .replace('/* BUNDLE */', [...files].sort().map(path => JSON.stringify('/' + path)).join(',\n  '));
      writeFileSync(resolve(options.dir, 'sw.js'), sw);
    },
  }],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) {
            return 'firebase-vendor';
          }
          if (
            id.includes('node_modules/react/')
            || id.includes('node_modules/react-dom/')
            || id.includes('node_modules/react-router-dom/')
            || id.includes('node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
