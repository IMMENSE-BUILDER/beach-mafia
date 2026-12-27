import { defineConfig } from 'vite';
export default defineConfig({ base: './', preview: { allowedHosts: true }, build: { chunkSizeWarningLimit: 1500 } });
