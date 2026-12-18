import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the built app also runs from a file:// or any static host
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2500,
  },
});
