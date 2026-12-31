import { defineConfig } from 'vite';
import {readFileSync} from 'node:fs';
import {packPuzzle} from './src/core/bankCodec.ts';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: 'offline-sudoku-catalogues',
    enforce: 'pre',
    load(id) {
      const file = id.split('?')[0];
      if (!id.endsWith('?raw') || !/\/bank\/(daily-v2|puzzles-v1|puzzles-v2-extra)\.jsonl$/.test(file)) return;
      const rows = readFileSync(file, 'utf8').trim().split('\n').map(l => packPuzzle(JSON.parse(l)));
      if (rows.length !== (file.endsWith('daily-v2.jsonl') ? 5400 : 900)) throw Error('Incomplete puzzle bank');
      return 'export default ' + JSON.stringify(rows.join('\n'));
    },
  }],
  base: './',
  build: {
    outDir: mode === 'yandex' ? 'dist-yandex' : 'dist',
    // The factory Android 10 WebView predates optional chaining.
    ...(mode === 'rustore' ? { target: 'chrome74', cssTarget: 'chrome74' } : {}),
  },
  test: { include: ['tests/**/*.test.ts'] },
}));
