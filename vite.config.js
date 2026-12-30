import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: { '/api': 'http://api:3001' },
    watch: process.env.LACO_DOCKER_POLLING === 'true' ? { usePolling: true, interval: 500 } : undefined,
  },
});
