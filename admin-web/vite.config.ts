import { defineConfig } from 'vitest/config';
import path from 'node:path';
import react from '@vitejs/plugin-react';

// Solo para billing.omp.test.ts: OMP importa con '@/' y su tsconfig extiende
// el de Expo, que no está instalado aquí (Vite no expone `oxc.tsconfig` en sus tipos).
const { OMP_PATH } = process.env;
const ompContract = OMP_PATH
  ? { test: { alias: { '@': path.resolve(OMP_PATH) } }, oxc: { tsconfig: false } as object }
  : {};

export default defineConfig({
  plugins: [react()],
  ...ompContract,
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
});
