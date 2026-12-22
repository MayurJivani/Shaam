import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const api = `http://localhost:${process.env.PORT ?? 4461}`;
export default defineConfig({
  base: process.env.BASE_PATH ? `${process.env.BASE_PATH.replace(/\/$/, '')}/` : '/',
  plugins: [react(), tailwind()],
  server: {
    host: true,
    proxy: { '/api': api, '/art': api, '/uploads': api, '/health': api, '/socket.io': { target: api, ws: true } },
  },
  test: { include: ['shared/**/*.test.ts', 'server/**/*.test.ts'], testTimeout: 20_000 },
});
