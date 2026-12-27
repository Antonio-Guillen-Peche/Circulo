import { defineConfig } from 'vite';
import { arranqueEsencial } from './src/menus/Arranque.mjs';

export default defineConfig({
  base: './',
  plugins: [arranqueEsencial({
    blanco: ['#dfeafa', '#ffffff'], claro: ['#efe6d9', '#f8f2e7'], noche: ['#182a42', '#0e1a2b'],
  })],
  build: {
    outDir: '../react',
    emptyOutDir: true,
    target: ['es2022', 'safari16'],
    assetsInlineLimit: 0,
  },
});
