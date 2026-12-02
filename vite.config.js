import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: 'src/client',
  plugins: [viteSingleFile()],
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
