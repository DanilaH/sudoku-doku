import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  build: {
    outDir: mode === 'yandex' ? 'dist-yandex' : 'dist',
    // The factory Android 10 WebView predates optional chaining.
    ...(mode === 'rustore' ? { target: 'chrome74', cssTarget: 'chrome74' } : {}),
  },
  test: { include: ['tests/**/*.test.ts'] },
}));
