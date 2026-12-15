import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// In development, requests to /api are forwarded to your backend (set API_PROXY_TARGET in .env).
// In production, either serve this app and the backend from the same domain,
// or set VITE_API_URL to the backend's full URL.
//
// `npm run build:single` (mode "single") makes ONE self-contained index.html with #/hash links,
// for places that can't serve a real site — e.g. the Claude preview window.
// `npm run build:banners` (mode "banners") does the same for banners.html, the banner comparison page.
const SINGLE_FILE_BUILDS = {
  single: { outDir: 'dist-single' },
  banners: { outDir: 'dist-banners', rollupOptions: { input: 'banners.html' } },
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const singleFile = SINGLE_FILE_BUILDS[mode];
  return {
    plugins: singleFile ? [react(), viteSingleFile()] : [react()],
    define: { __HASH_ROUTER__: JSON.stringify(mode === 'single') },
    // The Content-Security-Policy blocks data: fonts, so even the 1.6 KB font file stays a real file.
    build: { ...singleFile, assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined) },
    server: env.API_PROXY_TARGET
      ? { proxy: { '/api': { target: env.API_PROXY_TARGET, changeOrigin: true } } }
      : {},
  };
});
