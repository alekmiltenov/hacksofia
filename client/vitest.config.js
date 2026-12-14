import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Component tests (npm test): jsdom stands in for the browser. Tests sit next to the code as *.test.jsx.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './test/setup.js',
  },
});
