import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cspPlugin } from './scripts/csp-plugin.js';

export default defineConfig({
  root: 'src/client',
  plugins: [cspPlugin(), viteSingleFile()],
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
