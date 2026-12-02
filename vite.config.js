import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cspPlugin } from './scripts/csp-plugin.js';
import { stripDevOnlyPlugin } from './scripts/strip-dev-only.js';

export default defineConfig({
  root: 'src/client',
  plugins: [stripDevOnlyPlugin(), cspPlugin(), viteSingleFile()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
  },
  test: {
    root: '.',
    include: ['tests/**/*.test.js'],
  },
});
