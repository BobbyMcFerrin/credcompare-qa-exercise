import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiPort = Number(process.env.API_PORT ?? 3001);

export default defineConfig({
  root: 'web',
  plugins: [react()],
  server: {
    port: webPort,
    strictPort: true,
    proxy: {
      '/api/': `http://localhost:${apiPort}`,
    },
  },
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
  },
});
