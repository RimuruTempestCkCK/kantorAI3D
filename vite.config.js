import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'src',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Only proxy actual REST API calls (paths like /api/dashboard, /api/employees)
      // Use regex to avoid intercepting /api/client.js (which is a source module)
      '^/api/(?!client\\.js)': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path,
      },
    },
  },
  build: {
    outDir: '../',
    emptyOutDir: false,
  },
});
