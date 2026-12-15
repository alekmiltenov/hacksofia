import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// In development, requests to /api are forwarded to the backend, so the browser sees one address, as in production.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Render sets RENDER. Other builds, such as a local one, may leave the key out.
  if (env.RENDER && !env.VITE_TURNSTILE_SITE_KEY) {
    throw new Error('Set VITE_TURNSTILE_SITE_KEY: without it nobody can sign in.');
  }
  return {
    plugins: [react()],
    // The Content-Security-Policy blocks data: fonts, so even the 1.6 KB font file stays a real file.
    build: { assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined) },
    server: { proxy: { '/api': { target: env.API_PROXY_TARGET || 'http://localhost:3000', changeOrigin: true } } },
  };
});
