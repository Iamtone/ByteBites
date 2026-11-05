import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// This dashboard is deliberately self-contained inside frontend/dashboard.
// Relative asset paths let the built app be hosted from a nested /dashboard/ path.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: 'localhost',
    port: 5174,
    strictPort: true,
  },
  preview: {
    host: 'localhost',
    port: 4174,
    strictPort: true,
  },
});
