import { defineConfig } from 'vite';

export default defineConfig({
  define: { 'import.meta.env.VERCEL_BUILD': process.env.VERCEL === '1' },
  server: { port: 5180 },
  preview: { port: 5181 },
  // Three.js asks for its licence to travel with every copy, so the build writes it out beside the game
  build: { license: { fileName: 'licences.md' }, target: 'esnext', chunkSizeWarningLimit: 2000 },
});
