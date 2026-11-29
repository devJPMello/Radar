import { defineConfig } from 'tsdown';

// Dois formatos: CommonJS para a API (NestJS) e ESM para o web (Vite).
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  fixedExtension: true,
});
